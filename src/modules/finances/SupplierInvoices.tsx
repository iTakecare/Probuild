/** Factures des sous-traitants et fournisseurs (§ 8.4, 8.5) : saisie, rattachement, contrôle, art. 30bis, validation, paiement. */
import { useState } from "react";
import { AlertTriangle, Paperclip, Plus } from "lucide-react";
import { Badge, Card, EmptyState, ErrorNote, Field, Modal, Spinner, type Tone } from "@/components/ui";
import { fileUrl, uploadFile } from "@/lib/db";
import { fmtDate, fmtEur, todayIso } from "@/lib/format";
import { t } from "@/i18n";
import { useOrg } from "@/app/org";
import { useAuth } from "@/app/auth";
import { useLots, usePartners } from "@/app/api";
import type { Project } from "@/domain/types";
import { daysLate, num, round2 } from "./calc";
import { useAddPayment, useApproveSupplierInvoice, useCheckSupplierInvoice, useDeleteSupplierInvoice, usePurchaseOrders, useSaveSupplierInvoice, useSupplierInvoices } from "./api";
import type { Discrepancy, SupplierInvoice, SupplierInvoiceStatus } from "./types";
import { Money, numInput, useAct } from "./shared";

const TONE: Record<SupplierInvoiceStatus, Tone> = { received: "neutral", to_attribute: "warn", checked: "info", approved: "accent", paid: "ok", disputed: "bad", cancelled: "neutral" };
const empty = { partner_id: "", kind: "subcontractor", number: "", invoice_date: "", due_date: "", total_excl: "", total_vat: "", reverse_charge: false, purchase_order_id: "", lot_id: "", notes: "" };
type Form = typeof empty & { id?: string; file?: File | null };

export const discrepancyText = (d: Discrepancy) =>
  t(`finances.discrepancy.${d.kind}`, { expected: d.expected === undefined ? "" : fmtEur(d.expected), actual: d.actual === undefined ? "" : fmtEur(d.actual), note: d.note ?? "" });

