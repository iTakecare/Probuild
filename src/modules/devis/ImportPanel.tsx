/**
 * Import d'un métré ou d'un devis existant (§ 3.5) : fichier Excel / CSV / PDF ou tableau collé, correspondance des colonnes,
 * contrôle des lignes (quantité manquante, unité inhabituelle, poste sans description), rapprochement avec la bibliothèque,
 * puis création des lots et des postes. La numérotation de l'architecte est gardée (référence d'origine du poste).
 *
 * Même aperçu pour un devis rédigé par l'assistant depuis des notes de visite, dictées ou tapées (quoteDraft.ts) :
 * chaque ligne dit d'où vient son prix (bibliothèque, estimation à vérifier, à chiffrer), les postes que les notes ne
 * citent pas arrivent décochés, toute ligne se corrige à la main ou par une consigne, et rien n'entre dans le devis
 * avant « Créer les postes ».
 */
import { useId, useMemo, useRef, useState } from "react";
import { AlertTriangle, Check, ClipboardPaste, FileSpreadsheet, Lightbulb, Loader2, Pencil, Sparkles, Upload } from "lucide-react";
import { t } from "@/i18n";
import { cn } from "@/lib/utils";
import { useOrg } from "@/app/org";
import { useItems, useLots, usePriceRegions, usePriceWorkTypes } from "@/app/api";
import { fmtDate, fmtEur, fmtNum } from "@/lib/format";
import type { Project } from "@/domain/types";
import { Badge, Card, EmptyState, ErrorNote, Field, Spinner } from "@/components/ui";
import { VoiceDictation } from "@/components/VoiceDictation";
import { askVoiceService, useVoiceService } from "@/lib/voice";
import { STEP, useAddItems, useLibrary, useQuoteImports, useSaveImport, useSaveLot, useUpdateImport, type ItemInput } from "./api";
import { classPrice, matchLibrary, parseNumber, priceClass, round2 } from "./calc";
import { FIELDS, detectHeader, isQuoteGrid, parseDelimited, readGrid, toImportRows, type Field as ImportField, type Grid, type Mapping } from "./importFile";
import { applyDraft, draftPayload, draftRows, editRow, keepEstimate, linkLibrary, priceCounts, priceOrigin, rowFlags, type DraftContext, type DraftResult } from "./quoteDraft";
import type { ImportRow, QuoteImport } from "./types";

type Step =
  | { kind: "source" }
  | { kind: "mapping"; grid: Grid; fileName: string; headerRow: number; mapping: Mapping }
  // `notes` : les notes de visite d'où vient le brouillon ; `remarks` : ce que l'assistant signale (ce qui manque pour chiffrer).
  | { kind: "review"; rows: ImportRow[]; fileName: string; importId?: string; notes?: string; remarks?: string };

/** Longueur des notes acceptée par le service (deploy/supabase/voice/devis.mjs). */
const MAX_NOTES = 12000;
const MAX_INSTRUCTION = 2000;
const decimal = (n: number | null) => (n === null ? "" : String(n).replace(".", ","));

