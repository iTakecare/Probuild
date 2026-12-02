/**
 * Devis du chantier : chaque version est une photographie de la structure, figée dès son envoi.
 * Brouillon → envoyé → accepté ou refusé. L'acceptation remplace les autres versions et fait du devis le budget du chantier.
 */
import { useMemo, useState } from "react";
import { Check, Eye, FilePlus2, GitCompare, Pencil, Printer, RefreshCw, Send, Trash2, X } from "lucide-react";
import { t } from "@/i18n";
import { useCurrentOrg, useOrg } from "@/app/org";
import { useCountrySetting, useItems, useLots, usePartners } from "@/app/api";
import { fmtDate, fmtEur, fmtNum, fmtPct, todayIso } from "@/lib/format";
import type { Item, Project } from "@/domain/types";
import { Badge, Card, EmptyState, ErrorNote, Field, Modal, Spinner, type Tone } from "@/components/ui";
import { useDeleteQuote, useLibrary, useQuoteStatus, useQuotes, useSaveQuote, type QuoteDraft } from "./api";
import { buildSnapshot, buildTree, diffSnapshots, marginPct, round2, totals } from "./calc";
import { printHtml, quoteHtml, type PrintContext } from "./printQuote";
import type { Quote, QuoteNomenclature, QuotePresentation, QuoteSnapshot, QuoteStatus } from "./types";

const STATUS_TONE: Record<QuoteStatus, Tone> = { draft: "neutral", sent: "info", accepted: "ok", refused: "bad", superseded: "neutral" };

interface DraftForm {
  id?: string;
  title: string;
  presentation: QuotePresentation;
  nomenclature: QuoteNomenclature;
  valid_until: string;
  intro: string;
  conditions: string;
}

