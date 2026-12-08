import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Pencil, Trash2 } from "lucide-react";
import { t } from "@/i18n";
import { useOrg } from "@/app/org";
import { useItems, useLots, usePartners, usePriceRegions, usePriceWorkTypes, useProjectAudit, useProjectTotals, useTrades } from "@/app/api";
import { fmtDate, fmtDateTime, fmtEur, fmtNum, fmtPct } from "@/lib/format";
import { itemTitle, type Project } from "@/domain/types";
import { Badge, Card, ErrorNote, Modal, Spinner, Stat } from "@/components/ui";
import { ProjectForm } from "@/app/pages/ProjectForm";
import { ProjectDeleteModal } from "@/app/pages/ProjectDeleteModal";

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-1.5 text-sm">
      <dt className="text-muted">{label}</dt>
      <dd className="text-right font-medium">{children}</dd>
    </div>
  );
}

/** Libellé du journal : la traduction si elle existe, sinon le terme technique sans tirets bas. */
const label = (key: string, raw: string | null) => {
  const text = t(key);
  return text === key ? (raw ?? "").replace(/_/g, " ") : text;
};

export function ProjectOverview({ project }: { project: Project }) {
  const { canEdit, canSeeCosts, isAdmin } = useOrg();
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const totals = useProjectTotals(project.org_id);
  const lots = useLots(project.id);
  const items = useItems(project.id);
  const partners = usePartners(project.org_id);
  const trades = useTrades(project.org_id);
  const regions = usePriceRegions(project.org_id);
  const workTypes = usePriceWorkTypes(project.org_id);
  const audit = useProjectAudit(project.id);

  const tot = (totals.data ?? []).find((x) => x.project_id === project.id);
  const sale = Number(tot?.sale_total ?? 0);
  const cost = Number(tot?.cost_total ?? 0);
  const margin = sale > 0 ? ((sale - cost) / sale) * 100 : null;
  const client = (partners.data ?? []).find((p) => p.id === project.client_partner_id);
  const region = (regions.data ?? []).find((r) => r.id === project.region_id);
  const workType = (workTypes.data ?? []).find((w) => w.id === project.work_type_id);
  const tradeLabel = useMemo(() => new Map((trades.data ?? []).map((x) => [x.id, x.label])), [trades.data]);
  const itemsByLot = useMemo(() => {
    const map = new Map<string, NonNullable<typeof items.data>>();
    for (const item of items.data ?? []) map.set(item.lot_id, [...(map.get(item.lot_id) ?? []), item]);
    return map;
  }, [items.data]);

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label={t("projects.saleTotal")} value={fmtEur(sale, 0)} hint={`${t("projects.lots", { n: tot?.lot_count ?? 0 })} · ${t("projects.items", { n: tot?.item_count ?? 0 })}`} />
        {canSeeCosts && <Stat label={t("projects.costTotal")} value={fmtEur(cost, 0)} hint={t("common.exclVat")} />}
        {canSeeCosts && <Stat label={t("projects.plannedMargin")} value={fmtPct(margin)} tone={margin === null ? undefined : margin < 10 ? "bad" : margin < 18 ? "warn" : "ok"} />}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card
          title={t("projects.overview.summary")}
          className="lg:col-span-1"
          actions={
            canEdit && (
              <span className="flex items-center gap-1">
                <button type="button" className="btn-ghost h-8 px-2 text-xs" onClick={() => setEditing(true)}>
                  <Pencil className="h-3.5 w-3.5" />
                  {t("common.edit")}
                </button>
                {isAdmin && (
                  <button type="button" className="btn-ghost h-8 px-2 text-xs text-muted hover:bg-bad/10 hover:text-bad" title={t("projects.delete.action")} aria-label={t("projects.delete.action")} onClick={() => setDeleting(true)}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </span>
            )
          }
        >
          <dl className="divide-y divide-line/60">
            <Row label={t("projects.client")}>{client?.name ?? t("projects.noClient")}</Row>
            <Row label={t("projects.detailLevel")}>{t(`projects.detailLevels.${project.detail_level}`)}</Row>
            <Row label={t("projects.startDate")}>{fmtDate(project.start_date)}</Row>
            <Row label={t("projects.plannedEnd")}>{fmtDate(project.planned_end_date)}</Row>
            <Row label={t("projects.contractualEnd")}>{fmtDate(project.contractual_end_date)}</Row>
            <Row label={t("projects.priceClass")}>
              {[region?.name, workType?.name].filter(Boolean).join(" · ") || "—"}
              {(region || workType) && <span className="ml-1 text-muted">(× {fmtNum(Number(region?.coefficient ?? 1) * Number(workType?.coefficient ?? 1), 3)})</span>}
            </Row>
            <Row label={t("projects.vat")}>
              {fmtNum(Number(project.default_vat_rate))} %{project.reverse_charge ? ` · ${t("projects.reverseCharge")}` : ""}
            </Row>
          </dl>
          {project.description && <p className="mt-3 whitespace-pre-line text-sm text-muted">{project.description}</p>}
          {project.loge_property_id && (
            <div className="mt-4 rounded-xl bg-info/10 px-3 py-2 text-sm">
              {t("projects.logeLinked", { label: project.loge_property_label || project.loge_property_id })}
              {project.source === "loge_request" && <div className="text-xs text-muted">{t("projects.fromLoge")}</div>}
            </div>
          )}
        </Card>

        <Card title={t("projects.overview.structure")} className="lg:col-span-2" padded={false}>
          <ErrorNote error={lots.error ?? items.error} />
          {lots.isLoading || items.isLoading ? (
            <Spinner />
          ) : (lots.data ?? []).length === 0 ? (
            <p className="p-5 text-sm text-muted">{t("projects.overview.noLots")}</p>
          ) : (
            <div className="divide-y divide-line/70">
              {(lots.data ?? []).map((lot) => {
                const rows = itemsByLot.get(lot.id) ?? [];
                const lotTotal = rows.filter((r) => r.kind === "item").reduce((s, r) => s + Number(r.quantity) * Number(r.unit_price), 0);
                return (
                  <details key={lot.id} className="group">
                    <summary className="flex cursor-pointer items-center justify-between gap-3 px-5 py-3 hover:bg-surface-2">
                      <div className="min-w-0">
                        <span className="num mr-2 text-xs text-muted">{lot.code}</span>
                        <span className="text-sm font-medium">{lot.name}</span>
                        {lot.trade_id && <Badge className="ml-2">{tradeLabel.get(lot.trade_id) ?? ""}</Badge>}
                      </div>
                      <span className="num shrink-0 text-sm font-medium">{fmtEur(lotTotal)}</span>
                    </summary>
                    <div className="overflow-x-auto px-5 pb-3">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="text-left text-xs text-muted">
                            <th className="py-1.5 pr-3 font-medium">{t("projects.code")}</th>
                            <th className="py-1.5 pr-3 font-medium">{t("common.name")}</th>
                            <th className="py-1.5 pr-3 text-right font-medium">{t("projects.overview.quantity")}</th>
                            <th className="py-1.5 pr-3 text-right font-medium">{t("projects.overview.unitPrice")}</th>
                            <th className="py-1.5 text-right font-medium">{t("projects.overview.amount")}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {rows.map((r) => (
                            <tr key={r.id} className="border-t border-line/50">
                              <td className="num py-1.5 pr-3 text-xs text-muted">{r.code}</td>
                              <td className={r.parent_id ? "py-1.5 pl-4 pr-3" : "py-1.5 pr-3"}>{itemTitle(r)}</td>
                              <td className="num py-1.5 pr-3 text-right">
                                {fmtNum(Number(r.quantity), 2)} {r.unit}
                              </td>
                              <td className="num py-1.5 pr-3 text-right">{fmtEur(Number(r.unit_price))}</td>
                              <td className="num py-1.5 text-right">{fmtEur(Number(r.quantity) * Number(r.unit_price))}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </details>
                );
              })}
            </div>
          )}
        </Card>
      </div>

      <Card title={t("projects.overview.activity")}>
        {(audit.data ?? []).length === 0 ? (
          <p className="text-sm text-muted">{t("projects.overview.noActivity")}</p>
        ) : (
          <ul className="space-y-1.5 text-sm">
            {(audit.data ?? []).map((a) => (
              <li key={a.id} className="flex justify-between gap-3">
                <span>
                  {label(`projects.actions.${a.action}`, a.action)} · <span className="text-muted">{label(`projects.targets.${a.target_type}`, a.target_type)}</span>
                </span>
                <span className="shrink-0 text-xs text-muted">{fmtDateTime(a.created_at)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Modal open={editing} onClose={() => setEditing(false)} title={t("projects.overview.editProject")} wide>
        <ProjectForm project={project} onSaved={() => setEditing(false)} onCancel={() => setEditing(false)} />
      </Modal>
      {deleting && <ProjectDeleteModal project={project} onClose={() => setDeleting(false)} onDeleted={() => navigate("/app/chantiers", { replace: true })} />}
    </div>
  );
}
