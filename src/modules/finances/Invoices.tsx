/** Facturation client d'un chantier (§ 8.3) : acompte, situations, facture finale, contrôle, émission, paiements, relances. */
import { useMemo, useState } from "react";
import { Download, FileText, Plus, Send, Trash2 } from "lucide-react";
import { Badge, Card, EmptyState, ErrorNote, Field, Modal, Spinner, type Tone } from "@/components/ui";
import { fmtDate, fmtEur, todayIso } from "@/lib/format";
import { t } from "@/i18n";
import { useCurrentOrg, useOrg } from "@/app/org";
import { SendEmailButton } from "@/components/email";
import { useItems, usePartners } from "@/app/api";
import { itemTitle, type Project } from "@/domain/types";
import { daysLate, depositLine, finalLines, invoiceTotals, lineAmount, num, progressLines, round2, type BillableItem, type DraftLine } from "./calc";
import {
  useAddPayment, useChangeOrders, useCreateInvoice, useCreditInvoice, useDeleteInvoice, useDeletePayment, useInvoices, useIssueInvoice, useLogReminder, usePayments,
  useFinanceSettings, usePeppolTransmissions, useProjectFinancials, useProjectInvoiceLines, useQueuePeppol, useReplaceLines, useSaveInvoice, useStatementLines, useStatements, useUnqueuePeppol,
} from "./api";
import type { Invoice, InvoiceKind, InvoiceLine, InvoiceStatus } from "./types";
import { invoicePrintable, reminderText, ublCheck, ublFile, ublParts } from "./exports";
import { peppolSettings, peppolState, type PeppolState } from "./peppol";
import { endpointText, peppolEndpoint, ublBlocked, ublFileName } from "./ubl";
import { PeppolStatus } from "./PeppolStatus";
import { Money, TableWrap, Td, Th, download, numInput, openPrintable, useAct } from "./shared";

const TONE: Record<InvoiceStatus, Tone> = { draft: "neutral", controlled: "info", sent: "accent", partially_paid: "warn", paid: "ok", cancelled: "neutral" };
const ISSUED: InvoiceStatus[] = ["sent", "partially_paid", "paid"];
const PEPPOL_TONE: Record<Exclude<PeppolState, "none">, Tone> = { ready: "info", sent: "accent", delivered: "ok", failed: "bad" };
const toDraft = (l: InvoiceLine): DraftLine => ({ item_id: l.item_id, lot_id: l.lot_id, change_order_id: l.change_order_id, deducts_invoice_id: l.deducts_invoice_id, label: l.label, unit: l.unit, quantity: num(l.quantity), unit_price: num(l.unit_price), progress_pct: l.progress_pct === null ? null : num(l.progress_pct), vat_rate: num(l.vat_rate), position: l.position });
const freeLine = (vat: number, position: number): DraftLine => ({ item_id: null, lot_id: null, change_order_id: null, deducts_invoice_id: null, label: "", unit: "pce", quantity: 1, unit_price: 0, progress_pct: null, vat_rate: vat, position });

