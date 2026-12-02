/** Comptabilité et Peppol de l'entreprise : exports d'une période pour le comptable, réglages (journaux, comptes, codes TVA), file Peppol. */
import { useEffect, useMemo, useState } from "react";
import { Download, Save } from "lucide-react";
import { Badge, Card, ErrorNote, Field, Spinner, type Tone } from "@/components/ui";
import { fmtDate, fmtDateTime, fmtEur, todayIso } from "@/lib/format";
import { fileUrl } from "@/lib/db";
import { t } from "@/i18n";
import { useCurrentOrg } from "@/app/org";
import { usePartners, useProjects } from "@/app/api";
import { VAT_KEYS, accountingSettings, exportSummary, type AccountingSettings, type VatCodes } from "./accounting";
import { useAccountingExports, useFinanceSettings, useLogExport, useOrgInvoiceLines, useOrgInvoices, useOrgSupplierInvoices, usePeppolTransmissions, useSaveFinanceSettings } from "./api";
import { accountingCsv, periodData, periodEntriesCsv, ublFolder, winbooksFiles } from "./exports";
import { PEPPOL_PROVIDERS, peppolSettings, peppolState, type PeppolProvider, type PeppolSettings, type PeppolState } from "./peppol";
import { belgianEnterpriseNumber } from "./ubl";
import { zipStore, type ZipEntry } from "./zip";
import type { AccountingExport } from "./types";
import { TableWrap, Td, Th, download, useAct } from "./shared";

/** Mois précédent : la période qu'on remet d'habitude au comptable. */
function previousMonth(today: string): { from: string; to: string } {
  const [y, m] = today.split("-").map(Number);
  const first = new Date(y, m - 2, 1);
  const last = new Date(y, m - 1, 0);
  const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  return { from: iso(first), to: iso(last) };
}

const JOURNALS: (keyof AccountingSettings)[] = ["sales_journal", "sales_credit_journal", "purchase_journal", "purchase_credit_journal"];
const ACCOUNTS: (keyof AccountingSettings)[] = ["customers_account", "suppliers_account", "sales_account", "deposits_account", "purchases_subcontractor", "purchases_materials", "purchases_other", "vat_due_account", "vat_deductible_account"];
const PEPPOL_TONE: Record<Exclude<PeppolState, "none">, Tone> = { ready: "info", sent: "accent", delivered: "ok", failed: "bad" };

