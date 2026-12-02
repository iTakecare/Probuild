/** Avenants d'un chantier (§ 8.2) : demande, chiffrage, accord éventuel du client, validation par le gestionnaire, trace. */
import { useState } from "react";
import { History, Plus } from "lucide-react";
import { Badge, Card, EmptyState, ErrorNote, Field, Modal, Spinner, type Tone } from "@/components/ui";
import { fmtDate, fmtDateTime, fmtPct } from "@/lib/format";
import { t } from "@/i18n";
import { useOrg } from "@/app/org";
import { useAuth } from "@/app/auth";
import { useLots, useOrgUsers, usePartners } from "@/app/api";
import type { Project } from "@/domain/types";
import { num, round2 } from "./calc";
import { useAudit, useChangeOrders, useDecideChangeOrder, useDeleteChangeOrder, useSaveChangeOrder, useSubmitChangeOrder } from "./api";
import type { ChangeOrder, ChangeOrderStatus } from "./types";
import { Money, numInput, useAct } from "./shared";

const TONE: Record<ChangeOrderStatus, Tone> = { requested: "neutral", priced: "info", awaiting_approval: "warn", validated: "ok", executed: "ok", refused: "bad", cancelled: "neutral" };
const empty = { title: "", description: "", lot_id: "", partner_id: "", sale_amount: "", cost_amount: "", vat_rate: "21", delay_days: "0", requested_by_name: "" };

