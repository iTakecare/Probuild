/**
 * Import d'un métré ou d'un devis existant (§ 3.5) : fichier Excel / CSV ou tableau collé, correspondance des colonnes,
 * contrôle des lignes (quantité manquante, unité inhabituelle, poste sans description), rapprochement avec la bibliothèque,
 * puis création des lots et des postes. La numérotation de l'architecte est gardée (référence d'origine du poste).
 */
import { useMemo, useRef, useState } from "react";
import { AlertTriangle, ClipboardPaste, FileSpreadsheet, Upload } from "lucide-react";
import { t } from "@/i18n";
import { cn } from "@/lib/utils";
import { useOrg } from "@/app/org";
import { useItems, useLots, usePriceRegions, usePriceWorkTypes } from "@/app/api";
import { fmtDate, fmtEur, fmtNum } from "@/lib/format";
import type { Project } from "@/domain/types";
import { Badge, Card, EmptyState, ErrorNote, Field, Spinner } from "@/components/ui";
import { STEP, useAddItems, useLibrary, useQuoteImports, useSaveImport, useSaveLot, useUpdateImport, type ItemInput } from "./api";
import { classPrice, matchLibrary, priceClass, round2 } from "./calc";
import { FIELDS, detectHeader, parseDelimited, readGrid, toImportRows, type Field as ImportField, type Grid, type Mapping } from "./importFile";
import type { ImportRow, QuoteImport } from "./types";

type Step = { kind: "source" } | { kind: "mapping"; grid: Grid; fileName: string; headerRow: number; mapping: Mapping } | { kind: "review"; rows: ImportRow[]; fileName: string; importId?: string };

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
  const fileInput = useRef<HTMLInputElement>(null);

  const lib = useMemo(() => (library.data ?? []).filter((l) => l.active), [library.data]);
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
      toMapping(await readGrid(file), file.name);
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

  const priceOf = (r: ImportRow) => {
    if (r.unit_price !== null) return r.unit_price;
    const l = lib.find((x) => x.id === r.library_item_id);
    return l ? classPrice(Number(l.base_price), pc) : 0;
  };

  const patchRow = (index: number, patch: Partial<ImportRow>) => {
    if (step.kind !== "review") return;
    setStep({ ...step, rows: step.rows.map((r, i) => (i === index ? { ...r, ...patch } : r)) });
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
          origin: "architect",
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
          const flagged = kept.filter((r) => r.issues.length).length;
          const matched = kept.filter((r) => r.library_item_id).length;
          const total = round2(kept.reduce((s, r) => s + (r.quantity ?? 0) * priceOf(r), 0));
          return (
            <Card title={t("devis.import.reviewTitle", { file: step.fileName })} padded={false}>
              <div className="flex flex-wrap gap-x-6 gap-y-1 px-4 py-3 text-sm">
                <span>{t("devis.import.kept", { n: kept.length, total: step.rows.length })}</span>
                <span className={flagged ? "text-warn" : "text-muted"}>{t("devis.import.flagged", { n: flagged })}</span>
                <span className="text-muted">{t("devis.import.matched", { n: matched })}</span>
                <span className="num ml-auto font-semibold">{fmtEur(total)}</span>
              </div>
              <ul className="divide-y divide-line/60 border-t border-line/60">
                {step.rows.map((r, i) => {
                  const l = lib.find((x) => x.id === r.library_item_id);
                  const showLot = i === 0 || step.rows[i - 1].lot !== r.lot;
                  return (
                    <li key={i}>
                      {showLot && <div className="eyebrow bg-surface-2/60 px-4 py-1.5">{r.lot || t("devis.import.defaultLot")}</div>}
                      <div className={cn("flex flex-wrap items-start gap-x-3 gap-y-1.5 px-4 py-2 text-sm", r.skip && "opacity-40")}>
                        <input type="checkbox" className="mt-1" checked={!r.skip} aria-label={t("devis.import.keep")} onChange={(e) => patchRow(i, { skip: !e.target.checked })} />
                        <span className="num w-14 shrink-0 pt-0.5 text-xs text-muted">{r.ref}</span>
                        <span className="min-w-[180px] flex-1">
                          <span className="block font-medium">{r.label}</span>
                          {r.description && <span className="block text-xs text-muted">{r.description}</span>}
                          <span className="mt-1 flex flex-wrap gap-1">
                            {r.issues.map((issue) => (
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
                        <span className="num w-28 shrink-0 text-right">
                          <span className="block">{fmtEur(priceOf(r))}</span>
                          <span className="block text-xs text-muted">{t(r.unit_price !== null ? "devis.import.priceFile" : l ? "devis.import.priceClass" : "devis.import.priceNone")}</span>
                        </span>
                        <select className="input h-8 w-full text-xs sm:w-56" value={r.library_item_id ?? ""} aria-label={t("devis.import.libraryMatch")} onChange={(e) => patchRow(i, { library_item_id: e.target.value || null })}>
                          <option value="">{t("devis.import.noMatch")}</option>
                          {lib.map((x) => (
                            <option key={x.id} value={x.id}>
                              {x.code} · {x.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </li>
                  );
                })}
              </ul>
              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line/60 px-4 py-3">
                <p className="mr-auto max-w-md text-xs text-muted">{t("devis.import.reviewHint")}</p>
                <button type="button" className="btn-ghost" onClick={() => setStep({ kind: "source" })} disabled={busy}>
                  {t("common.cancel")}
                </button>
                <button type="button" className="btn-outline" onClick={() => void park()} disabled={busy}>
                  {t("devis.import.park")}
                </button>
                <button type="button" className="btn-primary" onClick={() => void validate()} disabled={busy || kept.length === 0}>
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