export function Invoices({ project }: { project: Project }) {
  const { isAdmin, canSeeInvoicing } = useOrg();
  const org = useCurrentOrg();
  const invoices = useInvoices(project.id);
  const allLines = useProjectInvoiceLines(project.id);
  const payments = usePayments(project.id);
  const partners = usePartners(project.org_id);
  const items = useItems(project.id);
  const changeOrders = useChangeOrders(project.id);
  const fin = useProjectFinancials(project.id);
  const statements = useStatements(project.id);
  const create = useCreateInvoice();
  const saveInv = useSaveInvoice();
  const replace = useReplaceLines();
  const del = useDeleteInvoice();
  const issue = useIssueInvoice();
  const credit = useCreditInvoice();
  const remind = useLogReminder();
  const addPayment = useAddPayment();
  const delPayment = useDeletePayment();
  const settings = useFinanceSettings(project.org_id, canSeeInvoicing);
  const transmissions = usePeppolTransmissions(project.org_id, canSeeInvoicing);
  const queue = useQueuePeppol();
  const unqueue = useUnqueuePeppol();
  const { busy, error, act, clear } = useAct();

  const [creating, setCreating] = useState<{ kind: InvoiceKind; pct: string; source: string } | null>(null);
  const [editing, setEditing] = useState<{ invoice: Invoice; lines: DraftLine[]; reverse: boolean; notes: string; due: string } | null>(null);
  const [paying, setPaying] = useState<{ invoice: Invoice; date: string; amount: string; method: string; reference: string } | null>(null);
  const [reminding, setReminding] = useState<Invoice | null>(null);
  const [copied, setCopied] = useState(false);
  const [einvoice, setEinvoice] = useState<Invoice | null>(null);
  const stLines = useStatementLines(creating && creating.source !== "items" ? creating.source : null);

  const vat = num(project.default_vat_rate) || 21;
  const live = useMemo(() => new Set((invoices.data ?? []).filter((i) => i.status !== "cancelled").map((i) => i.id)), [invoices.data]);
  const liveLines = useMemo(() => (allLines.data ?? []).filter((l) => live.has(l.invoice_id)), [allLines.data, live]);
  const linesOf = (id: string) => (allLines.data ?? []).filter((l) => l.invoice_id === id).sort((a, b) => a.position - b.position);
  const client = (inv: Invoice) => partners.data?.find((p) => p.id === (inv.client_partner_id ?? project.client_partner_id));

  /** Postes facturables : les postes feuilles du devis. */
  const billable: BillableItem[] = useMemo(() => {
    const all = items.data ?? [];
    const parents = new Set(all.map((i) => i.parent_id).filter(Boolean));
    return all.filter((i) => i.kind === "item" && !parents.has(i.id)).map((i) => ({ id: i.id, lot_id: i.lot_id, label: [i.code, itemTitle(i)].filter(Boolean).join(" "), quantity: i.quantity, unit_price: i.unit_price, vat_rate: i.vat_rate ?? vat }));
  }, [items.data, vat]);
  const invoicedPct = useMemo(() => {
    const m: Record<string, number> = {};
    for (const l of liveLines) if (l.item_id && l.unit === "%") m[l.item_id] = round2((m[l.item_id] ?? 0) + num(l.quantity));
    return m;
  }, [liveLines]);
  const sale = num(fin.data?.quote_total) + num(fin.data?.change_orders_sale);

  /** Lignes proposées pour une nouvelle facture, selon son type. */
  const proposal = (): DraftLine[] => {
    if (!creating) return [];
    if (creating.kind === "deposit") return [depositLine(num(fin.data?.quote_total), numInput(creating.pct), vat, t("finances.inv.depositLabel", { n: creating.pct, project: project.name }))];
    let cumulative: Record<string, number>;
    if (creating.source === "items") cumulative = Object.fromEntries((items.data ?? []).map((i) => [i.id, num(i.progress_pct)]));
    else cumulative = Object.fromEntries((stLines.data ?? []).map((l) => [l.item_id, num(l.validated_pct ?? l.declared_pct)]));
    const lines = creating.kind === "final" ? finalLines(billable, invoicedPct) : progressLines(billable, cumulative, invoicedPct);
    // Avenants validés qui n'ont pas encore été facturés
    const billedCo = new Set(liveLines.map((l) => l.change_order_id).filter(Boolean));
    for (const c of changeOrders.data ?? []) {
      if ((c.status === "validated" || c.status === "executed") && !billedCo.has(c.id) && num(c.sale_amount) !== 0)
        lines.push({ ...freeLine(num(c.vat_rate), lines.length), change_order_id: c.id, lot_id: c.lot_id, label: t("finances.inv.changeOrderLabel", { n: c.number, title: c.title }), unit: "fft", unit_price: num(c.sale_amount) });
    }
    // Acomptes émis : déduits au prorata sur une situation, en entier sur la facture finale
    const subtotal = invoiceTotals(lines).excl;
    for (const d of (invoices.data ?? []).filter((i) => i.kind === "deposit" && ISSUED.includes(i.status))) {
      const deducted = round2(liveLines.filter((l) => l.deducts_invoice_id === d.id).reduce((s, l) => s - lineAmount(l), 0));
      const rest = round2(num(d.total_excl) - deducted);
      const part = creating.kind === "final" ? rest : Math.min(rest, round2(sale > 0 ? (num(d.total_excl) * subtotal) / sale : 0));
      const dl = linesOf(d.id)[0];
      if (part > 0 && subtotal > 0) lines.push({ ...freeLine(dl ? num(dl.vat_rate) : vat, lines.length), deducts_invoice_id: d.id, label: t("finances.inv.deductionLabel", { n: d.number }), unit: "fft", quantity: -1, unit_price: Math.min(part, subtotal) });
    }
    return lines;
  };

  const loading = invoices.isLoading || allLines.isLoading || payments.isLoading;
  const failed = invoices.error ?? allLines.error ?? payments.error;
  if (loading) return <Spinner />;
  if (failed) return <ErrorNote error={failed} />;
  const rows = invoices.data ?? [];
  const proposed = creating ? proposal() : [];
  const proposedTotals = invoiceTotals(proposed, project.reverse_charge);
  const today = todayIso();

  const print = (inv: Invoice) => openPrintable(invoicePrintable(inv, linesOf(inv.id), org, client(inv), project));
  // Facture électronique : contrôle d'abord, fichier ensuite. « Prête à transmettre » ne veut jamais dire « transmise ».
  const peppol = peppolSettings(settings.data?.peppol);
  const partsOf = (inv: Invoice) => ublParts(inv, linesOf(inv.id), org, client(inv), project, rows.find((r) => r.id === inv.credits_invoice_id)?.number ?? null, peppol.participant_id);
  const stateOf = (inv: Invoice) => peppolState(transmissions.data ?? [], inv.id);
  const eParts = einvoice ? partsOf(einvoice) : null;
  const eIssues = eParts ? ublCheck(eParts) : [];
  const eState = einvoice ? stateOf(einvoice) : "none";
  const eRow = einvoice ? (transmissions.data ?? []).find((r) => r.invoice_id === einvoice.id && r.direction === "out") : undefined;
  const reminder = reminding ? reminderText(reminding, org, client(reminding)) : null;
  const editTotals = editing ? invoiceTotals(editing.lines, editing.reverse) : null;
  const setLine = (i: number, patch: Partial<DraftLine>) => editing && setEditing({ ...editing, lines: editing.lines.map((l, k) => (k === i ? { ...l, ...patch } : l)) });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">{t("finances.inv.peppolNote")}</p>
        <button type="button" className="btn-accent" onClick={() => (clear(), setCreating({ kind: rows.some((r) => r.kind === "deposit" && r.status !== "cancelled") ? "progress" : "deposit", pct: "30", source: "items" }))}>
          <Plus className="h-4 w-4" /> {t("finances.inv.new")}
        </button>
      </div>
      {error != null && !creating && !editing && !paying && !reminding && !einvoice && <ErrorNote error={error} />}
      {rows.length === 0 ? (
        <EmptyState title={t("finances.inv.empty")} body={t("finances.inv.emptyBody")} icon={<FileText className="h-6 w-6" />} />
      ) : (
        rows.map((inv) => {
          const rest = round2(num(inv.total_incl) - num(inv.paid_amount));
          const late = inv.status === "sent" || inv.status === "partially_paid" ? daysLate(inv.due_date, today) : 0;
          const pays = (payments.data ?? []).filter((p) => p.invoice_id === inv.id);
          return (
            <Card key={inv.id}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="num font-semibold">{inv.number || t("finances.inv.noNumber")}</span>
                    <Badge tone="neutral">{t(`finances.invKind.${inv.kind}`)}</Badge>
                    <Badge tone={TONE[inv.status]}>{t(`finances.invStatus.${inv.status}`)}</Badge>
                    {late > 0 && <Badge tone="bad">{t("finances.inv.late", { n: late })}</Badge>}
                    {inv.reverse_charge && <Badge tone="info">{t("finances.inv.reverseCharge")}</Badge>}
                    {stateOf(inv) !== "none" && <Badge tone={PEPPOL_TONE[stateOf(inv) as Exclude<PeppolState, "none">]}>{t(`finances.peppol.state.${stateOf(inv)}`)}</Badge>}
                  </div>
                  <p className="mt-1 text-xs text-muted">
                    {client(inv)?.name ?? t("finances.inv.noClient")}
                    {inv.issue_date && ` · ${t("finances.inv.issuedOn", { date: fmtDate(inv.issue_date) })}`}
                    {inv.due_date && ` · ${t("finances.inv.dueOn", { date: fmtDate(inv.due_date) })}`}
                    {inv.structured_communication && ` · ${inv.structured_communication}`}
                  </p>
                  {inv.reminder_count > 0 && <p className="mt-1 text-xs text-warn">{t("finances.inv.reminded", { n: inv.reminder_count, date: fmtDate(inv.last_reminder_at) })}</p>}
                  {inv.notes && <p className="mt-1 text-xs text-muted">{inv.notes}</p>}
                </div>
                <div className="text-right">
                  <div className="text-lg font-semibold">
                    <Money v={inv.total_incl} />
                  </div>
                  <div className="text-xs text-muted">
                    {t("finances.col.totalExcl")} <Money v={inv.total_excl} /> · {t("finances.col.vat")} <Money v={inv.total_vat} />
                  </div>
                  {ISSUED.includes(inv.status) && (
                    <div className="text-xs text-muted">
                      {t("finances.inv.paid")} <Money v={inv.paid_amount} /> · {t("finances.inv.rest")} <Money v={rest} className={rest > 0 && late > 0 ? "text-bad" : undefined} />
                    </div>
                  )}
                </div>
              </div>
              {pays.length > 0 && (
                <ul className="mt-3 space-y-1 text-xs text-muted">
                  {pays.map((p) => (
                    <li key={p.id} className="flex items-center gap-2">
                      <span>
                        {fmtDate(p.paid_on)} · <Money v={p.amount} /> {p.method && `· ${p.method}`} {p.reference && `· ${p.reference}`}
                      </span>
                      <button type="button" className="text-faint hover:text-bad" aria-label={t("common.delete")} onClick={() => window.confirm(t("finances.pay.deleteConfirm")) && act(() => delPayment.mutateAsync(p.id))}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-4 flex flex-wrap gap-2">
                {inv.status === "draft" && (
                  <button type="button" className="btn-outline" onClick={() => (clear(), setEditing({ invoice: inv, lines: linesOf(inv.id).map(toDraft), reverse: inv.reverse_charge, notes: inv.notes, due: inv.due_date ?? "" }))}>
                    {t("finances.inv.editLines")}
                  </button>
                )}
                {inv.status === "draft" && isAdmin && (
                  <button type="button" className="btn-accent" disabled={busy} onClick={() => act(() => saveInv.mutateAsync({ id: inv.id, status: "controlled" }))}>
                    {t("finances.inv.control")}
                  </button>
                )}
                {inv.status === "draft" && !isAdmin && <span className="self-center text-xs text-muted">{t("finances.inv.controlByAdmin")}</span>}
                {inv.status === "controlled" && (
                  <>
                    <button type="button" className="btn-accent" disabled={busy} onClick={() => window.confirm(t("finances.inv.issueConfirm")) && act(() => issue.mutateAsync({ id: inv.id, date: today }))}>
                      {t("finances.inv.issue")}
                    </button>
                    <button type="button" className="btn-outline" disabled={busy} onClick={() => act(() => saveInv.mutateAsync({ id: inv.id, status: "draft" }))}>
                      {t("finances.inv.backToDraft")}
                    </button>
                  </>
                )}
                {(inv.status === "sent" || inv.status === "partially_paid") && (
                  <>
                    <button type="button" className="btn-accent" onClick={() => (clear(), setPaying({ invoice: inv, date: today, amount: String(rest), method: t("finances.pay.transfer"), reference: "" }))}>
                      {t("finances.pay.add")}
                    </button>
                    <button type="button" className="btn-outline" onClick={() => (clear(), setCopied(false), setReminding(inv))}>
                      {t("finances.inv.remind")}
                    </button>
                  </>
                )}
                <button type="button" className="btn-outline" onClick={() => print(inv)}>
                  <FileText className="h-4 w-4" /> {inv.number ? t("finances.inv.pdf") : t("finances.inv.preview")}
                </button>
                {inv.number && (
                  <button type="button" className="btn-outline" onClick={() => (clear(), setEinvoice(inv))}>
                    <Send className="h-4 w-4" /> {t("finances.inv.ubl")}
                  </button>
                )}
                {ISSUED.includes(inv.status) && inv.kind !== "credit_note" && num(inv.paid_amount) === 0 && (
                  <button
                    type="button"
                    className="btn-ghost text-bad"
                    disabled={busy}
                    onClick={() => {
                      const reason = window.prompt(t("finances.inv.creditPrompt", { n: inv.number }));
                      if (reason !== null) void act(() => credit.mutateAsync({ id: inv.id, reason }));
                    }}
                  >
                    {t("finances.inv.credit")}
                  </button>
                )}
                {(inv.status === "draft" || inv.status === "controlled") && (
                  <button type="button" className="btn-ghost text-bad" disabled={busy} onClick={() => window.confirm(t("finances.inv.deleteConfirm")) && act(() => del.mutateAsync(inv.id))}>
                    {t("common.delete")}
                  </button>
                )}
              </div>
            </Card>
          );
        })
      )}
      <p className="text-xs text-faint">{t("finances.inv.rule")}</p>

      {/* Nouvelle facture */}
      <Modal
        open={!!creating}
        onClose={() => setCreating(null)}
        title={t("finances.inv.new")}
        wide
        footer={
          <>
            <button type="button" className="btn-ghost" onClick={() => setCreating(null)}>
              {t("common.cancel")}
            </button>
            <button
              type="button"
              className="btn-accent"
              disabled={busy || proposed.length === 0}
              onClick={() =>
                creating &&
                act(async () => {
                  await create.mutateAsync({
                    header: { project_id: project.id, client_partner_id: project.client_partner_id, kind: creating.kind, reverse_charge: project.reverse_charge, statement_id: creating.kind === "progress" && creating.source !== "items" ? creating.source : null },
                    lines: proposed,
                  });
                  setCreating(null);
                })
              }
            >
              {t("finances.inv.createDraft")}
            </button>
          </>
        }
      >
        {creating && (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t("finances.inv.kind")}>
                <select className="input" value={creating.kind} onChange={(e) => setCreating({ ...creating, kind: e.target.value as InvoiceKind })}>
                  {(["deposit", "progress", "final"] as InvoiceKind[]).map((k) => (
                    <option key={k} value={k}>
                      {t(`finances.invKind.${k}`)}
                    </option>
                  ))}
                </select>
              </Field>
              {creating.kind === "deposit" && (
                <Field label={t("finances.inv.depositPct")} hint={t("finances.inv.depositHint", { n: fmtEur(num(fin.data?.quote_total)) })}>
                  <input className="input num" inputMode="decimal" value={creating.pct} onChange={(e) => setCreating({ ...creating, pct: e.target.value })} />
                </Field>
              )}
              {creating.kind === "progress" && (
                <Field label={t("finances.inv.source")} hint={(statements.data ?? []).length === 0 ? t("finances.inv.noStatement") : undefined}>
                  <select className="input" value={creating.source} onChange={(e) => setCreating({ ...creating, source: e.target.value })}>
                    <option value="items">{t("finances.inv.sourceItems")}</option>
                    {(statements.data ?? []).map((s) => (
                      <option key={s.id} value={s.id}>
                        {t("finances.inv.sourceStatement", { n: s.number, date: fmtDate(s.period_end) })}
                      </option>
                    ))}
                  </select>
                </Field>
              )}
            </div>
            {!project.client_partner_id && <p className="rounded-xl bg-warn/15 px-3 py-2 text-sm text-warn">{t("finances.inv.noClientWarn")}</p>}
            {stLines.isLoading ? (
              <Spinner />
            ) : proposed.length === 0 ? (
              <p className="text-sm text-muted">{t(creating.kind === "final" ? "finances.inv.nothingLeft" : "finances.inv.nothingNew")}</p>
            ) : (
              <>
                <ul className="divide-y divide-line/60 text-sm">
                  {proposed.map((l, i) => (
                    <li key={i} className="flex items-start justify-between gap-3 py-2">
                      <span className="min-w-0">
                        {l.label}
                        {l.unit === "%" && <span className="block text-xs text-muted">{t("finances.inv.progressDetail", { delta: l.quantity, cum: l.progress_pct ?? 0 })}</span>}
                      </span>
                      <Money v={lineAmount(l)} />
                    </li>
                  ))}
                </ul>
                <div className="text-right text-sm">
                  {t("finances.col.totalExcl")} <Money v={proposedTotals.excl} /> · {t("finances.col.vat")} <Money v={proposedTotals.vat} /> ·{" "}
                  <strong>
                    {t("finances.col.totalIncl")} <Money v={proposedTotals.incl} />
                  </strong>
                </div>
                {project.reverse_charge && <p className="text-xs text-muted">{t("finances.inv.reverseChargeHint")}</p>}
              </>
            )}
            {error != null && <ErrorNote error={error} />}
          </div>
        )}
      </Modal>

      {/* Lignes d'un brouillon */}
      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        title={t("finances.inv.editTitle")}
        wide
        footer={
          <>
            <button type="button" className="btn-ghost" onClick={() => setEditing(null)}>
              {t("common.cancel")}
            </button>
            <button
              type="button"
              className="btn-accent"
              disabled={busy}
              onClick={() =>
                editing &&
                act(async () => {
                  await saveInv.mutateAsync({ id: editing.invoice.id, reverse_charge: editing.reverse, notes: editing.notes, due_date: editing.due || null });
                  await replace.mutateAsync({ invoice: editing.invoice, lines: editing.lines.filter((l) => l.label.trim() !== "") });
                  setEditing(null);
                })
              }
            >
              {t("common.save")}
            </button>
          </>
        }
      >
        {editing && editTotals && (
          <div className="space-y-4">
            <TableWrap>
              <thead>
                <tr className="border-b border-line/70">
                  <Th>{t("finances.print.description")}</Th>
                  <Th right>{t("finances.print.quantity")}</Th>
                  <Th right>{t("finances.print.unitPrice")}</Th>
                  <Th right>{t("finances.col.vatRate")}</Th>
                  <Th right>{t("finances.print.amount")}</Th>
                  <Th />
                </tr>
              </thead>
              <tbody>
                {editing.lines.map((l, i) => (
                  <tr key={i} className="border-b border-line/50">
                    <Td>
                      <input className="input min-w-[180px]" value={l.label} onChange={(e) => setLine(i, { label: e.target.value })} />
                    </Td>
                    <Td right>
                      <input className="input num w-24 text-right" inputMode="decimal" defaultValue={String(l.quantity)} onBlur={(e) => setLine(i, { quantity: numInput(e.target.value) })} />
                    </Td>
                    <Td right>
                      <input className="input num w-28 text-right" inputMode="decimal" defaultValue={String(l.unit_price)} onBlur={(e) => setLine(i, { unit_price: numInput(e.target.value) })} />
                    </Td>
                    <Td right>
                      <select className="input w-20" value={String(l.vat_rate)} onChange={(e) => setLine(i, { vat_rate: Number(e.target.value) })}>
                        {[21, 12, 6, 0].map((r) => (
                          <option key={r} value={r}>
                            {r} %
                          </option>
                        ))}
                      </select>
                    </Td>
                    <Td right>
                      <Money v={lineAmount(l)} />
                    </Td>
                    <Td>
                      <button type="button" className="btn-ghost h-8 w-8 px-0" aria-label={t("common.remove")} onClick={() => setEditing({ ...editing, lines: editing.lines.filter((_, k) => k !== i) })}>
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
            <button type="button" className="btn-outline" onClick={() => setEditing({ ...editing, lines: [...editing.lines, freeLine(vat, editing.lines.length)] })}>
              <Plus className="h-4 w-4" /> {t("finances.inv.addLine")}
            </button>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" className="mt-1" checked={editing.reverse} onChange={(e) => setEditing({ ...editing, reverse: e.target.checked })} />
                <span>
                  {t("finances.inv.reverseCharge")}
                  <span className="block text-xs text-muted">{t("finances.inv.reverseChargeHint")}</span>
                </span>
              </label>
              <Field label={t("finances.inv.dueDate")} hint={t("finances.inv.dueDateHint")}>
                <input type="date" className="input" value={editing.due} onChange={(e) => setEditing({ ...editing, due: e.target.value })} />
              </Field>
              <Field label={t("common.notes")} className="sm:col-span-2">
                <input className="input" value={editing.notes} onChange={(e) => setEditing({ ...editing, notes: e.target.value })} />
              </Field>
            </div>
            <div className="text-right text-sm">
              {editTotals.groups.map((g) => (
                <div key={g.rate} className="text-xs text-muted">
                  {t("finances.inv.vatGroup", { rate: g.rate, base: fmtEur(g.base), vat: fmtEur(g.vat) })}
                </div>
              ))}
              {t("finances.col.totalExcl")} <Money v={editTotals.excl} /> · {t("finances.col.vat")} <Money v={editTotals.vat} /> ·{" "}
              <strong>
                {t("finances.col.totalIncl")} <Money v={editTotals.incl} />
              </strong>
            </div>
            {editing.lines.some((l) => num(l.vat_rate) === 6) && !editing.reverse && <p className="text-xs text-muted">{t("finances.inv.reducedVatHint")}</p>}
            {error != null && <ErrorNote error={error} />}
          </div>
        )}
      </Modal>

      {/* Paiement */}
      <Modal
        open={!!paying}
        onClose={() => setPaying(null)}
        title={t("finances.pay.title", { n: paying?.invoice.number ?? "" })}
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
                  await addPayment.mutateAsync({ project_id: project.id, invoice_id: paying.invoice.id, paid_on: paying.date, amount: numInput(paying.amount), method: paying.method, reference: paying.reference });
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
            <Field label={t("common.date")}>
              <input type="date" className="input" value={paying.date} onChange={(e) => setPaying({ ...paying, date: e.target.value })} />
            </Field>
            <Field label={t("finances.pay.amount")}>
              <input className="input num" inputMode="decimal" value={paying.amount} onChange={(e) => setPaying({ ...paying, amount: e.target.value })} />
            </Field>
            <Field label={t("finances.pay.method")}>
              <input className="input" value={paying.method} onChange={(e) => setPaying({ ...paying, method: e.target.value })} />
            </Field>
            <Field label={t("finances.pay.reference")}>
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

      {/* Relance */}
      <Modal
        open={!!reminding}
        onClose={() => setReminding(null)}
        title={t("finances.reminder.title", { n: reminding?.number ?? "" })}
        wide
        footer={
          <>
            <button type="button" className="btn-ghost" onClick={() => setReminding(null)}>
              {t("common.close")}
            </button>
            <button type="button" className="btn-outline" onClick={() => reminder && navigator.clipboard?.writeText(`${reminder.subject}\n\n${reminder.body}`).then(() => setCopied(true))}>
              {copied ? t("finances.reminder.copied") : t("finances.reminder.copy")}
            </button>
            <button type="button" className="btn-accent" disabled={busy} onClick={() => reminding && act(() => remind.mutateAsync(reminding.id)).then((ok) => ok && setReminding(null))}>
              {t("finances.reminder.log")}
            </button>
          </>
        }
      >
        {reminder && (
          <div className="space-y-3">
            <p className="rounded-xl bg-info/15 px-3 py-2 text-sm text-info">{t("finances.reminder.noSend")}</p>
            <Field label={t("finances.reminder.subject")}>
              <input className="input" readOnly value={reminder.subject} />
            </Field>
            <Field label={t("finances.reminder.body")}>
              <textarea className="input h-64 py-2" readOnly value={reminder.body} />
            </Field>
            {reminding && client(reminding)?.email && (
              <SendEmailButton
                draft={{ orgId: org.id, projectId: project.id, kind: "facture_relance", to: client(reminding)?.email ?? "", toName: client(reminding)?.name ?? "", subject: reminder.subject, body: reminder.body }}
                onSent={() => void act(() => remind.mutateAsync(reminding.id))}
              />
            )}
            {error != null && <ErrorNote error={error} />}
          </div>
        )}
      </Modal>
      {/* Facture électronique (UBL, Peppol) */}
      <Modal
        open={!!einvoice}
        onClose={() => setEinvoice(null)}
        title={t("finances.ubl.title", { n: einvoice?.number ?? "" })}
        wide
        footer={
          <>
            <button type="button" className="btn-ghost" onClick={() => setEinvoice(null)}>
              {t("common.close")}
            </button>
            {eRow && (eState === "ready" || eState === "failed") && (
              <button type="button" className="btn-ghost text-bad" disabled={busy} onClick={() => act(() => unqueue.mutateAsync(eRow.id))}>
                {t("finances.peppol.withdraw")}
              </button>
            )}
            <button type="button" className="btn-outline" disabled={!eParts || ublBlocked(eIssues)} onClick={() => eParts && einvoice && download(ublFileName(einvoice.number), ublFile(eParts), "application/xml")}>
              <Download className="h-4 w-4" /> {t("finances.ubl.download")}
            </button>
            {(eState === "none" || eState === "failed") && (
              <button
                type="button"
                className="btn-accent"
                disabled={busy || !eParts || !einvoice || ublBlocked(eIssues) || !(ISSUED.includes(einvoice.status) || einvoice.status === "cancelled")}
                onClick={() => eParts && einvoice && act(() => queue.mutateAsync({ invoice: einvoice.id, ubl: ublFile(eParts), counterpart: endpointText(peppolEndpoint(eParts.buyer)) }))}
              >
                <Send className="h-4 w-4" /> {t("finances.peppol.prepare")}
              </button>
            )}
          </>
        }
      >
        {einvoice && eParts && (
          <div className="space-y-3 text-sm">
            <p className="text-muted">{t("finances.ubl.intro")}</p>
            {eIssues.length === 0 ? (
              <p className="rounded-xl bg-ok/15 px-3 py-2 text-ok">{t("finances.ubl.ok")}</p>
            ) : (
              <ul className="space-y-1.5">
                {eIssues.map((i) => (
                  <li key={i.code} className={i.level === "error" ? "rounded-xl bg-bad/10 px-3 py-2 text-bad" : "rounded-xl bg-warn/15 px-3 py-2 text-warn"}>
                    <strong>{i.level === "error" ? t("finances.ubl.missing") : t("finances.ubl.advice")}</strong> {t(`finances.ubl.issue.${i.code}`, { detail: i.detail ?? "" })}
                  </li>
                ))}
              </ul>
            )}
            <dl className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
              <div>
                <dt className="text-xs text-muted">{t("finances.ubl.sellerId")}</dt>
                <dd className="num">{endpointText(peppolEndpoint(eParts.seller)) || "—"}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">{t("finances.ubl.buyerId")}</dt>
                <dd className="num">{endpointText(peppolEndpoint(eParts.buyer)) || "—"}</dd>
              </div>
            </dl>
            <PeppolStatus orgId={org.id} participant={endpointText(peppolEndpoint(eParts.buyer))} />
            <p className={eState === "none" ? "text-muted" : "font-medium"}>
              {t(`finances.peppol.explain.${eState}`, { date: fmtDate(eRow?.sent_at ?? eRow?.created_at ?? null), error: eRow?.error ?? "" })}
            </p>
            <p className="text-xs text-faint">{peppol.provider === "none" ? t("finances.peppol.noProvider") : t("finances.peppol.providerSet", { name: peppol.provider === "other" ? peppol.provider_name || t("finances.peppol.provider.other") : t(`finances.peppol.provider.${peppol.provider}`) })}</p>
            {error != null && <ErrorNote error={error} />}
          </div>
        )}
      </Modal>
    </div>
  );
}