const inDays = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export function QuotesPanel({ project }: { project: Project }) {
  const org = useCurrentOrg();
  const { canEdit, canSeeCosts } = useOrg();
  const country = project.country || "BE";
  const quotesQ = useQuotes(project.id);
  const lotsQ = useLots(project.id);
  const itemsQ = useItems(project.id);
  const partners = usePartners(project.org_id);
  const library = useLibrary(project.org_id);
  const reverse = useCountrySetting<{ mention?: string }>(country, "reverse_charge");
  const reduced = useCountrySetting<{ mention?: string }>(country, "reduced_vat_attestation");
  const terms = useCountrySetting<number>(country, "payment_terms_days");

  const saveQuote = useSaveQuote(project.id);
  const setStatus = useQuoteStatus(project.id, project.org_id);
  const deleteQuote = useDeleteQuote(project.id);

  const [form, setForm] = useState<DraftForm | null>(null);
  const [preview, setPreview] = useState<Quote | null>(null);
  const [accepting, setAccepting] = useState<Quote | null>(null);
  const [refusing, setRefusing] = useState<Quote | null>(null);
  const [signer, setSigner] = useState("");
  const [reason, setReason] = useState("");
  const [compare, setCompare] = useState<{ a: string; b: string } | null>(null);
  const [actionError, setActionError] = useState<unknown>(null);

  const quotes = useMemo(() => quotesQ.data ?? [], [quotesQ.data]);
  const lots = useMemo(() => lotsQ.data ?? [], [lotsQ.data]);
  const items = useMemo(() => itemsQ.data ?? [], [itemsQ.data]);
  const client = (partners.data ?? []).find((p) => p.id === project.client_partner_id) ?? null;
  const ctx: PrintContext = { org, reverseChargeMention: reverse.data?.mention ?? "", reducedVatMention: reduced.data?.mention ?? "" };

  /** Photographie de la structure telle qu'elle est maintenant, dans la nomenclature demandée. */
  const snapshotNow = (nomenclature: QuoteNomenclature): QuoteSnapshot => {
    const cctb = new Map((library.data ?? []).filter((l) => l.cctb_code).map((l) => [l.id, l.cctb_code]));
    const codeOf = (i: Item) => (nomenclature === "cctb" && i.library_item_id && cctb.get(i.library_item_id)) || i.code || i.source_ref;
    return buildSnapshot(project, client, lots, items, new Date().toISOString(), codeOf);
  };
  const live = useMemo(() => buildSnapshot(project, client, lots, items, ""), [project, client, lots, items]);
  const liveTotals = useMemo(() => totals(buildTree(lots, items), items, project), [lots, items, project]);

  const accepted = quotes.find((q) => q.status === "accepted") ?? null;
  const withSnapshot = quotes.filter((q) => q.snapshot);
  const hasCctb = (library.data ?? []).some((l) => l.cctb_code);

  const run = async (fn: () => Promise<unknown>) => {
    setActionError(null);
    try {
      await fn();
    } catch (e) {
      setActionError(e);
    }
  };

  const openNew = () => {
    const last = quotes[0];
    setForm({
      title: last?.title || project.name,
      presentation: last?.presentation ?? "detail",
      nomenclature: last?.nomenclature ?? "house",
      valid_until: inDays(30),
      intro: last?.intro ?? "",
      conditions: last?.conditions || t("devis.quotes.defaultConditions", { days: Number(terms.data ?? 30) || 30 }),
    });
  };
  const openEdit = (q: Quote) => setForm({ id: q.id, title: q.title, presentation: q.presentation, nomenclature: q.nomenclature, valid_until: q.valid_until ?? "", intro: q.intro, conditions: q.conditions });

  const submitForm = () =>
    run(async () => {
      if (!form) return;
      const existing = quotes.find((q) => q.id === form.id);
      const draft: QuoteDraft = {
        id: form.id,
        number: existing?.number ?? `D-${project.code || todayIso().slice(0, 4)}`,
        version: existing?.version ?? Math.max(0, ...quotes.map((q) => q.version)) + 1,
        title: form.title.trim(),
        presentation: form.presentation,
        nomenclature: form.nomenclature,
        intro: form.intro,
        conditions: form.conditions,
        valid_until: form.valid_until || null,
        // Un brouillon déjà créé garde sa photographie sauf si la nomenclature change ; « Mettre à jour » la refait.
        snapshot: existing?.snapshot && existing.nomenclature === form.nomenclature ? existing.snapshot : snapshotNow(form.nomenclature),
      };
      await saveQuote.mutateAsync(draft);
      setForm(null);
    });

  const refresh = (q: Quote) =>
    run(() =>
      saveQuote.mutateAsync({ id: q.id, number: q.number, version: q.version, title: q.title, presentation: q.presentation, nomenclature: q.nomenclature, intro: q.intro, conditions: q.conditions, valid_until: q.valid_until, snapshot: snapshotNow(q.nomenclature) }),
    );

  const diff = useMemo(() => {
    if (!compare) return null;
    const a = quotes.find((q) => q.id === compare.a);
    const b = quotes.find((q) => q.id === compare.b);
    return a?.snapshot && b?.snapshot ? { a, b, ...diffSnapshots(a.snapshot, b.snapshot) } : null;
  }, [compare, quotes]);

  if (quotesQ.isLoading || lotsQ.isLoading || itemsQ.isLoading) return <Spinner />;
  if (quotesQ.error || lotsQ.error || itemsQ.error) return <ErrorNote error={quotesQ.error ?? lotsQ.error ?? itemsQ.error} />;

  const label = (q: Quote) => `${q.number}-v${q.version}`;
  const empty = live.lots.length === 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-sm text-muted">{t("devis.quotes.lead")}</p>
        <div className="flex flex-wrap gap-2">
          {withSnapshot.length >= 2 && (
            <button type="button" className="btn-outline h-9" onClick={() => setCompare({ a: withSnapshot[1].id, b: withSnapshot[0].id })}>
              <GitCompare className="h-4 w-4" />
              {t("devis.quotes.compare")}
            </button>
          )}
          {canEdit && (
            <button type="button" className="btn-accent h-9" onClick={openNew} disabled={empty}>
              <FilePlus2 className="h-4 w-4" />
              {t("devis.quotes.newVersion")}
            </button>
          )}
        </div>
      </div>
      <ErrorNote error={actionError} />

      {accepted?.snapshot && (
        <Card title={t("devis.budget.title")}>
          <div className="grid gap-4 text-sm sm:grid-cols-3">
            <div>
              <div className="eyebrow">{t("devis.budget.accepted", { ref: label(accepted) })}</div>
              <div className="num mt-1 text-xl font-semibold">{fmtEur(Number(accepted.total_excl))}</div>
              <div className="text-xs text-muted">{t("devis.budget.acceptedBy", { name: accepted.accepted_by_name || "—", date: fmtDate(accepted.accepted_at) })}</div>
            </div>
            {canSeeCosts && (
              <div>
                <div className="eyebrow">{t("devis.budget.cost")}</div>
                <div className="num mt-1 text-xl font-semibold">{fmtEur(liveTotals.cost)}</div>
                <div className="text-xs text-muted">{t("devis.budget.margin", { pct: fmtPct(marginPct(Number(accepted.total_excl), liveTotals.cost)) })}</div>
              </div>
            )}
            <div>
              <div className="eyebrow">{t("devis.budget.structure")}</div>
              <div className="num mt-1 text-xl font-semibold">{fmtEur(liveTotals.sale)}</div>
              <div className="text-xs text-muted">
                {round2(liveTotals.sale - Number(accepted.total_excl)) === 0 ? t("devis.budget.inLine") : t("devis.budget.gap", { amount: fmtEur(round2(liveTotals.sale - Number(accepted.total_excl))) })}
              </div>
            </div>
          </div>
        </Card>
      )}

      {quotes.length === 0 ? (
        <EmptyState
          title={t("devis.quotes.emptyTitle")}
          body={empty ? t("devis.quotes.emptyNoStructure") : t("devis.quotes.emptyBody")}
          action={
            canEdit &&
            !empty && (
              <button type="button" className="btn-accent" onClick={openNew}>
                {t("devis.quotes.newVersion")}
              </button>
            )
          }
        />
      ) : (
        <div className="space-y-3">
          {quotes.map((q) => {
            const stale = q.status === "draft" && q.snapshot ? diffSnapshots(q.snapshot, live) : null;
            const isStale = !!stale && (stale.lines.length > 0 || stale.delta !== 0);
            return (
              <Card key={q.id} padded={false}>
                <div className="flex flex-wrap items-start justify-between gap-3 px-4 py-3.5">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="num text-sm font-semibold">{label(q)}</span>
                      <Badge tone={STATUS_TONE[q.status]}>{t(`devis.status.${q.status}`)}</Badge>
                      <Badge>{t(`devis.presentation.${q.presentation}`)}</Badge>
                      {q.nomenclature === "cctb" && <Badge>{t("devis.quotes.cctb")}</Badge>}
                    </div>
                    <div className="mt-1 truncate text-sm">{q.title || project.name}</div>
                    <div className="mt-0.5 text-xs text-muted">
                      {q.status === "draft" && t("devis.quotes.createdOn", { date: fmtDate(q.created_at) })}
                      {q.status !== "draft" && q.sent_at && t("devis.quotes.sentOn", { date: fmtDate(q.sent_at) })}
                      {q.status === "accepted" && ` · ${t("devis.quotes.acceptedOn", { date: fmtDate(q.accepted_at), name: q.accepted_by_name || "—" })}`}
                      {q.status === "refused" && q.refused_reason && ` · ${t("devis.quotes.refusedBecause", { reason: q.refused_reason })}`}
                      {q.valid_until && q.status !== "accepted" && ` · ${t("devis.quotes.validUntil", { date: fmtDate(q.valid_until) })}`}
                    </div>
                  </div>
                  <div className="num text-right">
                    <div className="text-lg font-semibold">{fmtEur(Number(q.total_excl))}</div>
                    <div className="text-xs text-muted">{t("devis.quotes.incl", { amount: fmtEur(Number(q.total_incl)) })}</div>
                  </div>
                </div>
                {isStale && (
                  <div className="border-t border-line/60 bg-warn/10 px-4 py-2 text-xs">
                    {t("devis.quotes.stale", { n: stale!.lines.length, amount: fmtEur(stale!.delta) })}
                  </div>
                )}
                <div className="flex flex-wrap gap-1.5 border-t border-line/60 px-3 py-2">
                  <button type="button" className="btn-ghost h-8 px-3 text-xs" onClick={() => setPreview(q)} disabled={!q.snapshot}>
                    <Eye className="h-3.5 w-3.5" />
                    {t("devis.quotes.preview")}
                  </button>
                  <button type="button" className="btn-ghost h-8 px-3 text-xs" onClick={() => printHtml(quoteHtml(q, ctx))} disabled={!q.snapshot}>
                    <Printer className="h-3.5 w-3.5" />
                    {t("devis.quotes.print")}
                  </button>
                  {canEdit && q.status === "draft" && (
                    <>
                      <button type="button" className="btn-ghost h-8 px-3 text-xs" onClick={() => openEdit(q)}>
                        <Pencil className="h-3.5 w-3.5" />
                        {t("common.edit")}
                      </button>
                      <button type="button" className="btn-ghost h-8 px-3 text-xs" onClick={() => void refresh(q)} disabled={saveQuote.isPending || empty}>
                        <RefreshCw className="h-3.5 w-3.5" />
                        {t("devis.quotes.refresh")}
                      </button>
                      <button
                        type="button"
                        className="btn-ghost h-8 px-3 text-xs hover:text-bad"
                        onClick={() => {
                          if (window.confirm(t("devis.quotes.confirmDelete", { ref: label(q) }))) void run(() => deleteQuote.mutateAsync(q.id));
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        {t("common.delete")}
                      </button>
                      <button
                        type="button"
                        className="btn-primary ml-auto h-8 px-3 text-xs"
                        disabled={setStatus.isPending || !q.snapshot}
                        onClick={() => {
                          if (window.confirm(t("devis.quotes.confirmSend", { ref: label(q) }))) void run(() => setStatus.mutateAsync({ id: q.id, status: "sent" }));
                        }}
                      >
                        <Send className="h-3.5 w-3.5" />
                        {t("devis.quotes.markSent")}
                      </button>
                    </>
                  )}
                  {canEdit && q.status === "sent" && (
                    <>
                      <button
                        type="button"
                        className="btn-ghost ml-auto h-8 px-3 text-xs hover:text-bad"
                        onClick={() => {
                          setReason("");
                          setRefusing(q);
                        }}
                      >
                        <X className="h-3.5 w-3.5" />
                        {t("devis.quotes.markRefused")}
                      </button>
                      <button
                        type="button"
                        className="btn-primary h-8 px-3 text-xs"
                        onClick={() => {
                          setSigner(q.snapshot?.client?.contact_name || q.snapshot?.client?.name || "");
                          setAccepting(q);
                        }}
                      >
                        <Check className="h-3.5 w-3.5" />
                        {t("devis.quotes.markAccepted")}
                      </button>
                    </>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {form && (
        <Modal
          open
          wide
          onClose={() => setForm(null)}
          title={t(form.id ? "devis.quotes.editTitle" : "devis.quotes.newTitle")}
          footer={
            <>
              <button type="button" className="btn-ghost" onClick={() => setForm(null)}>
                {t("common.cancel")}
              </button>
              <button type="button" className="btn-primary" onClick={() => void submitForm()} disabled={saveQuote.isPending}>
                {t(form.id ? "common.save" : "devis.quotes.create")}
              </button>
            </>
          }
        >
          <div className="space-y-4">
            {!form.id && <p className="text-sm text-muted">{t("devis.quotes.newHint", { total: fmtEur(live.total_excl), lots: live.lots.length })}</p>}
            <Field label={t("devis.quotes.titleField")}>
              <input className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            </Field>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label={t("devis.quotes.presentationField")}>
                <select className="input" value={form.presentation} onChange={(e) => setForm({ ...form, presentation: e.target.value as QuotePresentation })}>
                  <option value="detail">{t("devis.presentation.detail")}</option>
                  <option value="by_lot">{t("devis.presentation.by_lot")}</option>
                </select>
              </Field>
              <Field label={t("devis.quotes.nomenclatureField")} hint={hasCctb ? undefined : t("devis.quotes.cctbHint")}>
                <select className="input" value={form.nomenclature} onChange={(e) => setForm({ ...form, nomenclature: e.target.value as QuoteNomenclature })}>
                  <option value="house">{t("devis.quotes.house")}</option>
                  <option value="cctb">{t("devis.quotes.cctb")}</option>
                </select>
              </Field>
              <Field label={t("devis.quotes.validUntilField")}>
                <input type="date" className="input" value={form.valid_until} onChange={(e) => setForm({ ...form, valid_until: e.target.value })} />
              </Field>
            </div>
            <Field label={t("devis.quotes.intro")}>
              <textarea className="input h-auto py-2" rows={3} value={form.intro} onChange={(e) => setForm({ ...form, intro: e.target.value })} />
            </Field>
            <Field label={t("devis.quotes.conditions")}>
              <textarea className="input h-auto py-2" rows={4} value={form.conditions} onChange={(e) => setForm({ ...form, conditions: e.target.value })} />
            </Field>
            <ErrorNote error={actionError} />
          </div>
        </Modal>
      )}

      {preview?.snapshot && (
        <Modal
          open
          wide
          onClose={() => setPreview(null)}
          title={label(preview)}
          footer={
            <button type="button" className="btn-primary" onClick={() => printHtml(quoteHtml(preview, ctx))}>
              <Printer className="h-4 w-4" />
              {t("devis.quotes.print")}
            </button>
          }
        >
          <iframe title={label(preview)} className="h-[65vh] w-full rounded-lg border border-line bg-white" sandbox="" srcDoc={quoteHtml(preview, ctx)} />
        </Modal>
      )}

      {accepting && (
        <Modal
          open
          onClose={() => setAccepting(null)}
          title={t("devis.quotes.acceptTitle", { ref: label(accepting) })}
          footer={
            <>
              <button type="button" className="btn-ghost" onClick={() => setAccepting(null)}>
                {t("common.cancel")}
              </button>
              <button
                type="button"
                className="btn-primary"
                disabled={setStatus.isPending || !signer.trim()}
                onClick={() =>
                  void run(async () => {
                    await setStatus.mutateAsync({ id: accepting.id, status: "accepted", name: signer.trim() });
                    setAccepting(null);
                  })
                }
              >
                {t("devis.quotes.markAccepted")}
              </button>
            </>
          }
        >
          <div className="space-y-3">
            <p className="text-sm text-muted">{t("devis.quotes.acceptBody", { amount: fmtEur(Number(accepting.total_excl)) })}</p>
            <Field label={t("devis.quotes.signer")}>
              <input className="input" autoFocus value={signer} onChange={(e) => setSigner(e.target.value)} />
            </Field>
            <ErrorNote error={actionError} />
          </div>
        </Modal>
      )}

      {refusing && (
        <Modal
          open
          onClose={() => setRefusing(null)}
          title={t("devis.quotes.refuseTitle", { ref: label(refusing) })}
          footer={
            <>
              <button type="button" className="btn-ghost" onClick={() => setRefusing(null)}>
                {t("common.cancel")}
              </button>
              <button
                type="button"
                className="btn-primary"
                disabled={setStatus.isPending || !reason.trim()}
                onClick={() =>
                  void run(async () => {
                    await setStatus.mutateAsync({ id: refusing.id, status: "refused", reason: reason.trim() });
                    setRefusing(null);
                  })
                }
              >
                {t("devis.quotes.markRefused")}
              </button>
            </>
          }
        >
          <div className="space-y-3">
            <Field label={t("devis.quotes.reason")}>
              <textarea className="input h-auto py-2" rows={3} autoFocus value={reason} onChange={(e) => setReason(e.target.value)} />
            </Field>
            <ErrorNote error={actionError} />
          </div>
        </Modal>
      )}

      {compare && (
        <Modal open wide onClose={() => setCompare(null)} title={t("devis.quotes.compare")}>
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t("devis.diff.from")}>
                <select className="input" value={compare.a} onChange={(e) => setCompare({ ...compare, a: e.target.value })}>
                  {withSnapshot.map((q) => (
                    <option key={q.id} value={q.id}>
                      {label(q)} · {t(`devis.status.${q.status}`)} · {fmtEur(Number(q.total_excl))}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t("devis.diff.to")}>
                <select className="input" value={compare.b} onChange={(e) => setCompare({ ...compare, b: e.target.value })}>
                  {withSnapshot.map((q) => (
                    <option key={q.id} value={q.id}>
                      {label(q)} · {t(`devis.status.${q.status}`)} · {fmtEur(Number(q.total_excl))}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            {diff && (
              <>
                <p className="text-sm">
                  {t("devis.diff.summary", { a: label(diff.a), b: label(diff.b) })} <span className={`num font-semibold ${diff.delta > 0 ? "text-ok" : diff.delta < 0 ? "text-bad" : ""}`}>{diff.delta > 0 ? "+" : ""}{fmtEur(diff.delta)}</span>
                </p>
                {diff.lines.length === 0 ? (
                  <p className="text-sm text-muted">{t("devis.diff.none")}</p>
                ) : (
                  <ul className="divide-y divide-line/60 rounded-xl border border-line text-sm">
                    {diff.lines.map((l, i) => (
                      <li key={i} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
                        <Badge tone={l.change === "added" ? "ok" : l.change === "removed" ? "bad" : "warn"}>{t(`devis.diff.${l.change}`)}</Badge>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium">{l.label}</span>
                          <span className="block truncate text-xs text-muted">
                            {l.lot}
                            {l.before && ` · ${t("devis.diff.before", { q: fmtNum(l.before.quantity, 2), pu: fmtEur(l.before.unit_price) })}`}
                            {l.after && ` · ${t("devis.diff.after", { q: fmtNum(l.after.quantity, 2), pu: fmtEur(l.after.unit_price) })}`}
                          </span>
                        </span>
                        <span className="num shrink-0 font-medium">
                          {l.delta > 0 ? "+" : ""}
                          {fmtEur(l.delta)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}
