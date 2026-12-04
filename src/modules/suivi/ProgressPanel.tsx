/** États d'avancement (§ 7.2) : déclaré poste par poste, validé par le chef de chantier, contrôlé par un administrateur avant facturation. */
import { useEffect, useMemo, useState } from "react";
import { Plus, Printer } from "lucide-react";
import { itemTitle, type Item, type Lot, type Partner, type Project } from "@/domain/types";
import { useItems, useLots, usePartners } from "@/app/api";
import { useCurrentOrg, useOrg } from "@/app/org";
import { Badge, Card, EmptyState, ErrorNote, Field, Modal, Spinner, Stat, type Tone } from "@/components/ui";
import { fmtDate, fmtEur, fmtPct, todayIso } from "@/lib/format";
import { t } from "@/i18n";
import { useDecideStatement, useDeleteStatement, useProgressLines, useSaveStatement, useSetValidatedPct, useStatements } from "./api";
import { billableItems, itemTotal, lineAmount, overallProgress, retainedPct, statementTotals } from "./calc";
import { buildStatement, printHtml } from "./print";
import type { ProgressLine, ProgressStatement, StatementStatus } from "./types";

const STATUS_TONE: Record<StatementStatus, Tone> = { draft: "neutral", declared: "warn", validated: "info", controlled: "ok", invoiced: "ok", rejected: "bad" };
const clampPct = (n: number) => Math.max(0, Math.min(100, Math.round(n * 100) / 100));

