/**
 * Tableau comparatif (§ 4.6) : une ligne par poste, une colonne par offre en vigueur. Moins-disant de chaque ligne,
 * écarts, postes non chiffrés, remarques et variantes, puis totaux, écart au coût budgété du devis, marge qui en résulte, délai.
 * Le coût budgété et la marge sont internes : le sous-traitant ne les voit jamais.
 */
import type { ReactNode } from "react";
import { AlertTriangle, MessageSquare, Shuffle, Trophy } from "lucide-react";
import { t } from "@/i18n";
import type { Partner } from "@/domain/types";
import { Badge } from "@/components/ui";
import { cn } from "@/lib/utils";
import { fmtDate, fmtEur, fmtNum, fmtPct } from "@/lib/format";
import type { Comparison, ComparisonColumn } from "./logic";
import type { Tender } from "./types";

const signed = (pct: number | null) => (pct === null ? "—" : `${pct > 0 ? "+" : ""}${fmtNum(pct, 1)} %`);

export function ComparisonTable({ comparison, partnerById, tender, onAward }: { comparison: Comparison; partnerById: Map<string, Partner>; tender: Tender; onAward?: (c: ComparisonColumn) => void }) {
  const { columns, rows } = comparison;
  const th = "px-3 py-2 text-right align-bottom font-medium";
  const td = "px-3 py-2 text-right align-top";
  const first = "sticky left-0 z-10 bg-surface px-4 py-2 text-left";
  const foot = (label: string, cell: (c: ComparisonColumn) => ReactNode, budget?: ReactNode, strong?: boolean) => (
    <tr className={cn("border-t border-line/70", strong && "border-line font-semibold")}>
      <td className={first}>{label}</td>
      <td className={td} />
      <td className={cn(td, "num text-muted")}>{budget}</td>
      {columns.map((c) => (
        <td key={c.offer.id} className={cn(td, "num")}>
          {cell(c)}
        </td>
      ))}
    </tr>
  );

  return (
    <div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm" style={{ minWidth: `${22 + columns.length * 10}rem` }}>
          <thead>
            <tr className="border-b border-line text-xs text-muted">
              <th className={cn(first, "align-bottom font-medium")}>{t("consultations.compare.item")}</th>
              <th className={th}>{t("consultations.compare.quantity")}</th>
              <th className={th}>{t("consultations.compare.budget")}</th>
              {columns.map((c) => (
                <th key={c.offer.id} className={th}>
                  <div className="flex flex-col items-end gap-1">
                    <span className="text-sm font-semibold text-fg">{partnerById.get(c.invitation.partner_id)?.name ?? "—"}</span>
                    <span className="flex flex-wrap justify-end gap-1">
                      {c.lowestTotal && (
                        <Badge tone="ok">
                          <Trophy className="mr-1 h-3 w-3" />
                          {t("consultations.compare.lowest")}
                        </Badge>
                      )}
                      {c.offer.status === "accepted" && <Badge tone="ok">{t("consultations.compare.awarded")}</Badge>}
                      {c.offer.is_late && <Badge tone="warn">{t("consultations.late")}</Badge>}
                      {!c.complete && <Badge tone="warn">{t("consultations.compare.missing", { n: c.missingCount })}</Badge>}
                    </span>
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.item.id} className="border-b border-line/60">
                <td className={first}>
                  {r.item.code && <span className="num mr-2 text-xs text-muted">{r.item.code}</span>}
                  {r.item.label}
                </td>
                <td className={cn(td, "num whitespace-nowrap text-muted")}>
                  {fmtNum(Number(r.item.quantity), Number.isInteger(Number(r.item.quantity)) ? 0 : 2)} {r.item.unit}
                </td>
                <td className={cn(td, "num text-muted")}>{fmtEur(r.budgetUnit)}</td>
                {columns.map((c) => {
                  const cell = r.cells[c.offer.id];
                  if (!cell || cell.notQuoted)
                    return (
                      <td key={c.offer.id} className={cn(td, "bg-warn/10 text-warn")}>
                        {t("consultations.compare.notQuoted")}
                        {cell?.remark && <div className="mt-0.5 text-left text-xs text-muted">{cell.remark}</div>}
                      </td>
                    );
                  return (
                    <td key={c.offer.id} className={cn(td, cell.lowest && "bg-ok/10")}>
                      <div className={cn("num font-medium", cell.lowest && "text-ok")}>{fmtEur(cell.unitPrice)}</div>
                      <div className="num text-xs text-muted">
                        {fmtEur(cell.amount)}
                        {cell.gapPct !== null && cell.gapPct > 0 && <span className="ml-1.5 text-bad">{signed(cell.gapPct)}</span>}
                      </div>
                      {cell.remark && (
                        <div className="mt-1 flex items-start justify-end gap-1 text-left text-xs text-muted">
                          <MessageSquare className="mt-0.5 h-3 w-3 shrink-0" />
                          <span>{cell.remark}</span>
                        </div>
                      )}
                      {cell.quantityIssue && (
                        <div className="mt-1 flex items-start justify-end gap-1 text-left text-xs text-warn">
                          <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                          <span>{t("consultations.compare.quantityIssue", { text: cell.quantityIssue })}</span>
                        </div>
                      )}
                      {(cell.variantLabel || cell.variantUnitPrice !== null) && (
                        <div className="mt-1 flex items-start justify-end gap-1 text-left text-xs text-info">
                          <Shuffle className="mt-0.5 h-3 w-3 shrink-0" />
                          <span>{t("consultations.compare.variant", { label: cell.variantLabel || "—", price: fmtEur(cell.variantUnitPrice) })}</span>
                        </div>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
          <tfoot>
            {columns.some((c) => Number(c.offer.global_discount) > 0) && foot(t("consultations.compare.discount"), (c) => (Number(c.offer.global_discount) > 0 ? `− ${fmtEur(Number(c.offer.global_discount))}` : "—"))}
            {foot(t("consultations.compare.total"), (c) => <span className={cn(c.lowestTotal && "text-ok")}>{fmtEur(c.total)}</span>, fmtEur(comparison.budgetTotal), true)}
            {foot(t("consultations.compare.vsBudget"), (c) => <span className={cn(c.vsBudgetPct !== null && (c.vsBudgetPct > 0 ? "text-bad" : "text-ok"))}>{signed(c.vsBudgetPct)}</span>)}
            {foot(t("consultations.compare.margin"), (c) => fmtPct(c.marginPct))}
            {foot(t("consultations.compare.leadTime"), (c) => (c.offer.lead_time_days != null ? t("consultations.days", { n: c.offer.lead_time_days }) : "—"))}
            {foot(t("consultations.compare.availableFrom"), (c) => (
              <>
                {fmtDate(c.offer.available_from)}
                {c.offer.availability_note && <div className="text-left text-xs font-normal text-muted">{c.offer.availability_note}</div>}
              </>
            ))}
            {columns.some((c) => c.offer.comment) && foot(t("consultations.compare.comment"), (c) => <span className="block whitespace-pre-line text-left text-xs font-normal text-muted">{c.offer.comment}</span>)}
            {onAward &&
              foot(t("consultations.compare.decision"), (c) => (
                <button type="button" className={cn(c.lowestTotal ? "btn-accent" : "btn-outline", "ml-auto")} onClick={() => onAward(c)}>
                  {t("consultations.compare.award")}
                </button>
              ))}
          </tfoot>
        </table>
      </div>
      <div className="flex flex-wrap gap-x-5 gap-y-1 border-t border-line/70 px-5 py-3 text-xs text-muted">
        <span>{t("consultations.compare.saleTotal", { amount: fmtEur(comparison.saleTotal) })}</span>
        {comparison.maxPurchase !== null && <span>{t("consultations.compare.maxPurchase", { amount: fmtEur(comparison.maxPurchase), pct: fmtNum(Number(tender.target_margin_pct), 1) })}</span>}
        <span className="text-faint">{t("consultations.compare.internal")}</span>
      </div>
    </div>
  );
}