export function SupplierInvoices({ project }: { project: Project }) {
  const { canSeeInvoicing, canEditCosts, isAdmin } = useOrg();
  const { userId } = useAuth();
  const list = useSupplierInvoices(project.id);
  const partners = usePartners(project.org_id);
  const lots = useLots(project.id);
  const orders = usePurchaseOrders(project.id);
  const save = useSaveSupplierInvoice();
  const del = useDeleteSupplierInvoice();
  const check = useCheckSupplierInvoice();
  const approve = useApproveSupplierInvoice();
  const pay = useAddPayment();
  const { busy, error, act, clear } = useAct();
  const [form, setForm] = useState<Form | null>(null);
  const [paying, setPaying] = useState<{ invoice: SupplierInvoice; date: string; amount: string; reference: string } | null>(null);

  const canApprove = canEditCosts || isAdmin || (!!userId && project.manager_user_id === userId);
  const today = todayIso();
  const partnerName = (id: string | null) => partners.data?.find((p) => p.id === id)?.name ?? t("finances.sup.noPartner");
  const order = (id: string | null) => orders.data?.find((o) => o.id === id);

  const submit = () =>
    form &&
    act(async () => {
      const excl = numInput(form.total_excl);
      const vat = form.reverse_charge ? 0 : numInput(form.total_vat);
      const path = form.file ? await uploadFile(project.org_id, project.id, "factures-recues", form.file) : undefined;
      await save.mutateAsync({
        id: form.id,
        org_id: project.org_id,
        project_id: project.id,
        partner_id: form.partner_id || null,
        kind: form.kind as SupplierInvoice["kind"],
        number: form.number.trim(),
        source: form.file ? "upload" : "manual",
        invoice_date: form.invoice_date || null,
        due_date: form.due_date || null,
        total_excl: excl,
        total_vat: vat,
        total_incl: round2(excl + vat),
        reverse_charge: form.reverse_charge,
        purchase_order_id: form.purchase_order_id || null,
        lot_id: form.lot_id || order(form.purchase_order_id)?.lot_id || null,
        notes: form.notes,
        ...(path ? { file_path: path } : {}),
      });
      setForm(null);
    });
  const edit = (s: SupplierInvoice) =>
    setForm({ id: s.id, partner_id: s.partner_id ?? "", kind: s.kind, number: s.number, invoice_date: s.invoice_date ?? "", due_date: s.due_date ?? "", total_excl: String(num(s.total_excl)), total_vat: String(num(s.total_vat)), reverse_charge: s.reverse_charge, purchase_order_id: s.purchase_order_id ?? "", lot_id: s.lot_id ?? "", notes: s.notes });

  if (list.isLoading) return <Spinner />;
  if (list.error) return <ErrorNote error={list.error} />;
  const rows = list.data ?? [];
  const due = rows.filter((s) => ["received", "checked", "approved"].includes(s.status)).sort((a, b) => (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999"));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">
          {t("finances.sup.summary", { n: due.length })} <Money v={due.reduce((s, x) => s + num(x.total_incl) - num(x.paid_amount), 0)} />
        </p>
        <button type="button" className="btn-accent" onClick={() => (clear(), setForm({ ...empty, invoice_date: today }))}>
          <Plus className="h-4 w-4" /> {t("finances.sup.new")}
        </button>
      </div>
      {error != null && !form && !paying && <ErrorNote error={error} />}

      {due.length > 0 && (
        <Card title={t("finances.sup.schedule")}>
          <ul className="divide-y divide-line/60 text-sm">
            {due.map((s) => {
              const late = daysLate(s.due_date, today);
              return (
                <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span>
                    <span className="num">{fmtDate(s.due_date)}</span> · {partnerName(s.partner_id)} · {s.number || "—"}
                    {late > 0 && <Badge tone="bad" className="ml-2">{t("finances.inv.late", { n: late })}</Badge>}
                    {s.status !== "approved" && <Badge tone="neutral" className="ml-2">{t("finances.sup.notApproved")}</Badge>}
                  </span>
                  <Money v={num(s.total_incl) - num(s.paid_amount)} />
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      {rows.length === 0 ? (
        <EmptyState title={t("finances.sup.empty")} body={t("finances.sup.emptyBody")} />
      ) : (
        rows.map((s) => {
          const po = order(s.purchase_order_id);
          const open = ["received", "to_attribute", "checked", "disputed"].includes(s.status);
          return (
            <Card key={s.id}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{partnerName(s.partner_id)}</span>
                    <span className="num text-sm text-muted">{s.number}</span>
                    <Badge tone="neutral">{t(`finances.supKind.${s.kind}`)}</Badge>
                    <Badge tone={TONE[s.status]}>{t(`finances.supStatus.${s.status}`)}</Badge>
                    {s.reverse_charge && <Badge tone="info">{t("finances.inv.reverseCharge")}</Badge>}
                  </div>
                  <p className="mt-1 text-xs text-muted">
                    {t("finances.sup.dated", { date: fmtDate(s.invoice_date) })} · {t("finances.inv.dueOn", { date: fmtDate(s.due_date) })}
                    {po ? ` · ${t("finances.sup.order", { n: po.number || po.title, amount: fmtEur(num(po.amount)) })}` : s.kind === "subcontractor" ? ` · ${t("finances.sup.noOrder")}` : ""}
                  </p>
                  {s.withholding_30bis && (
                    <p className="mt-2 flex items-start gap-2 rounded-xl bg-bad/10 px-3 py-2 text-sm text-bad">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {t("finances.sup.withholding")}
                    </p>
                  )}
                  {s.compliance_ok === true && <p className="mt-1 text-xs text-ok">{t("finances.sup.complianceOk", { date: fmtDate(s.compliance_checked_at) })}</p>}
                  {(s.discrepancies ?? []).filter((d) => d.kind !== "art30bis").length > 0 && (
                    <ul className="mt-2 space-y-1 text-sm text-warn">
                      {s.discrepancies.filter((d) => d.kind !== "art30bis").map((d, i) => (
                        <li key={i}>• {discrepancyText(d)}</li>
                      ))}
                    </ul>
                  )}
                  {s.status === "checked" && (s.discrepancies ?? []).length === 0 && <p className="mt-1 text-xs text-ok">{t("finances.sup.noDiscrepancy")}</p>}
                  {s.file_path && (
                    <button type="button" className="mt-2 inline-flex items-center gap-1 text-xs text-accent" onClick={() => s.file_path && fileUrl(s.file_path).then((u) => window.open(u, "_blank"))}>
                      <Paperclip className="h-3.5 w-3.5" /> {t("finances.sup.file")}
                    </button>
                  )}
                </div>
                <div className="text-right">
                  <div className="text-lg font-semibold">
                    <Money v={s.total_incl} />
                  </div>
                  <div className="text-xs text-muted">
                    {t("finances.col.totalExcl")} <Money v={s.total_excl} /> · {t("finances.col.vat")} <Money v={s.total_vat} />
                  </div>
                  {num(s.paid_amount) !== 0 && (
                    <div className="text-xs text-muted">
                      {t("finances.inv.paid")} <Money v={s.paid_amount} />
                    </div>
                  )}
                </div>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                {open && (
                  <button type="button" className="btn-outline" onClick={() => (clear(), edit(s))}>
                    {t("common.edit")}
                  </button>
                )}
                {open && (
                  <button type="button" className="btn-outline" disabled={busy} onClick={() => act(() => check.mutateAsync(s.id))}>
                    {t("finances.sup.check")}
                  </button>
                )}
                {canApprove && ["received", "checked", "disputed"].includes(s.status) && (
                  <button type="button" className="btn-accent" disabled={busy} onClick={() => (!s.withholding_30bis || window.confirm(t("finances.sup.approveWithholding"))) && act(() => approve.mutateAsync({ id: s.id, decision: "approve" }))}>
                    {t("finances.sup.approve")}
                  </button>
                )}
                {canApprove && ["received", "checked", "approved"].includes(s.status) && num(s.paid_amount) === 0 && (
                  <button type="button" className="btn-ghost text-bad" disabled={busy} onClick={() => act(() => approve.mutateAsync({ id: s.id, decision: "dispute" }))}>
                    {t("finances.sup.dispute")}
                  </button>
                )}
                {canSeeInvoicing && s.status === "approved" && (
                  <button type="button" className="btn-accent" onClick={() => (clear(), setPaying({ invoice: s, date: today, amount: String(round2(num(s.total_incl) - num(s.paid_amount))), reference: "" }))}>
                    {t("finances.pay.add")}
                  </button>
                )}
                {open && (
                  <button type="button" className="btn-ghost" disabled={busy} onClick={() => window.confirm(t("finances.sup.deleteConfirm")) && act(() => del.mutateAsync(s.id))}>
                    {t("common.delete")}
                  </button>
                )}
              </div>
            </Card>
          );
        })
      )}
      <p className="text-xs text-faint">{t("finances.sup.rule")}</p>

      <Modal
        open={!!form}
        onClose={() => setForm(null)}
        title={form?.id ? t("finances.sup.editTitle") : t("finances.sup.new")}
        wide
        footer={
          <>
            <button type="button" className="btn-ghost" onClick={() => setForm(null)}>
              {t("common.cancel")}
            </button>
            <button type="button" className="btn-accent" disabled={busy || !form?.partner_id || !form?.total_excl} onClick={submit}>
              {busy ? t("common.saving") : t("common.save")}
            </button>
          </>
        }
      >
        {form && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("finances.sup.partner")}>
              <select className="input" value={form.partner_id} onChange={(e) => setForm({ ...form, partner_id: e.target.value })}>
                <option value="">—</option>
                {(partners.data ?? [])
                  .filter((p) => p.kind === "subcontractor" || p.kind === "supplier" || p.kind === "other")
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
              </select>
            </Field>
            <Field label={t("finances.sup.kind")}>
              <select className="input" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
                {["subcontractor", "materials", "other"].map((k) => (
                  <option key={k} value={k}>
                    {t(`finances.supKind.${k}`)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t("finances.sup.number")}>
              <input className="input" value={form.number} onChange={(e) => setForm({ ...form, number: e.target.value })} />
            </Field>
            <Field label={t("finances.sup.purchaseOrder")} hint={t("finances.sup.purchaseOrderHint")}>
              <select className="input" value={form.purchase_order_id} onChange={(e) => setForm({ ...form, purchase_order_id: e.target.value })}>
                <option value="">—</option>
                {(orders.data ?? [])
                  .filter((o) => o.status !== "cancelled" && (!form.partner_id || o.partner_id === form.partner_id))
                  .map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.number || o.title} · {fmtEur(num(o.amount))}
                    </option>
                  ))}
              </select>
            </Field>
            <Field label={t("finances.sup.invoiceDate")}>
              <input type="date" className="input" value={form.invoice_date} onChange={(e) => setForm({ ...form, invoice_date: e.target.value })} />
            </Field>
            <Field label={t("finances.inv.dueDate")}>
              <input type="date" className="input" value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} />
            </Field>
            <Field label={t("finances.col.totalExcl")}>
              <input className="input num" inputMode="decimal" value={form.total_excl} onChange={(e) => setForm({ ...form, total_excl: e.target.value })} />
            </Field>
            <Field label={t("finances.col.vat")} hint={form.reverse_charge ? t("finances.sup.vatReverse") : undefined}>
              <input className="input num" inputMode="decimal" disabled={form.reverse_charge} value={form.reverse_charge ? "0" : form.total_vat} onChange={(e) => setForm({ ...form, total_vat: e.target.value })} />
            </Field>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={form.reverse_charge} onChange={(e) => setForm({ ...form, reverse_charge: e.target.checked })} /> {t("finances.inv.reverseCharge")}
            </label>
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
            <Field label={t("finances.sup.fileField")} className="sm:col-span-2">
              <input type="file" accept="application/pdf,image/*,.xml" className="text-sm" onChange={(e) => setForm({ ...form, file: e.target.files?.[0] ?? null })} />
            </Field>
            <Field label={t("common.notes")} className="sm:col-span-2">
              <input className="input" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            </Field>
            {error != null && (
              <div className="sm:col-span-2">
                <ErrorNote error={error} />
              </div>
            )}
          </div>
        )}
      </Modal>

      <Modal
        open={!!paying}
        onClose={() => setPaying(null)}
        title={t("finances.pay.supplierTitle", { n: paying ? partnerName(paying.invoice.partner_id) : "" })}
        footer={
          <>
            <button type="button" className="btn-ghost" onClick={() => setPaying(null)}>
              {t("common.cancel")}
            </button>
            <button
              type="button"
              className="btn-accent"
              disabled={busy || !paying || numInput(paying.amount) === 0}
              onClick={() =>
                paying &&
                act(async () => {
                  await pay.mutateAsync({ project_id: project.id, supplier_invoice_id: paying.invoice.id, paid_on: paying.date, amount: numInput(paying.amount), method: t("finances.pay.transfer"), reference: paying.reference });
                  setPaying(null);
                })
              }
            >
              {t("finances.pay.save")}
            </button>
          </>
        }
      >
        {paying && (
          <div className="grid gap-4 sm:grid-cols-2">
            {paying.invoice.withholding_30bis && <p className="rounded-xl bg-bad/10 px-3 py-2 text-sm text-bad sm:col-span-2">{t("finances.sup.withholding")}</p>}
            <Field label={t("common.date")}>
              <input type="date" className="input" value={paying.date} onChange={(e) => setPaying({ ...paying, date: e.target.value })} />
            </Field>
            <Field label={t("finances.pay.amount")}>
              <input className="input num" inputMode="decimal" value={paying.amount} onChange={(e) => setPaying({ ...paying, amount: e.target.value })} />
            </Field>
            <Field label={t("finances.pay.reference")} className="sm:col-span-2">
              <input className="input" value={paying.reference} onChange={(e) => setPaying({ ...paying, reference: e.target.value })} />
            </Field>
            {error != null && (
              <div className="sm:col-span-2">
                <ErrorNote error={error} />
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