export function ProgressPanel({ project }: { project: Project }) {
  const org = useCurrentOrg();
  const { canEdit, isAdmin, profile } = useOrg();
  const itemsQ = useItems(project.id);
  const lotsQ = useLots(project.id);
  const partnersQ = usePartners(org.id);
  const statementsQ = useStatements(project.id);
  const linesQ = useProgressLines(project.id);
  const [editor, setEditor] = useState<{ statement: ProgressStatement | null } | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  const items = useMemo(() => itemsQ.data ?? [], [itemsQ.data]);
  const lots = lotsQ.data ?? [];
  const partners = partnersQ.data ?? [];
  const statements = statementsQ.data ?? [];
  const lines = useMemo(() => linesQ.data ?? [], [linesQ.data]);
  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  const billable = useMemo(() => billableItems(items), [items]);

  if (itemsQ.isLoading || statementsQ.isLoading || linesQ.isLoading || lotsQ.isLoading) return <Spinner label={t("common.loading")} />;
  const error = itemsQ.error ?? statementsQ.error ?? linesQ.error ?? lotsQ.error;
  if (error) return <ErrorNote error={error} />;

  const total = billable.reduce((s, i) => s + itemTotal(i), 0);
  const executed = billable.reduce((s, i) => s + (itemTotal(i) * Number(i.progress_pct)) / 100, 0);
  const waiting = statements.filter((s) => s.status === "declared" || s.status === "draft").length;
  const toControl = statements.filter((s) => s.status === "validated").length;
  const open = statements.find((s) => s.id === openId) ?? null;
  const linesOf = (id: string) => lines.filter((l) => l.statement_id === id);

  return (
    <div>
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={t("suivi.progress.overall")} value={fmtPct(overallProgress(items), 0)} hint={t("suivi.progress.overallHint")} />
        <Stat label={t("suivi.progress.executed")} value={fmtEur(executed, 0)} hint={t("suivi.progress.ofTotal", { total: fmtEur(total, 0) })} />
        <Stat label={t("suivi.progress.waiting")} value={waiting} tone={waiting ? "warn" : undefined} hint={t("suivi.progress.waitingHint")} />
        <Stat label={t("suivi.progress.toControl")} value={toControl} tone={toControl ? "warn" : undefined} hint={t("suivi.progress.toControlHint")} />
      </div>

      {billable.length === 0 ? (
        <EmptyState title={t("suivi.progress.noItemsTitle")} body={t("suivi.progress.noItemsBody")} />
      ) : (
        <Card
          padded={false}
          title={t("suivi.progress.title")}
          actions={
            canEdit ? (
              <button type="button" className="btn-primary" onClick={() => setEditor({ statement: null })}>
                <Plus className="h-4 w-4" />
                {t("suivi.progress.new")}
              </button>
            ) : undefined
          }
        >
          {statements.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-muted">{t("suivi.progress.empty")}</p>
          ) : (
            <ul className="divide-y divide-line/60">
              {statements.map((s) => {
                const totals = statementTotals(linesOf(s.id), byId);
                return (
                  <li key={s.id}>
                    <button type="button" className="flex w-full flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 text-left hover:bg-surface-2/50" onClick={() => setOpenId(s.id)}>
                      <div className="min-w-0 flex-1 basis-48">
                        <div className="text-sm font-medium">{t("suivi.progress.statementNo", { n: s.number })}</div>
                        <div className="truncate text-xs text-muted">
                          {t("suivi.progress.until", { date: fmtDate(s.period_end) })} · {s.partner_id ? (partners.find((p) => p.id === s.partner_id)?.name ?? "—") : t("suivi.progress.wholeProject")}
                        </div>
                      </div>
                      <div className="num text-sm font-medium">{fmtEur(totals.period)}</div>
                      <Badge tone={STATUS_TONE[s.status]}>{t(`suivi.progress.status.${s.status}`)}</Badge>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      )}

      <p className="mt-3 text-xs text-faint">{t("suivi.progress.circuit")}</p>

      {editor && (
        <StatementEditor
          project={project}
          statement={editor.statement}
          existing={editor.statement ? linesOf(editor.statement.id) : []}
          items={billable}
          lots={lots}
          partners={partners}
          hasPending={!editor.statement && waiting > 0}
          userName={profile?.full_name || profile?.email || ""}
          onClose={() => setEditor(null)}
        />
      )}
      <StatementDetail
        project={project}
        statement={open}
        lines={open ? linesOf(open.id) : []}
        items={items}
        lots={lots}
        partner={partners.find((p) => p.id === open?.partner_id)}
        canEdit={canEdit}
        isAdmin={isAdmin}
        onClose={() => setOpenId(null)}
        onEdit={(s) => {
          setOpenId(null);
          setEditor({ statement: s });
        }}
      />
    </div>
  );
}

// ----- Saisie d'un état -----
function StatementEditor({ project, statement, existing, items, lots, partners, hasPending, userName, onClose }: { project: Project; statement: ProgressStatement | null; existing: ProgressLine[]; items: Item[]; lots: Lot[]; partners: Partner[]; hasPending: boolean; userName: string; onClose: () => void }) {
  const save = useSaveStatement(project.id);
  const [periodEnd, setPeriodEnd] = useState(statement?.period_end ?? todayIso());
  const [partnerId, setPartnerId] = useState(statement?.partner_id ?? "");
  const [note, setNote] = useState(statement?.note ?? "");
  const [pct, setPct] = useState<Record<string, string>>({});

  useEffect(() => {
    setPct(Object.fromEntries(existing.map((l) => [l.item_id, String(Number(l.declared_pct))])));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statement?.id]);

  /** Cumul précédent : celui de la ligne si l'état existe, sinon l'avancement validé du poste. */
  const previousOf = (i: Item) => Number(existing.find((l) => l.item_id === i.id)?.previous_pct ?? i.progress_pct);
  const declared = (i: Item) => (pct[i.id] === undefined || pct[i.id] === "" ? previousOf(i) : clampPct(Number(pct[i.id].replace(",", ".")) || 0));
  const changed = items.filter((i) => declared(i) !== previousOf(i));
  const amount = changed.reduce((s, i) => s + lineAmount({ item_id: i.id, previous_pct: previousOf(i), declared_pct: declared(i), validated_pct: null }, i), 0);
  const subcontractors = partners.filter((p) => p.kind === "subcontractor" && p.status !== "archived");

  const submit = (status: "draft" | "declared") =>
    save.mutate(
      { id: statement?.id, period_end: periodEnd, partner_id: partnerId || null, note: note.trim(), status, declaredByName: userName, lines: changed.map((i) => ({ item_id: i.id, previous_pct: previousOf(i), declared_pct: declared(i) })) },
      { onSuccess: onClose },
    );

  return (
    <Modal
      open
      onClose={onClose}
      wide
      title={statement ? t("suivi.progress.statementNo", { n: statement.number }) : t("suivi.progress.new")}
      footer={
        <>
          <span className="num mr-auto text-sm">
            <span className="text-muted">{t("suivi.progress.periodTotal")} </span>
            <strong>{fmtEur(amount)}</strong>
          </span>
          <button type="button" className="btn-outline" onClick={() => submit("draft")} disabled={save.isPending || !periodEnd}>
            {t("suivi.progress.saveDraft")}
          </button>
          <button type="button" className="btn-primary" onClick={() => submit("declared")} disabled={save.isPending || !periodEnd || changed.length === 0}>
            {t("suivi.progress.declare")}
          </button>
        </>
      }
    >
      {hasPending && <p className="mb-4 rounded-lg bg-warn/10 px-3 py-2 text-sm text-warn">{t("suivi.progress.pendingWarning")}</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("suivi.progress.periodEnd")}>
          <input type="date" className="input" value={periodEnd} onChange={(e) => setPeriodEnd(e.target.value)} />
        </Field>
        <Field label={t("suivi.progress.declaredFor")}>
          <select className="input" value={partnerId} onChange={(e) => setPartnerId(e.target.value)}>
            <option value="">{t("suivi.progress.wholeProject")}</option>
            {subcontractors.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <p className="mt-4 text-xs text-muted">{t("suivi.progress.editorHint")}</p>
      {lots.map((lot) => {
        const own = items.filter((i) => i.lot_id === lot.id);
        if (!own.length) return null;
        return (
          <div key={lot.id} className="mt-4">
            <div className="eyebrow mb-1">{[lot.code, lot.name].filter(Boolean).join(" · ")}</div>
            <ul className="divide-y divide-line/60 rounded-lg border border-line/70">
              {own.map((i) => {
                const prev = previousOf(i);
                const now = declared(i);
                return (
                  <li key={i.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-2">
                    <div className="min-w-0 flex-1 basis-48">
                      <div className="truncate text-sm">{[i.code, itemTitle(i)].filter(Boolean).join(" ")}</div>
                      <div className="num text-xs text-muted">
                        {fmtEur(itemTotal(i))} · {t("suivi.progress.previousShort", { pct: fmtPct(prev, 0) })}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        inputMode="decimal"
                        className="input num h-9 w-20 px-2 text-right"
                        value={pct[i.id] ?? ""}
                        placeholder={String(prev)}
                        onChange={(e) => setPct({ ...pct, [i.id]: e.target.value })}
                        aria-label={t("suivi.progress.cumulative")}
                      />
                      <span className="text-sm text-muted">%</span>
                      <button type="button" className="btn-ghost h-9 px-2 text-xs" onClick={() => setPct({ ...pct, [i.id]: "100" })}>
                        100
                      </button>
                    </div>
                    <div className={`num w-24 text-right text-sm ${now === prev ? "text-faint" : now < prev ? "text-bad" : "font-medium"}`}>{now === prev ? "—" : fmtEur(lineAmount({ item_id: i.id, previous_pct: prev, declared_pct: now, validated_pct: null }, i))}</div>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
      <Field label={t("common.notes")} className="mt-4">
        <textarea className="input h-20 py-2" value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      {save.error && (
        <div className="mt-4">
          <ErrorNote error={save.error} />
        </div>
      )}
    </Modal>
  );
}

// ----- Détail et circuit de validation -----
function StatementDetail({ project, statement: s, lines, items, lots, partner, canEdit, isAdmin, onClose, onEdit }: { project: Project; statement: ProgressStatement | null; lines: ProgressLine[]; items: Item[]; lots: Lot[]; partner: Partner | undefined; canEdit: boolean; isAdmin: boolean; onClose: () => void; onEdit: (s: ProgressStatement) => void }) {
  const org = useCurrentOrg();
  const decide = useDecideStatement(project.id);
  const setValidated = useSetValidatedPct(project.id);
  const remove = useDeleteStatement(project.id);
  const [note, setNote] = useState("");
  useEffect(() => {
    setNote("");
    decide.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s?.id]);
  if (!s) return null;
  const byId = new Map(items.map((i) => [i.id, i]));
  const totals = statementTotals(lines, byId);
  const editable = canEdit && (s.status === "draft" || s.status === "declared");
  const act = (step: "validate" | "control" | "reject") => decide.mutate({ id: s.id, step, note }, { onSuccess: onClose });

  return (
    <Modal
      open
      onClose={onClose}
      wide
      title={
        <span className="flex items-center gap-2">
          {t("suivi.progress.statementNo", { n: s.number })}
          <Badge tone={STATUS_TONE[s.status]}>{t(`suivi.progress.status.${s.status}`)}</Badge>
        </span>
      }
      footer={
        <>
          <button type="button" className="btn-ghost mr-auto" onClick={() => printHtml(buildStatement({ org, project, statement: s, lines, items, lots, partner }))}>
            <Printer className="h-4 w-4" />
            <span className="hidden sm:inline">{t("suivi.print.action")}</span>
          </button>
          {canEdit && (s.status === "draft" || s.status === "declared" || s.status === "validated") && (
            <button type="button" className="btn-outline" disabled={decide.isPending} onClick={() => act("reject")}>
              {t("suivi.progress.reject")}
            </button>
          )}
          {editable && (
            <button type="button" className="btn-outline" onClick={() => onEdit(s)}>
              {t("common.edit")}
            </button>
          )}
          {editable && (
            <button type="button" className="btn-primary" disabled={decide.isPending || lines.length === 0} onClick={() => act("validate")}>
              {t("suivi.progress.validate")}
            </button>
          )}
          {s.status === "validated" && isAdmin && (
            <button type="button" className="btn-primary" disabled={decide.isPending} onClick={() => act("control")}>
              {t("suivi.progress.control")}
            </button>
          )}
        </>
      }
    >
      <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        <span>{t("suivi.progress.until", { date: fmtDate(s.period_end) })}</span>
        <span>{partner?.name ?? t("suivi.progress.wholeProject")}</span>
        {s.declared_by_name && <span>{t("suivi.progress.declaredBy", { name: s.declared_by_name })}</span>}
        {s.validated_at && <span>{t("suivi.progress.validatedOn", { date: fmtDate(s.validated_at) })}</span>}
        {s.controlled_at && <span>{t("suivi.progress.controlledOn", { date: fmtDate(s.controlled_at) })}</span>}
      </div>
      {lines.length === 0 ? (
        <p className="text-sm text-muted">{t("suivi.progress.noLines")}</p>
      ) : (
        <ul className="divide-y divide-line/60 rounded-lg border border-line/70">
          {lines
            .slice()
            .sort((a, b) => (byId.get(a.item_id)?.position ?? 0) - (byId.get(b.item_id)?.position ?? 0))
            .map((l) => {
              const i = byId.get(l.item_id);
              return (
                <li key={l.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-2">
                  <div className="min-w-0 flex-1 basis-48">
                    <div className="truncate text-sm">{i ? [i.code, itemTitle(i)].filter(Boolean).join(" ") : "—"}</div>
                    <div className="num text-xs text-muted">
                      {i ? fmtEur(itemTotal(i)) : ""} · {t("suivi.progress.fromTo", { from: fmtPct(Number(l.previous_pct), 0), to: fmtPct(Number(l.declared_pct), 0) })}
                    </div>
                  </div>
                  {editable ? (
                    <label className="flex items-center gap-1.5 text-xs text-muted">
                      {t("suivi.progress.retained")}
                      <input
                        type="text"
                        inputMode="decimal"
                        className="input num h-9 w-20 px-2 text-right"
                        defaultValue={l.validated_pct === null ? "" : String(Number(l.validated_pct))}
                        placeholder={String(Number(l.declared_pct))}
                        onBlur={(e) => {
                          const raw = e.target.value.trim().replace(",", ".");
                          const next = raw === "" ? null : clampPct(Number(raw) || 0);
                          if (next !== (l.validated_pct === null ? null : Number(l.validated_pct))) setValidated.mutate({ lineId: l.id, pct: next });
                        }}
                      />
                      %
                    </label>
                  ) : (
                    <span className="num text-sm">{fmtPct(retainedPct(l), 0)}</span>
                  )}
                  <div className="num w-24 text-right text-sm font-medium">{fmtEur(lineAmount(l, i))}</div>
                </li>
              );
            })}
        </ul>
      )}
      <div className="mt-3 flex flex-wrap justify-end gap-x-6 gap-y-1 text-sm">
        <span className="num">
          <span className="text-muted">{t("suivi.progress.cumulativeTotal")} </span>
          {fmtEur(totals.cumulative)}
        </span>
        <span className="num">
          <span className="text-muted">{t("suivi.progress.periodTotal")} </span>
          <strong>{fmtEur(totals.period)}</strong>
        </span>
      </div>
      {s.note && <p className="mt-3 whitespace-pre-line text-sm text-muted">{s.note}</p>}
      {s.status === "controlled" && <p className="mt-3 rounded-lg bg-ok/10 px-3 py-2 text-sm text-ok">{t("suivi.progress.readyToInvoice")}</p>}
      {s.status === "validated" && !isAdmin && <p className="mt-3 rounded-lg bg-surface-2 px-3 py-2 text-xs text-muted">{t("suivi.progress.adminOnly")}</p>}
      {canEdit && (s.status === "draft" || s.status === "declared" || s.status === "validated") && (
        <Field label={t("suivi.progress.decisionNote")} className="mt-4">
          <input className="input" value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      )}
      {canEdit && (s.status === "draft" || s.status === "rejected") && (
        <button type="button" className="btn-ghost mt-3 text-xs text-bad" disabled={remove.isPending} onClick={() => remove.mutate(s.id, { onSuccess: onClose })}>
          {t("suivi.progress.delete")}
        </button>
      )}
      {(decide.error || setValidated.error || remove.error) && (
        <div className="mt-4">
          <ErrorNote error={decide.error ?? setValidated.error ?? remove.error} />
        </div>
      )}
    </Modal>
  );
}