export function Compta() {
  const org = useCurrentOrg();
  const projects = useProjects(org.id);
  const partners = usePartners(org.id);
  const invoices = useOrgInvoices(org.id);
  const lines = useOrgInvoiceLines(org.id);
  const supplier = useOrgSupplierInvoices(org.id);
  const stored = useFinanceSettings(org.id);
  const transmissions = usePeppolTransmissions(org.id);
  const history = useAccountingExports(org.id);
  const save = useSaveFinanceSettings();
  const log = useLogExport();
  const exporting = useAct();
  const saving = useAct();

  const [period, setPeriod] = useState(() => previousMonth(todayIso()));
  const [draft, setDraft] = useState<AccountingSettings | null>(null);
  const [peppolDraft, setPeppolDraft] = useState<PeppolSettings | null>(null);
  const [saved, setSaved] = useState(false);
  // Le formulaire part de ce qui est enregistré, complété par les valeurs proposées.
  useEffect(() => {
    if (stored.isSuccess && !draft) {
      setDraft(accountingSettings(stored.data?.accounting));
      setPeppolDraft(peppolSettings(stored.data?.peppol));
    }
  }, [stored.isSuccess, stored.data, draft]);

  const settings = useMemo(() => accountingSettings(stored.data?.accounting), [stored.data]);
  const peppol = useMemo(() => peppolSettings(stored.data?.peppol), [stored.data]);
  const valid = period.from !== "" && period.to !== "" && period.from <= period.to;
  const data = useMemo(
    () => (valid ? periodData(invoices.data ?? [], lines.data ?? [], supplier.data ?? [], partners.data ?? [], projects.data ?? [], settings, period.from, period.to) : null),
    [valid, invoices.data, lines.data, supplier.data, partners.data, projects.data, settings, period.from, period.to],
  );
  const summary = useMemo(() => (data ? exportSummary(data.entries, settings) : null), [data, settings]);

  const loading = projects.isLoading || partners.isLoading || invoices.isLoading || lines.isLoading || supplier.isLoading || stored.isLoading;
  const failed = projects.error ?? partners.error ?? invoices.error ?? lines.error ?? supplier.error ?? stored.error;
  if (loading) return <Spinner />;
  if (failed) return <ErrorNote error={failed} />;

  const stamp = `${period.from}_${period.to}`;
  const empty = !data || data.entries.length === 0;
  const blocked = empty || !summary || summary.missing.length > 0;
  /** Télécharge puis note l'export : les pièces sont datées « exportées » et la sortie laisse une trace. */
  const run = (format: AccountingExport["format"], make: () => Promise<void> | void) =>
    exporting.act(async () => {
      if (!data) return;
      await make();
      await log.mutateAsync({ org: org.id, format, from: period.from, to: period.to, invoices: data.sales.map((i) => i.id), supplierInvoices: data.purchases.map((s) => s.id) });
    });

  const winauditor = async () => {
    if (!data) return;
    const folder = ublFolder(data, lines.data ?? [], org, partners.data ?? [], projects.data ?? [], invoices.data ?? [], peppol.participant_id);
    const files: ZipEntry[] = [...folder.files];
    const missing: string[] = [];
    for (const s of data.purchases) {
      const label = `${s.invoice_date ?? ""} ${partners.data?.find((p) => p.id === s.partner_id)?.name ?? ""} ${s.number}`.trim();
      if (!s.file_path) {
        missing.push(label);
        continue;
      }
      try {
        const res = await fetch(await fileUrl(s.file_path, 300));
        if (!res.ok) throw new Error(String(res.status));
        const ext = /\.[A-Za-z0-9]{2,5}$/.exec(s.file_path)?.[0] ?? "";
        files.push({ name: `achats/${label.replace(/[^\p{L}\p{N}._ -]+/gu, "-")}${ext}`, data: new Uint8Array(await res.arrayBuffer()) });
      } catch {
        missing.push(label);
      }
    }
    const readme = [
      t("finances.compta.ublReadme", { from: fmtDate(period.from), to: fmtDate(period.to), sales: folder.files.length, purchases: data.purchases.length - missing.length }),
      settings.winauditor_sales_email || settings.winauditor_purchases_email ? t("finances.compta.ublReadmeEmails", { sales: settings.winauditor_sales_email || "—", purchases: settings.winauditor_purchases_email || "—" }) : "",
      folder.notCompliant.length ? `${t("finances.compta.ublReadmeNotPeppol")}\n${folder.notCompliant.map((n) => `- ${n.number} : ${n.issues.map((i) => t(`finances.ubl.issue.${i.code}`, { detail: i.detail ?? "" })).join(" ")}`).join("\n")}` : "",
      missing.length ? `${t("finances.compta.ublReadmeMissing")}\n${missing.map((m) => `- ${m}`).join("\n")}` : "",
    ].filter(Boolean);
    files.push({ name: "LISEZ-MOI.txt", data: readme.join("\n\n").replace(/\n/g, "\r\n") });
    download(`factures-ubl_${stamp}.zip`, zipStore(files), "application/zip");
  };

  const setCode = (group: "sales_vat" | "purchases_vat", key: keyof VatCodes, value: string) => draft && (setSaved(false), setDraft({ ...draft, [group]: { ...draft[group], [key]: value } }));
  const setField = (key: keyof AccountingSettings, value: string) => draft && (setSaved(false), setDraft({ ...draft, [key]: value }));
  const ready = (transmissions.data ?? []).filter((r) => r.direction === "out" && r.status === "queued");
  const ownNumber = belgianEnterpriseNumber(org.vat);

  return (
    <div className="space-y-6">
      <Card title={t("finances.compta.exportTitle")}>
        <div className="grid gap-4 sm:grid-cols-[repeat(2,minmax(0,12rem))_1fr]">
          <Field label={t("finances.compta.from")}>
            <input type="date" className="input" value={period.from} onChange={(e) => setPeriod({ ...period, from: e.target.value })} />
          </Field>
          <Field label={t("finances.compta.to")}>
            <input type="date" className="input" value={period.to} onChange={(e) => setPeriod({ ...period, to: e.target.value })} />
          </Field>
          {summary && data && (
            <p className="self-end text-sm text-muted">
              {t("finances.compta.counts", { sales: summary.sales, salesExcl: fmtEur(summary.salesExcl), purchases: summary.purchases, purchasesExcl: fmtEur(summary.purchasesExcl) })}
              {data.pendingPurchases > 0 && <span className="block text-warn">{t("finances.compta.pending", { n: data.pendingPurchases })}</span>}
              {data.undatedPurchases > 0 && <span className="block text-warn">{t("finances.compta.undated", { n: data.undatedPurchases })}</span>}
            </p>
          )}
        </div>
        {!valid && <p className="mt-3 text-sm text-bad">{t("finances.compta.badPeriod")}</p>}
        {summary && summary.missing.length > 0 && <p className="mt-3 rounded-xl bg-bad/10 px-3 py-2 text-sm text-bad">{t("finances.compta.missingSettings", { list: summary.missing.map((k) => t(`finances.compta.field.${k}`)).join(", ") })}</p>}
        {summary && summary.issues.length > 0 && (
          <div className="mt-3 rounded-xl bg-warn/15 px-3 py-2 text-sm text-warn">
            <p className="font-medium">{t("finances.compta.issuesTitle", { n: summary.issues.length })}</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-5">
              {summary.issues.slice(0, 12).map((i, k) => (
                <li key={k}>
                  {i.entry.number || "—"} · {i.entry.third?.name ?? "—"} : {t(`finances.compta.issue.${i.code}`)}
                </li>
              ))}
              {summary.issues.length > 12 && <li>{t("finances.compta.issuesMore", { n: summary.issues.length - 12 })}</li>}
            </ul>
          </div>
        )}
        <div className="mt-4 grid gap-3 lg:grid-cols-2">
          {(
            [
              { key: "summary", format: "summary_csv", disabled: empty, make: () => download(`recapitulatif_${stamp}.csv`, accountingCsv(data!, partners.data ?? [], projects.data ?? []), "text/csv;charset=utf-8") },
              { key: "entries", format: "entries_csv", disabled: blocked, make: () => download(`ecritures_${stamp}.csv`, periodEntriesCsv(data!), "text/csv;charset=utf-8") },
              { key: "winauditor", format: "winauditor_ubl", disabled: empty, make: winauditor },
              { key: "winbooks", format: "winbooks", disabled: blocked, make: () => download(`winbooks_${stamp}.zip`, zipStore(winbooksFiles(data!, settings)), "application/zip") },
            ] as { key: string; format: AccountingExport["format"]; disabled: boolean; make: () => Promise<void> | void }[]
          ).map((x) => (
            <div key={x.key} className="rounded-xl border border-line/70 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium">{t(`finances.compta.format.${x.key}`)}</span>
                <Badge tone={x.key === "winbooks" ? "warn" : "ok"}>{x.key === "winbooks" ? t("finances.compta.toValidate") : t("finances.compta.certain")}</Badge>
              </div>
              <p className="mt-1 text-xs text-muted">{t(`finances.compta.formatHint.${x.key}`)}</p>
              <button type="button" className="btn-outline mt-3" disabled={exporting.busy || x.disabled} onClick={() => run(x.format, x.make)}>
                <Download className="h-4 w-4" /> {t("finances.compta.download")}
              </button>
            </div>
          ))}
        </div>
        {exporting.error != null && (
          <div className="mt-3">
            <ErrorNote error={exporting.error} />
          </div>
        )}
        {(history.data ?? []).length > 0 && (
          <div className="mt-5">
            <p className="eyebrow mb-1">{t("finances.compta.history")}</p>
            <ul className="space-y-0.5 text-xs text-muted">
              {(history.data ?? []).map((h) => (
                <li key={h.id}>
                  {fmtDateTime(h.created_at)} · {t(`finances.compta.formatShort.${h.format}`)} · {fmtDate(h.period_from)} → {fmtDate(h.period_to)} · {t("finances.compta.historyCounts", { sales: h.sales_count, purchases: h.purchases_count })}
                </li>
              ))}
            </ul>
          </div>
        )}
      </Card>

      {draft && peppolDraft && (
        <Card
          title={t("finances.compta.settingsTitle")}
          actions={
            <button type="button" className="btn-accent" disabled={saving.busy} onClick={() => saving.act(() => save.mutateAsync({ org_id: org.id, accounting: draft as unknown as Record<string, unknown>, peppol: peppolDraft as unknown as Record<string, unknown> })).then((ok) => setSaved(ok))}>
              <Save className="h-4 w-4" /> {saved ? t("finances.compta.saved") : t("common.save")}
            </button>
          }
        >
          <p className="mb-4 text-sm text-muted">{t("finances.compta.settingsIntro")}</p>
          <p className="eyebrow mb-2">{t("finances.compta.journals")}</p>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {JOURNALS.map((k) => (
              <Field key={k} label={t(`finances.compta.field.${k}`)}>
                <input className="input num" maxLength={6} value={String(draft[k])} onChange={(e) => setField(k, e.target.value.toUpperCase())} />
              </Field>
            ))}
          </div>
          <p className="eyebrow mb-2 mt-5">{t("finances.compta.accounts")}</p>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {ACCOUNTS.map((k) => (
              <Field key={k} label={t(`finances.compta.field.${k}`)}>
                <input className="input num" inputMode="numeric" maxLength={8} value={String(draft[k])} onChange={(e) => setField(k, e.target.value.replace(/\s/g, ""))} />
              </Field>
            ))}
          </div>
          <p className="eyebrow mb-2 mt-5">{t("finances.compta.vatCodes")}</p>
          <TableWrap>
            <thead>
              <tr className="border-b border-line/70">
                <Th>{t("finances.compta.vatCase")}</Th>
                <Th>{t("finances.compta.vatSales")}</Th>
                <Th>{t("finances.compta.vatPurchases")}</Th>
              </tr>
            </thead>
            <tbody>
              {VAT_KEYS.map((k) => (
                <tr key={k} className="border-b border-line/50 last:border-0">
                  <Td>{t(`finances.compta.vat.${k}`)}</Td>
                  <Td>
                    <input className="input num w-32" maxLength={10} aria-label={`${t("finances.compta.vatSales")} ${t(`finances.compta.vat.${k}`)}`} value={draft.sales_vat[k]} onChange={(e) => setCode("sales_vat", k, e.target.value.trim())} />
                  </Td>
                  <Td>
                    <input className="input num w-32" maxLength={10} aria-label={`${t("finances.compta.vatPurchases")} ${t(`finances.compta.vat.${k}`)}`} value={draft.purchases_vat[k]} onChange={(e) => setCode("purchases_vat", k, e.target.value.trim())} />
                  </Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
          <p className="mt-2 text-xs text-faint">{t("finances.compta.vatHint")}</p>
          <div className="mt-5 grid gap-4 sm:grid-cols-3">
            <Field label={t("finances.compta.field.fiscal_year_start")}>
              <select className="input" value={draft.fiscal_year_start} onChange={(e) => (setSaved(false), setDraft({ ...draft, fiscal_year_start: Number(e.target.value) }))}>
                {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                  <option key={m} value={m}>
                    {new Intl.DateTimeFormat("fr-BE", { month: "long" }).format(new Date(2026, m - 1, 1))}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t("finances.compta.field.winauditor_sales_email")} hint={t("finances.compta.winauditorHint")}>
              <input type="email" className="input" value={draft.winauditor_sales_email} onChange={(e) => setField("winauditor_sales_email", e.target.value)} />
            </Field>
            <Field label={t("finances.compta.field.winauditor_purchases_email")}>
              <input type="email" className="input" value={draft.winauditor_purchases_email} onChange={(e) => setField("winauditor_purchases_email", e.target.value)} />
            </Field>
          </div>

          <p className="eyebrow mb-2 mt-6">{t("finances.peppol.title")}</p>
          <p className="mb-3 text-sm text-muted">{t("finances.peppol.intro")}</p>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label={t("finances.peppol.providerField")}>
              <select className="input" value={peppolDraft.provider} onChange={(e) => (setSaved(false), setPeppolDraft({ ...peppolDraft, provider: e.target.value as PeppolProvider }))}>
                {PEPPOL_PROVIDERS.map((p) => (
                  <option key={p} value={p}>
                    {t(`finances.peppol.provider.${p}`)}
                  </option>
                ))}
              </select>
            </Field>
            {peppolDraft.provider === "other" && (
              <Field label={t("finances.peppol.providerName")}>
                <input className="input" value={peppolDraft.provider_name} onChange={(e) => (setSaved(false), setPeppolDraft({ ...peppolDraft, provider_name: e.target.value }))} />
              </Field>
            )}
            <Field label={t("finances.peppol.participant")} hint={ownNumber ? t("finances.peppol.participantHint", { id: `0208:${ownNumber}` }) : t("finances.peppol.participantMissing")}>
              <input className="input num" placeholder={ownNumber ? `0208:${ownNumber}` : "0208:…"} value={peppolDraft.participant_id} onChange={(e) => (setSaved(false), setPeppolDraft({ ...peppolDraft, participant_id: e.target.value.trim() }))} />
            </Field>
          </div>
          <p className="mt-3 rounded-xl bg-info/15 px-3 py-2 text-sm text-info">{t("finances.peppol.notConnected")}</p>
          {saving.error != null && (
            <div className="mt-3">
              <ErrorNote error={saving.error} />
            </div>
          )}
        </Card>
      )}

      <Card title={t("finances.peppol.queueTitle", { n: ready.length })}>
        {(transmissions.data ?? []).filter((r) => r.direction === "out").length === 0 ? (
          <p className="text-sm text-muted">{t("finances.peppol.queueEmpty")}</p>
        ) : (
          <ul className="divide-y divide-line/60 text-sm">
            {(transmissions.data ?? [])
              .filter((r) => r.direction === "out")
              .slice(0, 30)
              .map((r) => {
                const state = peppolState([r], r.invoice_id ?? "");
                return (
                  <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span>
                      <span className="num font-medium">{r.document_number || "—"}</span> · <span className="num">{r.counterpart_id}</span> · {fmtDateTime(r.created_at)}
                      {r.error && <span className="block text-xs text-bad">{r.error}</span>}
                    </span>
                    {state !== "none" && <Badge tone={PEPPOL_TONE[state]}>{t(`finances.peppol.state.${state}`)}</Badge>}
                  </li>
                );
              })}
          </ul>
        )}
      </Card>
    </div>
  );
}
