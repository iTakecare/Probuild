/** Finances de l'entreprise : marges par chantier, trésorerie prévisionnelle à 90 jours, échéancier ; onglet Comptabilité et Peppol. */
import { useMemo } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Badge, Card, EmptyState, ErrorNote, PageHeader, Spinner, Stat, TabBar, tabClass } from "@/components/ui";
import { fmtDate, fmtEur, fmtPct, todayIso } from "@/lib/format";
import { t } from "@/i18n";
import { useCurrentOrg, useOrg } from "@/app/org";
import { usePartners, useProjects } from "@/app/api";
import { cashForecast, daysLate, financialAlerts, margins, num, round2 } from "./calc";
import { useOrgFinancials, useOrgInvoices, useOrgSupplierInvoices } from "./api";
import { Compta } from "./Compta";
import { alertText } from "./Overview";
import { Money, TableWrap, Td, Th } from "./shared";

export function CompanyFinances() {
  const org = useCurrentOrg();
  const { canSeeInvoicing, canSeeCosts } = useOrg();
  const projects = useProjects(org.id);
  const fin = useOrgFinancials(org.id);
  const invoices = useOrgInvoices(org.id, canSeeInvoicing);
  const supplier = useOrgSupplierInvoices(org.id);
  const partners = usePartners(org.id);
  const today = todayIso();
  const [params, setParams] = useSearchParams();
  // La comptabilité (exports, réglages, Peppol) est réservée à qui voit la facturation ; lien direct par ?vue=compta.
  const accounting = canSeeInvoicing && params.get("vue") === "compta";

  const receivables = useMemo(() => (invoices.data ?? []).filter((i) => i.status === "sent" || i.status === "partially_paid").map((i) => ({ ...i, rest: round2(num(i.total_incl) - num(i.paid_amount)) })), [invoices.data]);
  const payables = useMemo(() => (supplier.data ?? []).filter((s) => ["received", "to_attribute", "checked", "approved"].includes(s.status)).map((s) => ({ ...s, rest: round2(num(s.total_incl) - num(s.paid_amount)) })), [supplier.data]);
  // Même règle que l'indicateur remonté à Overlane : restes dus des factures émises, factures préparées, moins factures reçues non payées.
  const prepared = useMemo(() => (invoices.data ?? []).filter((i) => (i.status === "draft" || i.status === "controlled") && i.kind !== "credit_note").map((i) => ({ due_date: null, amount: num(i.total_incl) })), [invoices.data]);
  const forecast = useMemo(() => cashForecast([...receivables.map((r) => ({ due_date: r.due_date, amount: r.rest })), ...prepared], payables.map((p) => ({ due_date: p.due_date, amount: p.rest })), today), [receivables, prepared, payables, today]);

  if (!canSeeCosts) return <EmptyState title={t("common.notAvailable")} />;
  if (projects.isLoading || fin.isLoading || supplier.isLoading || invoices.isLoading) return <Spinner />;
  const failed = projects.error ?? fin.error ?? supplier.error ?? invoices.error;
  if (failed) return <ErrorNote error={failed} />;

  const rows = (projects.data ?? [])
    .filter((p) => p.status !== "cancelled" && p.status !== "lead")
    .map((p) => ({ p, f: fin.data?.find((x) => x.project_id === p.id) }))
    .filter((r) => r.f)
    .map((r) => ({ p: r.p, f: r.f!, m: margins(r.f!), alerts: financialAlerts(r.f!) }));
  const sum = (fn: (r: (typeof rows)[number]) => number) => round2(rows.reduce((s, r) => s + fn(r), 0));
  const sale = sum((r) => r.m.sale);
  const partnerName = (id: string | null) => partners.data?.find((p) => p.id === id)?.name ?? "—";
  const projectName = (id: string | null) => {
    const p = projects.data?.find((x) => x.id === id);
    return p ? `${p.code} ${p.name}`.trim() : "—";
  };
  const schedule = [
    ...receivables.map((r) => ({ key: `i${r.id}`, in: true, due: r.due_date, who: partnerName(r.client_partner_id), ref: r.number, project: r.project_id as string | null, amount: r.rest })),
    ...payables.map((s) => ({ key: `s${s.id}`, in: false, due: s.due_date, who: partnerName(s.partner_id), ref: s.number, project: s.project_id, amount: s.rest })),
  ].sort((a, b) => (a.due ?? "9999").localeCompare(b.due ?? "9999"));

  return (
    <div>
      <PageHeader title={t("finances.title")} subtitle={t("finances.company.subtitle")} />
      {canSeeInvoicing && (
        <TabBar>
          <button type="button" className={tabClass(!accounting)} onClick={() => setParams({}, { replace: true })}>
            {t("finances.company.tabOverview")}
          </button>
          <button type="button" className={tabClass(accounting)} onClick={() => setParams({ vue: "compta" }, { replace: true })}>
            {t("finances.company.tabAccounting")}
          </button>
        </TabBar>
      )}
      {accounting ? (
        <Compta />
      ) : (
        <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={t("finances.overview.sale")} value={fmtEur(sale, 0)} hint={t("finances.company.projects", { n: rows.length })} />
        <Stat label={t("finances.overview.plannedMargin")} value={fmtEur(sum((r) => r.m.plannedMargin), 0)} hint={fmtPct(sale ? (sum((r) => r.m.plannedMargin) / sale) * 100 : null)} />
        <Stat label={t("finances.company.toCollect")} value={canSeeInvoicing ? fmtEur(round2(receivables.reduce((s, r) => s + r.rest, 0)), 0) : "—"} hint={t("finances.company.toPay", { n: fmtEur(round2(payables.reduce((s, r) => s + r.rest, 0)), 0) })} />
        <Stat label={t("finances.company.cash90")} value={fmtEur(forecast.net, 0)} tone={forecast.net < 0 ? "bad" : "ok"} hint={t("finances.company.cash90Hint")} />
      </div>

      <div className="mt-6 space-y-6">
        <Card title={t("finances.company.forecast")}>
          <TableWrap>
            <thead>
              <tr className="border-b border-line/70">
                <Th>{t("finances.company.period")}</Th>
                <Th right>{t("finances.company.inflow")}</Th>
                <Th right>{t("finances.company.outflow")}</Th>
                <Th right>{t("finances.company.net")}</Th>
                <Th right>{t("finances.company.cumulative")}</Th>
              </tr>
            </thead>
            <tbody>
              {forecast.buckets.map((b) => (
                <tr key={b.to} className="border-b border-line/50 last:border-0">
                  <Td>{t("finances.company.days", { from: b.from, to: b.to })}</Td>
                  <Td right>
                    <Money v={b.inflow} />
                  </Td>
                  <Td right>
                    <Money v={b.outflow} />
                  </Td>
                  <Td right>
                    <Money v={b.net} className={b.net < 0 ? "text-bad" : undefined} />
                  </Td>
                  <Td right>
                    <Money v={b.cumulative} className={b.cumulative < 0 ? "text-bad" : "font-medium"} />
                  </Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
          <p className="mt-3 text-xs text-faint">{t("finances.company.forecastRule")}</p>
        </Card>

        <Card title={t("finances.company.byProject")}>
          {rows.length === 0 ? (
            <p className="text-sm text-muted">{t("finances.company.noProject")}</p>
          ) : (
            <TableWrap>
              <thead>
                <tr className="border-b border-line/70">
                  <Th>{t("finances.print.project")}</Th>
                  <Th right>{t("finances.col.sold")}</Th>
                  <Th right>{t("finances.col.plannedCost")}</Th>
                  <Th right>{t("finances.col.actualCost")}</Th>
                  <Th right>{t("finances.col.plannedMargin")}</Th>
                  <Th right>{t("finances.col.actualMargin")}</Th>
                  {canSeeInvoicing && <Th right>{t("finances.overview.invoiced")}</Th>}
                  {canSeeInvoicing && <Th right>{t("finances.company.toCollect")}</Th>}
                </tr>
              </thead>
              <tbody>
                {rows.map(({ p, m, alerts }) => (
                  <tr key={p.id} className="border-b border-line/50 last:border-0">
                    <Td>
                      <Link to={`/app/chantiers/${p.id}/finances`} className="font-medium hover:text-accent">
                        {p.code} {p.name}
                      </Link>
                      <div>
                        {alerts.map((a) => (
                          <Badge key={a.kind} tone={a.severity === "bad" ? "bad" : "warn"} className="mr-1 mt-1">
                            {alertText(a)}
                          </Badge>
                        ))}
                      </div>
                    </Td>
                    <Td right>
                      <Money v={m.sale} />
                    </Td>
                    <Td right>
                      <Money v={m.plannedCost} />
                    </Td>
                    <Td right>
                      <Money v={m.actualCost} />
                    </Td>
                    <Td right>
                      <Money v={m.plannedMargin} />
                      <div className="text-xs text-muted">{fmtPct(m.plannedMarginPct)}</div>
                    </Td>
                    <Td right>
                      {m.actualCost > 0 ? (
                        <>
                          <Money v={m.actualMargin} className={m.actualMargin < 0 ? "text-bad" : undefined} />
                          <div className="text-xs text-muted">{fmtPct(m.actualMarginPct)}</div>
                        </>
                      ) : (
                        <span className="text-faint">—</span>
                      )}
                    </Td>
                    {canSeeInvoicing && (
                      <Td right>
                        <Money v={m.invoiced} />
                      </Td>
                    )}
                    {canSeeInvoicing && (
                      <Td right>
                        <Money v={m.outstanding} />
                      </Td>
                    )}
                  </tr>
                ))}
              </tbody>
            </TableWrap>
          )}
        </Card>

        <Card title={t("finances.company.schedule")}>
          {schedule.length === 0 ? (
            <p className="text-sm text-muted">{t("finances.company.noSchedule")}</p>
          ) : (
            <ul className="divide-y divide-line/60 text-sm">
              {schedule.map((s) => {
                const late = daysLate(s.due, today);
                return (
                  <li key={s.key} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <span className="min-w-0">
                      <Badge tone={s.in ? "ok" : "neutral"} className="mr-2">
                        {s.in ? t("finances.company.in") : t("finances.company.out")}
                      </Badge>
                      <span className="num">{fmtDate(s.due)}</span> · {s.who} · {s.ref || "—"}
                      {s.project && (
                        <Link to={`/app/chantiers/${s.project}/finances?vue=${s.in ? "factures" : "recues"}`} className="ml-1 text-muted hover:text-accent">
                          · {projectName(s.project)}
                        </Link>
                      )}
                      {late > 0 && (
                        <Badge tone="bad" className="ml-2">
                          {t("finances.inv.late", { n: late })}
                        </Badge>
                      )}
                    </span>
                    <Money v={s.in ? s.amount : -s.amount} className={s.in ? "text-ok" : undefined} />
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>
        </>
      )}
    </div>
  );
}