export function ChangeOrders({ project }: { project: Project }) {
  const { canEdit, isAdmin, org } = useOrg();
  const { userId } = useAuth();
  const list = useChangeOrders(project.id);
  const lots = useLots(project.id);
  const partners = usePartners(project.org_id);
  const users = useOrgUsers(project.org_id);
  const save = useSaveChangeOrder();
  const del = useDeleteChangeOrder();
  const submit = useSubmitChangeOrder();
  const decide = useDecideChangeOrder();
  const { busy, error, act, clear } = useAct();
  const [form, setForm] = useState<(typeof empty & { id?: string }) | null>(null);
  const [historyOf, setHistoryOf] = useState<ChangeOrder | null>(null);
  const [refusing, setRefusing] = useState<ChangeOrder | null>(null);
  const [reason, setReason] = useState("");
  const audit = useAudit("change_orders", historyOf?.id ?? null);

  const canValidate = isAdmin || (!!userId && project.manager_user_id === userId);
  const name = (id: string | null) => (id ? (users.data?.find((u) => u.user_id === id)?.profile?.full_name ?? t("finances.co.someone")) : "—");
  const partnerName = (id: string | null) => partners.data?.find((p) => p.id === id)?.name ?? "";
  const lotName = (id: string | null) => {
    const l = lots.data?.find((x) => x.id === id);
    return l ? `${l.code} ${l.name}` : "";
  };

  const edit = (c: ChangeOrder) =>
    setForm({ id: c.id, title: c.title, description: c.description, lot_id: c.lot_id ?? "", partner_id: c.partner_id ?? "", sale_amount: String(num(c.sale_amount) || ""), cost_amount: String(num(c.cost_amount) || ""), vat_rate: String(num(c.vat_rate)), delay_days: String(c.delay_days), requested_by_name: c.requested_by_name });
  const submitForm = (priced: boolean) =>
    form &&
    act(async () => {
      await save.mutateAsync({
        id: form.id,
        project_id: project.id,
        title: form.title.trim(),
        description: form.description.trim(),
        lot_id: form.lot_id || null,
        partner_id: form.partner_id || null,
        sale_amount: numInput(form.sale_amount),
        cost_amount: numInput(form.cost_amount),
        vat_rate: numInput(form.vat_rate),
        delay_days: Math.round(numInput(form.delay_days)),
        requested_by_name: form.requested_by_name.trim(),
        status: priced ? "priced" : "requested",
      });
      setForm(null);
    });

  if (list.isLoading) return <Spinner />;
  if (list.error) return <ErrorNote error={list.error} />;
  const rows = list.data ?? [];
  const validated = rows.filter((c) => c.status === "validated" || c.status === "executed");
  const pendingRows = rows.filter((c) => ["requested", "priced", "awaiting_approval"].includes(c.status));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">
          {t("finances.co.summary", { validated: validated.length, pending: pendingRows.length })} · <Money v={validated.reduce((s, c) => s + num(c.sale_amount), 0)} />
        </p>
        {canEdit && (
          <button type="button" className="btn-accent" onClick={() => (clear(), setForm({ ...empty, vat_rate: String(project.default_vat_rate ?? 21) }))}>
            <Plus className="h-4 w-4" /> {t("finances.co.new")}
          </button>
        )}
      </div>
      {error != null && !form && <ErrorNote error={error} />}
      {rows.length === 0 ? (
        <EmptyState title={t("finances.co.empty")} body={t("finances.co.emptyBody")} />
      ) : (
        rows.map((c) => {
          const margin = round2(num(c.sale_amount) - num(c.cost_amount));
          const open = c.status === "requested" || c.status === "priced";
          return (
            <Card key={c.id}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="num text-sm font-semibold">{c.number}</span>
                    <span className="font-medium">{c.title}</span>
                    <Badge tone={TONE[c.status]}>{t(`finances.coStatus.${c.status}`)}</Badge>
                  </div>
                  {c.description && <p className="mt-1 whitespace-pre-line text-sm text-muted">{c.description}</p>}
                  <p className="mt-2 text-xs text-muted">
                    {t("finances.co.requestedBy", { name: c.requested_by_name || name(c.requested_by), date: fmtDate(c.requested_at) })}
                    {c.validated_at && ` · ${t(c.status === "refused" ? "finances.co.refusedBy" : "finances.co.validatedBy", { name: name(c.validated_by), date: fmtDate(c.validated_at) })}`}
                    {lotName(c.lot_id) && ` · ${lotName(c.lot_id)}`}
                    {partnerName(c.partner_id) && ` · ${partnerName(c.partner_id)}`}
                  </p>
                  {c.status === "refused" && c.refused_reason && <p className="mt-1 text-xs text-bad">{c.refused_reason}</p>}
                  {c.status === "awaiting_approval" && <p className="mt-1 text-xs text-warn">{t("finances.co.blocked")}</p>}
                  {c.purchase_order_id && <p className="mt-1 text-xs text-muted">{t("finances.co.purchaseOrder")}</p>}
                </div>
                <dl className="grid grid-cols-2 gap-x-5 gap-y-1 text-right text-sm sm:grid-cols-4">
                  <div>
                    <dt className="eyebrow">{t("finances.co.sale")}</dt>
                    <dd>
                      <Money v={c.sale_amount} />
                    </dd>
                  </div>
                  <div>
                    <dt className="eyebrow">{t("finances.co.cost")}</dt>
                    <dd>
                      <Money v={c.cost_amount} />
                    </dd>
                  </div>
                  <div>
                    <dt className="eyebrow">{t("finances.co.margin")}</dt>
                    <dd className={margin < 0 ? "text-bad" : undefined}>
                      <Money v={margin} /> <span className="text-xs text-muted">{num(c.sale_amount) ? fmtPct((margin / num(c.sale_amount)) * 100) : ""}</span>
                    </dd>
                  </div>
                  <div>
                    <dt className="eyebrow">{t("finances.co.delay")}</dt>
                    <dd className="num">{t("finances.co.days", { n: c.delay_days })}</dd>
                  </div>
                </dl>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                {canEdit && open && (
                  <button type="button" className="btn-outline" onClick={() => (clear(), edit(c))}>
                    {c.status === "requested" ? t("finances.co.price") : t("common.edit")}
                  </button>
                )}
                {canValidate && c.status === "priced" && (
                  <button type="button" className="btn-outline" disabled={busy} onClick={() => act(() => submit.mutateAsync({ id: c.id, roles: ["client"] }))}>
                    {t("finances.co.askClient")}
                  </button>
                )}
                {canValidate && (c.status === "priced" || c.status === "awaiting_approval") && (
                  <button type="button" className="btn-accent" disabled={busy} onClick={() => act(() => decide.mutateAsync({ id: c.id, decision: "validate" }))}>
                    {t("finances.co.validate")}
                  </button>
                )}
                {canValidate && c.status === "awaiting_approval" && (
                  <button type="button" className="btn-outline" disabled={busy} onClick={() => act(() => decide.mutateAsync({ id: c.id, decision: "withdraw" }))}>
                    {t("finances.co.withdraw")}
                  </button>
                )}
                {canValidate && ["requested", "priced", "awaiting_approval"].includes(c.status) && (
                  <button type="button" className="btn-ghost text-bad" onClick={() => (setReason(""), setRefusing(c))}>
                    {t("finances.co.refuse")}
                  </button>
                )}
                {canValidate && c.status === "validated" && (
                  <button type="button" className="btn-outline" disabled={busy} onClick={() => act(() => decide.mutateAsync({ id: c.id, decision: "execute" }))}>
                    {t("finances.co.execute")}
                  </button>
                )}
                {canValidate && (c.status === "validated" || c.status === "executed") && (
                  <button type="button" className="btn-ghost text-bad" disabled={busy} onClick={() => window.confirm(t("finances.co.cancelConfirm")) && act(() => decide.mutateAsync({ id: c.id, decision: "cancel" }))}>
                    {t("finances.co.cancel")}
                  </button>
                )}
                {canEdit && (open || c.status === "refused" || c.status === "cancelled") && (
                  <button type="button" className="btn-ghost" disabled={busy} onClick={() => window.confirm(t("finances.co.deleteConfirm")) && act(() => del.mutateAsync(c.id))}>
                    {t("common.delete")}
                  </button>
                )}
                <button type="button" className="btn-ghost ml-auto" onClick={() => setHistoryOf(c)}>
                  <History className="h-4 w-4" /> {t("finances.co.history")}
                </button>
              </div>
            </Card>
          );
        })
      )}
      <p className="text-xs text-faint">{t("finances.co.rule", { org: org?.name ?? "" })}</p>

      <Modal
        open={!!form}
        onClose={() => setForm(null)}
        title={form?.id ? t("finances.co.editTitle") : t("finances.co.new")}
        wide
        footer={
          <>
            <button type="button" className="btn-ghost" onClick={() => setForm(null)}>
              {t("common.cancel")}
            </button>
            <button type="button" className="btn-outline" disabled={busy || !form?.title.trim()} onClick={() => submitForm(false)}>
              {t("finances.co.saveRequest")}
            </button>
            <button type="button" className="btn-accent" disabled={busy || !form?.title.trim() || !form?.sale_amount} onClick={() => submitForm(true)}>
              {t("finances.co.savePriced")}
            </button>
          </>
        }
      >
        {form && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("finances.co.title")} className="sm:col-span-2">
              <input className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            </Field>
            <Field label={t("finances.co.description")} className="sm:col-span-2">
              <textarea className="input h-24 py-2" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </Field>
            <Field label={t("finances.co.requester")} hint={t("finances.co.requesterHint")}>
              <input className="input" value={form.requested_by_name} onChange={(e) => setForm({ ...form, requested_by_name: e.target.value })} />
            </Field>
            <Field label={t("finances.col.lot")}>
              <select className="input" value={form.lot_id} onChange={(e) => setForm({ ...form, lot_id: e.target.value })}>
                <option value="">—</option>
                {(lots.data ?? []).map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.code} {l.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t("finances.co.sale")}>
              <input className="input num" inputMode="decimal" value={form.sale_amount} onChange={(e) => setForm({ ...form, sale_amount: e.target.value })} />
            </Field>
            <Field label={t("finances.co.cost")} hint={t("finances.co.costHint")}>
              <input className="input num" inputMode="decimal" value={form.cost_amount} onChange={(e) => setForm({ ...form, cost_amount: e.target.value })} />
            </Field>
            <Field label={t("finances.co.partner")} hint={t("finances.co.partnerHint")}>
              <select className="input" value={form.partner_id} onChange={(e) => setForm({ ...form, partner_id: e.target.value })}>
                <option value="">—</option>
                {(partners.data ?? [])
                  .filter((p) => p.kind === "subcontractor" || p.kind === "supplier")
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
              </select>
            </Field>
            <div className="grid grid-cols-2 gap-4">
              <Field label={t("finances.col.vatRate")}>
                <select className="input" value={form.vat_rate} onChange={(e) => setForm({ ...form, vat_rate: e.target.value })}>
                  {["21", "12", "6", "0"].map((r) => (
                    <option key={r} value={r}>
                      {r} %
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t("finances.co.delayDays")}>
                <input className="input num" inputMode="numeric" value={form.delay_days} onChange={(e) => setForm({ ...form, delay_days: e.target.value })} />
              </Field>
            </div>
            {error != null && (
              <div className="sm:col-span-2">
                <ErrorNote error={error} />
              </div>
            )}
          </div>
        )}
      </Modal>

      <Modal
        open={!!refusing}
        onClose={() => setRefusing(null)}
        title={t("finances.co.refuseTitle", { n: refusing?.number ?? "" })}
        footer={
          <>
            <button type="button" className="btn-ghost" onClick={() => setRefusing(null)}>
              {t("common.cancel")}
            </button>
            <button type="button" className="btn-primary" disabled={busy} onClick={() => refusing && act(() => decide.mutateAsync({ id: refusing.id, decision: "refuse", reason })).then((ok) => ok && setRefusing(null))}>
              {t("finances.co.refuse")}
            </button>
          </>
        }
      >
        <Field label={t("finances.co.reason")}>
          <textarea className="input h-24 py-2" value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
        {error != null && <ErrorNote error={error} />}
      </Modal>

      <Modal open={!!historyOf} onClose={() => setHistoryOf(null)} title={t("finances.co.historyTitle", { n: historyOf?.number ?? "" })}>
        {audit.isLoading ? (
          <Spinner />
        ) : audit.error ? (
          <ErrorNote error={audit.error} />
        ) : (audit.data ?? []).length === 0 ? (
          <p className="text-sm text-muted">{t("finances.co.noHistory")}</p>
        ) : (
          <ol className="space-y-3 text-sm">
            {(audit.data ?? []).map((a) => {
              const st = (a.after?.status ?? a.before?.status) as string | undefined;
              const changed = a.action === "update" && a.before && a.after ? ["status", "sale_amount", "cost_amount", "delay_days"].filter((k) => String(a.before?.[k]) !== String(a.after?.[k])) : [];
              return (
                <li key={a.id} className="border-l-2 border-line pl-3">
                  <div className="font-medium">
                    {t(`finances.audit.${a.action === "insert" || a.action === "delete" ? a.action : "update"}`)}
                    {st ? ` · ${t(`finances.coStatus.${st}`)}` : ""}
                  </div>
                  {changed.map((k) => (
                    <div key={k} className="text-xs text-muted">
                      {t(`finances.auditField.${k}`)} : {k === "status" ? t(`finances.coStatus.${String(a.before?.[k])}`) : String(a.before?.[k])} → {k === "status" ? t(`finances.coStatus.${String(a.after?.[k])}`) : String(a.after?.[k])}
                    </div>
                  ))}
                  <div className="text-xs text-faint">
                    {name(a.actor_id)} · {fmtDateTime(a.created_at)}
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </Modal>
    </div>
  );
}
