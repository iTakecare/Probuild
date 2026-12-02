/** Vue financière d'un chantier : vendu, coût prévu, engagé, facturé, encaissé, marges, par chantier et par lot (§ 8.1). */
import { AlertTriangle } from "lucide-react";
import { Badge, Card, EmptyState, ErrorNote, Spinner, Stat } from "@/components/ui";
import { fmtEur, fmtPct } from "@/lib/format";
import { t } from "@/i18n";
import { useOrg } from "@/app/org";
import type { Project } from "@/domain/types";
import { financialAlerts, margins, num, type FinancialAlert } from "./calc";
import { useLotFinancials, useProjectFinancials } from "./api";
import { Money, TableWrap, Td, Th } from "./shared";

export const alertText = (a: FinancialAlert) =>
  a.kind === "budget_overrun"
    ? t("finances.alert.budget_overrun", { n: fmtPct(a.value) })
    : a.kind === "margin_low"
      ? t("finances.alert.margin_low", { n: fmtPct(a.value) })
      : a.kind === "overdue"
        ? t("finances.alert.overdue", { n: fmtEur(a.value) })
        : a.kind === "invoiced_over_sale"
          ? t("finances.alert.invoiced_over_sale", { n: fmtEur(a.value) })
          : t("finances.alert.supplier_over_committed", { n: fmtEur(a.value) });

const tone = (p: number | null) => (p === null ? undefined : p < 0 ? "bad" : p < 12 ? "warn" : "ok");

export function Overview({ project }: { project: Project }) {
  const { canSeeInvoicing } = useOrg();
  const fin = useProjectFinancials(project.id);
  const lots = useLotFinancials(project.id);
  if (fin.isLoading || lots.isLoading) return <Spinner />;
  if (fin.error || lots.error) return <ErrorNote error={fin.error ?? lots.error} />;
  const f = fin.data;
  if (!f) return <EmptyState title={t("finances.overview.empty")} body={t("finances.overview.emptyBody")} />;
  const m = margins(f);
  const alerts = financialAlerts(f);
  const pending = num(f.change_orders_pending_sale);

  return (
    <div className="space-y-6">
      {alerts.length > 0 && (
        <div className="space-y-2">
          {alerts.map((a) => (
            <div key={a.kind} className={`flex items-start gap-2 rounded-xl px-4 py-3 text-sm ${a.severity === "bad" ? "bg-bad/10 text-bad" : "bg-warn/15 text-warn"}`}>
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{alertText(a)}</span>
            </div>
          ))}
        </div>
      )}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={t("finances.overview.sale")} value={fmtEur(m.sale)} hint={t("finances.overview.saleHint", { quote: fmtEur(num(f.quote_total)), co: fmtEur(num(f.change_orders_sale)) })} />
        <Stat label={t("finances.overview.plannedCost")} value={fmtEur(m.plannedCost)} hint={t("finances.overview.plannedCostHint", { co: fmtEur(num(f.change_orders_cost)) })} />
        <Stat label={t("finances.overview.committed")} value={fmtEur(m.committed)} hint={t("finances.overview.committedHint", { sub: fmtEur(num(f.committed_subcontractors)), mat: fmtEur(num(f.committed_materials)), labor: fmtEur(num(f.committed_labor)) })} />
        <Stat label={t("finances.overview.supplierInvoiced")} value={fmtEur(num(f.supplier_invoiced))} hint={t("finances.overview.supplierDue", { n: fmtEur(num(f.supplier_due_incl)) })} />
        <Stat label={t("finances.overview.plannedMargin")} value={fmtEur(m.plannedMargin)} hint={fmtPct(m.plannedMarginPct)} tone={tone(m.plannedMarginPct)} />
        <Stat label={t("finances.overview.actualMargin")} value={fmtEur(m.actualMargin)} hint={t("finances.overview.actualMarginHint", { pct: fmtPct(m.actualMarginPct), cost: fmtEur(m.actualCost) })} tone={m.actualCost > 0 ? tone(m.actualMarginPct) : undefined} />
        {canSeeInvoicing && <Stat label={t("finances.overview.invoiced")} value={fmtEur(m.invoiced)} hint={t("finances.overview.toInvoice", { n: fmtEur(m.toInvoice) })} />}
        {canSeeInvoicing && <Stat label={t("finances.overview.collected")} value={fmtEur(m.collected)} hint={t("finances.overview.outstanding", { n: fmtEur(m.outstanding) })} tone={num(f.overdue_incl) > 0 ? "warn" : undefined} />}
      </div>
      {pending !== 0 && <p className="text-sm text-muted">{t("finances.overview.pendingChangeOrders", { n: fmtEur(pending) })}</p>}
      {f.change_orders_delay_days !== 0 && <p className="text-sm text-muted">{t("finances.overview.delay", { n: f.change_orders_delay_days })}</p>}

      <Card title={t("finances.overview.byLot")}>
        {(lots.data ?? []).length === 0 ? (
          <p className="text-sm text-muted">{t("finances.overview.noLots")}</p>
        ) : (
          <TableWrap>
            <thead>
              <tr className="border-b border-line/70">
                <Th>{t("finances.col.lot")}</Th>
                <Th right>{t("finances.col.sold")}</Th>
                <Th right>{t("finances.col.plannedCost")}</Th>
                <Th right>{t("finances.col.committed")}</Th>
                <Th right>{t("finances.col.supplierInvoiced")}</Th>
                <Th right>{t("finances.col.plannedMargin")}</Th>
                <Th right>{t("finances.col.actualMargin")}</Th>
              </tr>
            </thead>
            <tbody>
              {(lots.data ?? []).map((l) => {
                const lm = margins(l);
                const la = financialAlerts(l);
                return (
                  <tr key={l.lot_id} className="border-b border-line/50 last:border-0">
                    <Td>
                      <div className="font-medium">
                        {l.code} {l.name}
                      </div>
                      {la.map((a) => (
                        <Badge key={a.kind} tone={a.severity === "bad" ? "bad" : "warn"} className="mr-1 mt-1">
                          {alertText(a)}
                        </Badge>
                      ))}
                    </Td>
                    <Td right>
                      <Money v={lm.sale} />
                    </Td>
                    <Td right>
                      <Money v={lm.plannedCost} />
                    </Td>
                    <Td right>
                      <Money v={lm.committed} />
                    </Td>
                    <Td right>
                      <Money v={l.supplier_invoiced} />
                    </Td>
                    <Td right>
                      <Money v={lm.plannedMargin} />
                      <div className="text-xs text-muted">{fmtPct(lm.plannedMarginPct)}</div>
                    </Td>
                    <Td right>
                      {lm.actualCost > 0 ? (
                        <>
                          <Money v={lm.actualMargin} className={lm.actualMargin < 0 ? "text-bad" : undefined} />
                          <div className="text-xs text-muted">{fmtPct(lm.actualMarginPct)}</div>
                        </>
                      ) : (
                        <span className="text-faint">—</span>
                      )}
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </TableWrap>
        )}
        <p className="mt-3 text-xs text-faint">{t("finances.overview.rule")}</p>
      </Card>
    </div>
  );
}