export function ImportPanel({ project }: { project: Project }) {
  const { canEditCosts } = useOrg();
  const lotsQ = useLots(project.id);
  const itemsQ = useItems(project.id);
  const library = useLibrary(project.org_id);
  const regions = usePriceRegions(project.org_id);
  const workTypes = usePriceWorkTypes(project.org_id);
  const imports = useQuoteImports(project.id);
  const saveLot = useSaveLot(project.id, project.org_id);
  const addItems = useAddItems(project.id, project.org_id);
  const saveImport = useSaveImport(project.id);
  const updateImport = useUpdateImport(project.id);

  const [step, setStep] = useState<Step>({ kind: "source" });
  const [pasted, setPasted] = useState("");
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [notes, setNotes] = useState("");
  const [instruction, setInstruction] = useState("");
  /** L'assistant rédige ou corrige : l'attente peut dépasser la minute. */
  const [thinking, setThinking] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const voice = useVoiceService();

  const lib = useMemo(() => (library.data ?? []).filter((l) => l.active), [library.data]);
  const libIds = useMemo(() => new Set(lib.map((l) => l.id)), [lib]);
  const inLibrary = (id: string) => libIds.has(id);
  const draftContext: DraftContext = { inLibrary, match: (row) => matchLibrary(row, lib) };
  // La rédaction n'est proposée que si le service la sait faire : il peut ne pas répondre (« down »), dater d'avant
  // cette fonction (« old ») ou n'avoir pas de jeton de passerelle (« off »). Tant qu'on ne sait pas, elle est proposée.
  const assistant: "on" | "down" | "old" | "off" = voice.data === undefined ? "on" : voice.data === null ? "down" : voice.data.devis === undefined ? "old" : voice.data.devis ? "on" : "off";
  const assistantOff = assistant !== "on";
  const pc = useMemo(() => priceClass(project, regions.data ?? [], workTypes.data ?? []), [project, regions.data, workTypes.data]);

  const toMapping = (grid: Grid, fileName: string) => {
    if (grid.length < 2) {
      setError(new Error(t("devis.import.errors.empty")));
      return;
    }
    const { headerRow, mapping } = detectHeader(grid);
    setStep({ kind: "mapping", grid, fileName, headerRow: Math.max(headerRow, 0), mapping });
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setDone(null);
    try {
      const grid = await readGrid(file);
      // Devis PDF reconnu à ses colonnes de chiffres : les colonnes sont sûres, on passe droit au contrôle des lignes.
      if (isQuoteGrid(grid)) toReview(grid, 0, detectHeader(grid).mapping, file.name);
      else toMapping(grid, file.name);
    } catch (e) {
      const code = e instanceof Error ? e.message : "";
      setError(new Error(code === "unsupported" ? t("devis.import.errors.unsupported") : code === "scanned" ? t("devis.import.errors.scanned") : t("devis.import.errors.unreadable")));
    }
  };

  /** Lignes lues, chacune rapprochée du poste de bibliothèque le plus proche. */
  const toReview = (grid: Grid, headerRow: number, mapping: Mapping, fileName: string) => {
    const rows = toImportRows(grid, headerRow, mapping).map((r) => ({ ...r, library_item_id: matchLibrary(r, lib)?.id ?? null }));
    if (!rows.length) {
      setError(new Error(t("devis.import.errors.noRows")));
      return;
    }
    setError(null);
    setStep({ kind: "review", rows, fileName });
  };

  const libraryPrice = (r: ImportRow) => {
    const l = lib.find((x) => x.id === r.library_item_id);
    return l ? classPrice(Number(l.base_price), pc) : null;
  };
  /** Prix qui entre dans le devis. Une estimation de l'assistant n'en est pas un tant qu'elle n'est pas retenue. */
  const priceOf = (r: ImportRow) => {
    if (r.price_source === "estimate") return 0;
    return r.unit_price ?? libraryPrice(r) ?? 0;
  };

  const patchRow = (index: number, patch: Partial<ImportRow>) => setRow(index, (r) => ({ ...r, ...patch }));
  const setRow = (index: number, change: (r: ImportRow) => ImportRow) => {
    if (step.kind !== "review") return;
    setStep({ ...step, rows: step.rows.map((r, i) => (i === index ? change(r) : r)) });
  };

  /** Appel de l'assistant de rédaction. Son refus (pas configuré, plafond atteint, indisponible) arrive en clair. */
  const ask = async (body: Record<string, unknown>) => {
    setError(null);
    setDone(null);
    setThinking(true);
    try {
      return await askVoiceService<DraftResult>("devis", { project_id: project.id, ...body });
    } catch (e) {
      setError(e);
      return null;
    } finally {
      setThinking(false);
    }
  };

  /** Notes de visite → brouillon, montré dans le même aperçu qu'un fichier importé. */
  const draft = async () => {
    const text = notes.trim();
    const result = await ask({ notes: text });
    if (!result) return;
    const rows = draftRows(result.lines, draftContext);
    if (!rows.length) {
      setError(new Error(t("devis.import.errors.noDraft")));
      return;
    }
    setEditing(null);
    setStep({ kind: "review", rows, fileName: t("devis.import.notesName", { date: fmtDate(new Date()) }), notes: text, remarks: result.remarks });
  };

  /** Consigne en une phrase → le brouillon en cours, corrigé. */
  const revise = async () => {
    if (step.kind !== "review") return;
    const result = await ask({ notes: step.notes ?? "", draft: draftPayload(step.rows), instruction: instruction.trim() });
    if (!result) return;
    const touched = result.changes.length + result.lines.length;
    setEditing(null);
    setStep({ ...step, rows: applyDraft(step.rows, result, draftContext), remarks: result.remarks });
    if (touched) setInstruction("");
    setDone(touched ? t("devis.import.revised", { n: touched }) : t("devis.import.revisedNone"));
  };

  const act = async (fn: () => Promise<void>) => {
    setError(null);
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  /** Garde l'import pour plus tard, sans rien créer dans le chantier. */
  const park = () =>
    act(async () => {
      if (step.kind !== "review") return;
      if (step.importId) await updateImport.mutateAsync({ id: step.importId, status: "parsed", rows: step.rows });
      else await saveImport.mutateAsync({ file_name: step.fileName, rows: step.rows, status: "parsed" });
      setDone(t("devis.import.parked"));
      setStep({ kind: "source" });
      if (step.notes) setNotes("");
    });

  /** Crée les lots manquants puis les postes, dans l'ordre du métré. */
  const validate = () =>
    act(async () => {
      if (step.kind !== "review") return;
      const kept = step.rows.filter((r) => !r.skip);
      const lots = [...(lotsQ.data ?? [])];
      const items = itemsQ.data ?? [];
      const lotIds = new Map(lots.map((l) => [l.name.trim().toLowerCase(), l.id]));
      let lotPosition = lots.reduce((m, l) => Math.max(m, l.position), 0);
      const positions = new Map<string, number>();
      const inputs: ItemInput[] = [];
      for (const r of kept) {
        const name = r.lot.trim() || t("devis.import.defaultLot");
        let lotId = lotIds.get(name.toLowerCase());
        if (!lotId) {
          lotPosition += STEP;
          const created = await saveLot.mutateAsync({ name, position: lotPosition });
          lotId = created.id;
          lotIds.set(name.toLowerCase(), lotId);
        }
        const last = positions.get(lotId) ?? items.filter((i) => i.lot_id === lotId && !i.parent_id).reduce((m, i) => Math.max(m, i.position), 0);
        positions.set(lotId, last + STEP);
        const l = lib.find((x) => x.id === r.library_item_id) ?? null;
        inputs.push({
          lot_id: lotId,
          label: r.label,
          // Sans poste de bibliothèque, le code affiché est la référence de l'architecte.
          code: l?.code ?? r.ref,
          source_ref: r.ref,
          unit: r.unit || l?.unit || "pce",
          quantity: r.quantity ?? 0,
          unit_price: priceOf(r),
          cost_price: l?.cost_price ?? null,
          vat_rate: l?.vat_rate ?? null,
          trade_id: l?.trade_id ?? lots.find((x) => x.id === lotId)?.trade_id ?? null,
          // Un poste rédigé depuis des notes garde la mention « Proposé par l'assistant ».
          origin: r.drafted ? "ai" : "architect",
          library_item_id: l?.id ?? null,
          spec_description: r.description || l?.spec_description || "",
          position: last + STEP,
        });
      }
      if (inputs.length) await addItems.mutateAsync(inputs);
      if (step.importId) await updateImport.mutateAsync({ id: step.importId, status: "validated", rows: step.rows });
      else await saveImport.mutateAsync({ file_name: step.fileName, rows: step.rows, status: "validated" });
      setDone(t("devis.import.done", { n: inputs.length, lots: new Set(inputs.map((i) => i.lot_id)).size }));
      setStep({ kind: "source" });
      setPasted("");
      if (step.notes) setNotes("");
    });

  if (!canEditCosts) return <EmptyState title={t("devis.import.title")} body={t("devis.import.noRight")} />;
  if (lotsQ.isLoading || itemsQ.isLoading || library.isLoading) return <Spinner />;

  const history = (imports.data ?? []) as QuoteImport[];

  return (
    <div className="space-y-6">
      {done && <div className="rounded-xl border border-ok/40 bg-ok/10 px-4 py-3 text-sm">{done}</div>}
      <ErrorNote error={error} />

      {step.kind === "source" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card
            className="lg:col-span-2"
            title={
              <span className="flex items-center gap-2">
                <Sparkles className="h-4 w-4" />
                {t("devis.import.notesTitle")}
              </span>
            }
          >
            <p className="text-sm text-muted">{t("devis.import.notesBody")}</p>
            {assistantOff ? (
              <p className="mt-4 rounded-xl border border-line bg-surface-2/60 px-3 py-2.5 text-sm text-muted">{t(assistant === "down" ? "devis.import.assistantDown" : assistant === "old" ? "devis.import.assistantOld" : "devis.import.assistantOff")}</p>
            ) : (
              <>
                <div className="mt-4">
                  <VoiceDictation orgId={project.org_id} projectId={project.id} context="quote_notes" onNote={(n) => n.text && setNotes((prev) => (prev.trim() ? `${prev.trim()}\n${n.text}` : n.text).slice(0, MAX_NOTES))} />
                </div>
                <textarea className="input mt-3 h-auto py-2 text-sm" rows={7} maxLength={MAX_NOTES} value={notes} placeholder={t("devis.import.notesPlaceholder")} aria-label={t("devis.import.notesTitle")} onChange={(e) => setNotes(e.target.value)} />
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <button type="button" className="btn-primary h-9" disabled={thinking || notes.trim().length < 10} onClick={() => void draft()}>
                    {thinking ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                    {t("devis.import.draft")}
                  </button>
                  <span className="max-w-xl text-xs text-faint">{t(thinking ? "devis.import.drafting" : "devis.import.notesHint")}</span>
                </div>
              </>
            )}
          </Card>
          <Card title={t("devis.import.fileTitle")}>
            <p className="text-sm text-muted">{t("devis.import.fileBody")}</p>
            <input ref={fileInput} type="file" accept=".xlsx,.xlsm,.csv,.txt,.tsv,.pdf" className="hidden" onChange={(e) => void onFile(e.target.files?.[0]).then(() => (e.target.value = ""))} />
            <button
              type="button"
              className="mt-4 flex w-full flex-col items-center gap-2 rounded-xl border border-dashed border-line px-4 py-8 text-sm text-muted hover:border-accent/60 hover:text-fg"
              onClick={() => fileInput.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                void onFile(e.dataTransfer.files?.[0]);
              }}
            >
              <Upload className="h-5 w-5" />
              {t("devis.import.choose")}
            </button>
            <p className="mt-3 text-xs text-faint">{t("devis.import.formats")}</p>
          </Card>
          <Card title={t("devis.import.pasteTitle")}>
            <p className="text-sm text-muted">{t("devis.import.pasteBody")}</p>
            <textarea className="input mt-4 h-auto py-2 font-mono text-xs" rows={6} value={pasted} placeholder={t("devis.import.pastePlaceholder")} onChange={(e) => setPasted(e.target.value)} />
            <button type="button" className="btn-outline mt-3 h-9" disabled={!pasted.trim()} onClick={() => toMapping(parseDelimited(pasted), t("devis.import.pastedName"))}>
              <ClipboardPaste className="h-4 w-4" />
              {t("devis.import.readPaste")}
            </button>
          </Card>
        </div>
      )}

      {step.kind === "mapping" && (
        <Card
          title={
            <span className="flex items-center gap-2">
              <FileSpreadsheet className="h-4 w-4" />
              {t("devis.import.mappingTitle", { file: step.fileName })}
            </span>
          }
        >
          <p className="text-sm text-muted">{t("devis.import.mappingBody")}</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Field label={t("devis.import.headerRow")}>
              <select className="input" value={step.headerRow} onChange={(e) => setStep({ ...step, headerRow: Number(e.target.value) })}>
                {step.grid.slice(0, 15).map((row, i) => (
                  <option key={i} value={i}>
                    {t("devis.import.rowN", { n: i + 1 })} · {row.filter(Boolean).slice(0, 3).join(" | ").slice(0, 40)}
                  </option>
                ))}
              </select>
            </Field>
            {FIELDS.map((f: ImportField) => (
              <Field key={f} label={t(`devis.import.fields.${f}`)}>
                <select
                  className="input"
                  value={step.mapping[f] ?? ""}
                  onChange={(e) => {
                    const mapping = { ...step.mapping };
                    if (e.target.value === "") delete mapping[f];
                    else mapping[f] = Number(e.target.value);
                    setStep({ ...step, mapping });
                  }}
                >
                  <option value="">{t("devis.import.noColumn")}</option>
                  {(step.grid[step.headerRow] ?? []).map((h, i) => (
                    <option key={i} value={i}>
                      {String.fromCharCode(65 + (i % 26))} · {h || "—"}
                    </option>
                  ))}
                </select>
              </Field>
            ))}
          </div>
          <div className="mt-4 overflow-x-auto rounded-xl border border-line">
            <table className="w-full text-left text-xs">
              <tbody>
                {step.grid.slice(step.headerRow, step.headerRow + 6).map((row, r) => (
                  <tr key={r} className={cn("border-t border-line/60 first:border-t-0", r === 0 && "bg-surface-2/60 font-medium")}>
                    {row.map((c, i) => (
                      <td key={i} className="max-w-[220px] truncate whitespace-nowrap px-2 py-1.5">
                        {c}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-4 flex flex-wrap justify-end gap-2">
            <button type="button" className="btn-ghost" onClick={() => setStep({ kind: "source" })}>
              {t("common.cancel")}
            </button>
            <button type="button" className="btn-primary" disabled={step.mapping.label === undefined} onClick={() => toReview(step.grid, step.headerRow, step.mapping, step.fileName)}>
              {t("devis.import.toReview")}
            </button>
          </div>
        </Card>
      )}

      {step.kind === "review" &&
        (() => {
          const kept = step.rows.filter((r) => !r.skip);
          const flagged = kept.filter((r) => rowFlags(r).length).length;
          const matched = kept.filter((r) => r.library_item_id).length;
          const counts = priceCounts(kept, inLibrary);
          const total = round2(kept.reduce((s, r) => s + (r.quantity ?? 0) * priceOf(r), 0));
          const estimated = round2(kept.reduce((s, r) => s + (r.price_source === "estimate" ? (r.quantity ?? 0) * (r.unit_price ?? 0) : 0), 0));
          const lotNames = [...new Set([...(lotsQ.data ?? []).map((l) => l.name), ...step.rows.map((r) => r.lot)].filter(Boolean))];
          const firstSuggestion = step.rows.findIndex((r) => r.suggested);
          return (
            <Card title={t("devis.import.reviewTitle", { file: step.fileName })} padded={false}>
              <div className="flex flex-wrap gap-x-6 gap-y-1 px-4 py-3 text-sm">
                <span>{t("devis.import.kept", { n: kept.length, total: step.rows.length })}</span>
                <span className={flagged ? "text-warn" : "text-muted"}>{t("devis.import.flagged", { n: flagged })}</span>
                <span className="text-muted">{t("devis.import.matched", { n: matched })}</span>
                <span className="ml-auto text-right">
                  <span className="num block font-semibold">{fmtEur(total)}</span>
                  {estimated > 0 && <span className="num block text-xs text-warn">{t("devis.import.estimatedTotal", { amount: fmtEur(estimated) })}</span>}
                </span>
              </div>
              {/* D'où viennent les prix des lignes reprises */}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line/60 px-4 py-2 text-xs text-muted">
                <span>{t("devis.import.countLibrary", { n: counts.library })}</span>
                {(counts.estimate > 0 || step.rows.some((r) => r.drafted)) && <span className={counts.estimate ? "text-warn" : undefined}>{t("devis.import.countEstimate", { n: counts.estimate })}</span>}
                <span>{t("devis.import.countNone", { n: counts.none })}</span>
                {counts.own > 0 && <span>{t("devis.import.countOwn", { n: counts.own })}</span>}
                {counts.estimate > 0 && (
                  <button type="button" className="btn-ghost h-7 px-2 text-xs" onClick={() => setStep({ ...step, rows: step.rows.map((r) => (r.skip ? r : keepEstimate(r))) })}>
                    <Check className="h-3.5 w-3.5" />
                    {counts.estimate === 1 ? t("devis.import.keepEstimatesOne") : t("devis.import.keepEstimates", { n: counts.estimate })}
                  </button>
                )}
              </div>
              {step.remarks && (
                <p className="flex items-start gap-2 border-t border-line/60 px-4 py-2.5 text-sm">
                  <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-muted" />
                  <span>{step.remarks}</span>
                </p>
              )}
              {!assistantOff && (
                <div className="border-t border-line/60 px-4 py-3">
                  <div className="eyebrow mb-1.5">{t("devis.import.reviseTitle")}</div>
                  <div className="flex flex-wrap items-start gap-2">
                    <textarea className="input h-auto min-w-[240px] flex-1 py-2 text-sm" rows={2} maxLength={MAX_INSTRUCTION} value={instruction} placeholder={t("devis.import.revisePlaceholder")} aria-label={t("devis.import.reviseTitle")} onChange={(e) => setInstruction(e.target.value)} />
                    <button type="button" className="btn-outline h-9" disabled={thinking || busy || instruction.trim().length < 3} onClick={() => void revise()}>
                      {thinking ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                      {t(thinking ? "devis.import.revising" : "devis.import.revise")}
                    </button>
                  </div>
                  <div className="mt-2">
                    <VoiceDictation orgId={project.org_id} projectId={project.id} context="quote_notes" onNote={(n) => n.text && setInstruction((prev) => (prev.trim() ? `${prev.trim()} ${n.text}` : n.text).slice(0, MAX_INSTRUCTION))} />
                  </div>
                </div>
              )}
              <ul className="divide-y divide-line/60 border-t border-line/60">
                {step.rows.map((r, i) => {
                  const l = lib.find((x) => x.id === r.library_item_id);
                  const before = step.rows[i - 1];
                  const showLot = i === 0 || before.lot !== r.lot || !!before.suggested !== !!r.suggested;
                  const origin = priceOrigin(r, inLibrary);
                  return (
                    <li key={i}>
                      {i === firstSuggestion && (
                        <div className="flex items-start gap-2 bg-accent/5 px-4 py-2.5 text-sm">
                          <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                          <span>
                            <span className="block font-medium">{t("devis.import.suggestionsTitle")}</span>
                            <span className="block text-xs text-muted">{t("devis.import.suggestionsBody")}</span>
                          </span>
                        </div>
                      )}
                      {showLot && <div className="eyebrow bg-surface-2/60 px-4 py-1.5">{r.lot || t("devis.import.defaultLot")}</div>}
                      <div className={cn("flex flex-wrap items-start gap-x-3 gap-y-1.5 px-4 py-2 text-sm", r.skip && "opacity-50")}>
                        <input type="checkbox" className="mt-1" checked={!r.skip} aria-label={t("devis.import.keep")} onChange={(e) => patchRow(i, { skip: !e.target.checked })} />
                        {r.ref && <span className="num w-14 shrink-0 pt-0.5 text-xs text-muted">{r.ref}</span>}
                        <span className="min-w-[180px] flex-1">
                          <span className="block font-medium">{r.label}</span>
                          {r.description && <span className="line-clamp-4 whitespace-pre-line text-xs text-muted">{r.description}</span>}
                          <span className="mt-1 flex flex-wrap gap-1">
                            {r.suggested && <Badge tone="accent">{t("devis.import.suggestion")}</Badge>}
                            {rowFlags(r).map((issue) => (
                              <Badge key={issue} tone="warn">
                                <AlertTriangle className="mr-1 h-3 w-3" />
                                {t(`devis.import.issues.${issue}`)}
                              </Badge>
                            ))}
                          </span>
                        </span>
                        <span className="num w-24 shrink-0 text-right">
                          {r.quantity === null ? "—" : fmtNum(r.quantity, r.quantity % 1 === 0 ? 0 : 2)} {r.unit}
                        </span>
                        <span className="num w-32 shrink-0 text-right">
                          <span className={cn("block", origin === "estimate" && "text-warn")}>{origin === "none" ? "—" : fmtEur(origin === "estimate" ? r.unit_price : priceOf(r))}</span>
                          <span className={cn("block text-xs", origin === "estimate" ? "text-warn" : "text-muted")}>
                            {t(origin === "estimate" ? "devis.import.priceEstimate" : origin === "library" ? "devis.import.priceClass" : origin === "none" ? "devis.import.priceNone" : r.price_source === "said" ? "devis.import.priceSaid" : r.price_source === "manual" ? "devis.import.priceManual" : "devis.import.priceFile")}
                          </span>
                          {origin === "estimate" && (
                            <button type="button" className="mt-0.5 text-xs font-medium underline underline-offset-2 hover:text-accent" onClick={() => setRow(i, keepEstimate)}>
                              {t("devis.import.keepEstimate")}
                            </button>
                          )}
                        </span>
                        <select className="input h-8 w-full text-xs sm:w-52" value={r.library_item_id ?? ""} aria-label={t("devis.import.libraryMatch")} onChange={(e) => setRow(i, (row) => linkLibrary(row, e.target.value || null))}>
                          <option value="">{t("devis.import.noMatch")}</option>
                          {lib.map((x) => (
                            <option key={x.id} value={x.id}>
                              {x.code} · {x.label}
                            </option>
                          ))}
                        </select>
                        <button type="button" className="btn-ghost h-8 w-8 shrink-0 px-0" aria-label={t("devis.import.editRow")} title={t("devis.import.editRow")} onClick={() => setEditing(editing === i ? null : i)}>
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      {editing === i && (
                        <RowEditor
                          row={r}
                          lots={lotNames}
                          libraryPrice={l ? libraryPrice(r) : null}
                          onCancel={() => setEditing(null)}
                          onSave={(patch) => {
                            setRow(i, (row) => editRow(row, patch));
                            setEditing(null);
                          }}
                        />
                      )}
                    </li>
                  );
                })}
              </ul>
              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line/60 px-4 py-3">
                <p className="mr-auto max-w-md text-xs text-muted">{t(counts.estimate ? "devis.import.reviewHintEstimate" : "devis.import.reviewHint")}</p>
                <button type="button" className="btn-ghost" onClick={() => setStep({ kind: "source" })} disabled={busy}>
                  {t("common.cancel")}
                </button>
                <button type="button" className="btn-outline" onClick={() => void park()} disabled={busy || thinking}>
                  {t("devis.import.park")}
                </button>
                <button type="button" className="btn-primary" onClick={() => void validate()} disabled={busy || thinking || kept.length === 0}>
                  {t("devis.import.validate", { n: kept.length })}
                </button>
              </div>
            </Card>
          );
        })()}

      {step.kind === "source" && (
        <Card title={t("devis.import.history")} padded={false}>
          {imports.isLoading ? (
            <Spinner />
          ) : imports.error ? (
            <div className="p-4">
              <ErrorNote error={imports.error} />
            </div>
          ) : history.length === 0 ? (
            <p className="px-4 py-6 text-sm text-muted">{t("devis.import.historyEmpty")}</p>
          ) : (
            <ul className="divide-y divide-line/60">
              {history.map((h) => (
                <li key={h.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 text-sm">
                  <FileSpreadsheet className="h-4 w-4 shrink-0 text-faint" />
                  <span className="min-w-0 flex-1 truncate font-medium">{h.file_name || "—"}</span>
                  <span className="text-xs text-muted">{t("devis.import.historyLine", { date: fmtDate(h.created_at), n: (h.rows ?? []).filter((r) => !r.skip).length })}</span>
                  <Badge tone={h.status === "validated" ? "ok" : h.status === "cancelled" ? "neutral" : "warn"}>{t(`devis.import.status.${h.status}`)}</Badge>
                  {h.status === "parsed" && (
                    <>
                      <button type="button" className="btn-ghost h-8 px-3 text-xs" onClick={() => setStep({ kind: "review", rows: h.rows ?? [], fileName: h.file_name, importId: h.id })}>
                        {t("devis.import.resume")}
                      </button>
                      <button type="button" className="btn-ghost h-8 px-3 text-xs hover:text-bad" disabled={busy} onClick={() => void act(async () => void (await updateImport.mutateAsync({ id: h.id, status: "cancelled" })))}>
                        {t("devis.import.cancelImport")}
                      </button>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
    </div>
  );
}

type RowPatch = Parameters<typeof editRow>[1];

/** Correction d'une ligne de l'aperçu, avant la création des postes. */
function RowEditor({ row, lots, libraryPrice, onSave, onCancel }: { row: ImportRow; lots: string[]; libraryPrice: number | null; onSave: (patch: RowPatch) => void; onCancel: () => void }) {
  const [label, setLabel] = useState(row.label);
  const [description, setDescription] = useState(row.description);
  const [lot, setLot] = useState(row.lot);
  const [unit, setUnit] = useState(row.unit);
  const [quantity, setQuantity] = useState(decimal(row.quantity));
  const [unitPrice, setUnitPrice] = useState(decimal(row.unit_price));
  const listId = useId();
  return (
    <form
      className="grid gap-3 bg-surface-2/40 px-4 py-3 sm:grid-cols-6"
      onSubmit={(e) => {
        e.preventDefault();
        onSave({ label, description, lot, unit, quantity: parseNumber(quantity), unit_price: parseNumber(unitPrice) });
      }}
    >
      <Field label={t("devis.import.fields.label")} className="sm:col-span-4">
        <input className="input" value={label} onChange={(e) => setLabel(e.target.value)} />
      </Field>
      <Field label={t("devis.import.fields.lot")} className="sm:col-span-2">
        <input className="input" list={listId} value={lot} onChange={(e) => setLot(e.target.value)} />
        <datalist id={listId}>
          {lots.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
      </Field>
      <Field label={t("devis.import.fields.quantity")} className="sm:col-span-2">
        <input className="input num" inputMode="decimal" value={quantity} onChange={(e) => setQuantity(e.target.value)} />
      </Field>
      <Field label={t("devis.import.fields.unit")} className="sm:col-span-2">
        <input className="input" value={unit} onChange={(e) => setUnit(e.target.value)} />
      </Field>
      <Field label={t("devis.import.fields.unit_price")} hint={libraryPrice !== null ? t("devis.import.emptyPriceLibrary", { price: fmtEur(libraryPrice) }) : undefined} className="sm:col-span-2">
        <input className="input num" inputMode="decimal" value={unitPrice} onChange={(e) => setUnitPrice(e.target.value)} />
      </Field>
      <Field label={t("devis.import.fields.description")} className="sm:col-span-6">
        <textarea className="input h-auto py-2 text-sm" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />
      </Field>
      <div className="flex justify-end gap-2 sm:col-span-6">
        <button type="button" className="btn-ghost h-9" onClick={onCancel}>
          {t("common.cancel")}
        </button>
        <button type="submit" className="btn-primary h-9">
          {t("devis.import.applyRow")}
        </button>
      </div>
    </form>
  );
}
