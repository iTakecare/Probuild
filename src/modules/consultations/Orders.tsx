/**
 * Bons de commande du chantier (§ 4.7). Un bon naît en brouillon à l'attribution : rien n'est envoyé d'office.
 * « Envoyé » puis « Accepté » l'ajoutent aux engagements du chantier (suivi financier).
 */
import { useState } from "react";
import { ChevronDown, ChevronRight, ClipboardList } from "lucide-react";
import { t } from "@/i18n";
import { useCurrentOrg, useOrg } from "@/app/org";
import { useLots, usePartners } from "@/app/api";
import type { Project } from "@/domain/types";
import { Badge, EmptyState, ErrorNote, Spinner } from "@/components/ui";
import { fmtDate, fmtEur, fmtNum } from "@/lib/format";
import { useOrderItems, useProjectOrders, useUpdateOrder } from "./api";
import { ORDER_TONE } from "./shared";
import type { PurchaseOrder } from "./types";

export function Orders({ project }: { project: Project }) {
  const org = useCurrentOrg();
  const { canEditCosts } = useOrg();
  const orders = useProjectOrders(project.id);
  const partners = usePartners(org.id);
  const lots = useLots(project.id);
  const update = useUpdateOrder(project.id);
  const [open, setOpen] = useState<string | null>(null);

  const partnerName = new Map((partners.data ?? []).map((p) => [p.id, p.name]));
  const lotName = new Map((lots.data ?? []).map((l) => [l.id, [l.code, l.name].filter(Boolean).join(" · ")]));
  const list = orders.data ?? [];
  const engaged = list.filter((o) => o.kind !== "materials" && (o.status === "sent" || o.status === "accepted")).reduce((s, o) => s + Number(o.amount), 0);
  const setStatus = (o: PurchaseOrder, status: PurchaseOrder["status"]) => update.mutate({ id: o.id, status, ...(status === "sent" && !o.sent_at ? { sent_at: new Date().toISOString() } : {}) });

  if (orders.isLoading) return <Spinner />;
  return (
    <>
      <ErrorNote error={orders.error ?? update.error} />
      {list.length === 0 ? (
        <EmptyState icon={<ClipboardList className="h-8 w-8" />} title={t("consultations.orders.empty")} body={t("consultations.orders.emptyBody")} />
      ) : (
        <>
          <p className="mb-3 text-sm text-muted">{t("consultations.orders.engaged", { amount: fmtEur(engaged) })}</p>
          <div className="card divide-y divide-line/70 overflow-hidden">
            {list.map((o) => (
              <div key={o.id}>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5">
                  <button type="button" className="flex min-w-0 flex-1 items-start gap-2 text-left" onClick={() => setOpen(open === o.id ? null : o.id)} aria-expanded={open === o.id}>
                    {open === o.id ? <ChevronDown className="mt-0.5 h-4 w-4 shrink-0 text-muted" /> : <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-muted" />}
                    <span className="min-w-0">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="num font-medium">{o.number || "—"}</span>
                        <span className="truncate">{partnerName.get(o.partner_id) ?? "—"}</span>
                        <Badge tone={ORDER_TONE[o.status]}>{t(`consultations.orderStatuses.${o.status}`)}</Badge>
                      </span>
                      <span className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-muted">
                        {o.title && <span>{o.title}</span>}
                        {o.lot_id && lotName.get(o.lot_id) && <span>{lotName.get(o.lot_id)}</span>}
                        <span>{t(`consultations.orderKinds.${o.kind}`)}</span>
                        {o.sent_at && <span>{t("consultations.orders.sentOn", { date: fmtDate(o.sent_at) })}</span>}
                      </span>
                    </span>
                  </button>
                  <div className="num text-sm font-semibold">{fmtEur(Number(o.amount))}</div>
                  {canEditCosts && (
                    <div className="flex gap-2">
                      {o.status === "draft" && (
                        <button type="button" className="btn-outline" disabled={update.isPending} onClick={() => setStatus(o, "sent")}>
                          {t("consultations.orders.markSent")}
                        </button>
                      )}
                      {o.status === "sent" && (
                        <button type="button" className="btn-outline" disabled={update.isPending} onClick={() => setStatus(o, "accepted")}>
                          {t("consultations.orders.markAccepted")}
                        </button>
                      )}
                      {o.status !== "cancelled" && (
                        <button type="button" className="btn-ghost text-bad" disabled={update.isPending} onClick={() => window.confirm(t("consultations.orders.cancelConfirm")) && setStatus(o, "cancelled")}>
                          {t("common.cancel")}
                        </button>
                      )}
                    </div>
                  )}
                </div>
                {open === o.id && <OrderLines orderId={o.id} />}
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs text-faint">{t("consultations.orders.hint")}</p>
        </>
      )}
    </>
  );
}

function OrderLines({ orderId }: { orderId: string }) {
  const lines = useOrderItems(orderId);
  if (lines.isLoading) return <Spinner />;
  if (lines.error) return <div className="px-5 pb-4"><ErrorNote error={lines.error} /></div>;
  if ((lines.data ?? []).length === 0) return <p className="px-5 pb-4 text-sm text-muted">{t("consultations.orders.noLines")}</p>;
  return (
    <div className="overflow-x-auto border-t border-line/60 bg-surface-2/50 px-5 py-3">
      <table className="w-full min-w-[28rem] text-sm">
        <tbody>
          {(lines.data ?? []).map((l) => (
            <tr key={l.id} className="border-b border-line/50 last:border-0">
              <td className="py-1.5 pr-3">{l.label}</td>
              <td className="num whitespace-nowrap py-1.5 pr-3 text-right text-muted">
                {fmtNum(Number(l.quantity), Number.isInteger(Number(l.quantity)) ? 0 : 2)} {l.unit}
              </td>
              <td className="num py-1.5 pr-3 text-right text-muted">{fmtEur(Number(l.unit_price))}</td>
              <td className="num py-1.5 text-right font-medium">{fmtEur(Number(l.quantity) * Number(l.unit_price))}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
