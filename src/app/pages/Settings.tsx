/** Paramètres de l'entreprise : identité, utilisateurs et rôles internes, classes de prix, règles du pays, intégrations. */
import { useState, type FormEvent } from "react";
import { t } from "@/i18n";
import { useAuth } from "@/app/auth";
import { useCurrentOrg, useOrg } from "@/app/org";
import { useCountrySetting, useOrgUsers, usePriceRegions, usePriceWorkTypes, useSaveMembership, useSaveOrganization, useSavePriceClass } from "@/app/api";
import { fmtDate, fmtNum } from "@/lib/format";
import type { OrgRole, Organization, PriceRegion } from "@/domain/types";
import { Badge, Card, ErrorNote, Field, PageHeader, Spinner } from "@/components/ui";
// Invitation d'un collaborateur par lien personnel (module portail).
import { OrgInvitationsCard } from "@/modules/portail/invitations";
import { EmailJournalCard } from "@/components/email";
import { ThemeSwitch } from "@/components/ThemeSwitch";
import { IbanInput, PhoneInput } from "@/components/PhoneInput";
import { formatIban, formatPhone } from "@/lib/contactFormat";
import { DraftForm } from "@/components/FormDraft";

const EDITABLE_ROLES: OrgRole[] = ["admin", "works_manager", "site_manager", "accountant", "worker"];
const COMPANY_FIELDS = ["name", "legal_form", "vat", "address", "postal_code", "city", "phone", "email", "iban", "bic", "website"] as const;
type CompanyField = (typeof COMPANY_FIELDS)[number];

function CompanyCard({ org, isAdmin }: { org: Organization; isAdmin: boolean }) {
  const save = useSaveOrganization();
  const [d, setD] = useState<Record<CompanyField, string>>(() => Object.fromEntries(COMPANY_FIELDS.map((f) => [f, org[f] ?? ""])) as Record<CompanyField, string>);
  const [saved, setSaved] = useState(false);
  const label: Record<CompanyField, string> = {
    name: t("common.name"), legal_form: t("settings.legalForm"), vat: t("settings.vat"), address: t("common.address"), postal_code: t("common.postalCode"),
    city: t("common.city"), phone: t("common.phone"), email: t("common.email"), iban: t("settings.iban"), bic: t("settings.bic"), website: t("settings.website"),
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setSaved(false);
    save.mutate({ id: org.id, ...d, phone: formatPhone(d.phone, org.country), iban: formatIban(d.iban) }, { onSuccess: () => setSaved(true) });
  };
  return (
    <Card title={t("settings.company")}>
      <p className="mb-4 text-sm text-muted">{t("settings.companyHelp")}</p>
      <DraftForm draftLabel="settings" onSubmit={submit}>
        <fieldset disabled={!isAdmin} className="grid gap-4 sm:grid-cols-2">
          {COMPANY_FIELDS.map((f) => (
            <Field key={f} label={label[f]} className={f === "name" || f === "address" ? "sm:col-span-2" : undefined}>
              {f === "phone" ? (
                <PhoneInput value={d.phone} onChange={(phone) => setD({ ...d, phone })} defaultCountry={org.country} disabled={!isAdmin} />
              ) : f === "iban" ? (
                <IbanInput value={d.iban} onChange={(iban) => setD({ ...d, iban })} disabled={!isAdmin} />
              ) : (
                <input className="input" required={f === "name"} value={d[f]} onChange={(e) => setD({ ...d, [f]: e.target.value })} />
              )}
            </Field>
          ))}
        </fieldset>
        <div className="mt-4 flex items-center justify-end gap-3">
          <ErrorNote error={save.error} />
          {saved && <span className="text-sm text-ok">{t("common.saved")}</span>}
          {isAdmin ? (
            <button type="submit" className="btn-accent" disabled={save.isPending}>
              {save.isPending ? t("common.saving") : t("common.save")}
            </button>
          ) : (
            <span className="text-xs text-muted">{t("settings.onlyAdmin")}</span>
          )}
        </div>
      </DraftForm>
    </Card>
  );
}

function UsersCard({ orgId, isAdmin }: { orgId: string; isAdmin: boolean }) {
  const { userId } = useAuth();
  const users = useOrgUsers(orgId);
  const save = useSaveMembership(orgId);
  return (
    <Card title={t("settings.users")} padded={false}>
      <p className="px-5 pt-4 text-sm text-muted">{t("settings.usersHelp")}</p>
      <ErrorNote error={users.error ?? save.error} />
      {users.isLoading ? (
        <Spinner />
      ) : (
        <ul className="mt-3 divide-y divide-line/70">
          {(users.data ?? []).map((u) => (
            <li key={u.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
              <div className="min-w-0">
                <div className="text-sm font-medium">
                  {u.profile?.full_name || u.profile?.email || u.user_id}
                  {u.user_id === userId && <span className="ml-1 text-xs text-muted">({t("settings.you")})</span>}
                  {!u.active && <Badge className="ml-2">{t("common.no")}</Badge>}
                </div>
                <div className="truncate text-xs text-muted">{[u.profile?.email, u.job_title].filter(Boolean).join(" · ")}</div>
                <div className="mt-0.5 text-xs text-faint">{t(`roles.orgHelp.${u.role}`)}</div>
              </div>
              {isAdmin && u.user_id !== userId ? (
                <select className="input w-auto" value={u.role} onChange={(e) => save.mutate({ id: u.id, role: e.target.value as OrgRole })} aria-label={t("settings.role")}>
                  {EDITABLE_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {t(`roles.org.${r}`)}
                    </option>
                  ))}
                </select>
              ) : (
                <Badge tone="accent">{t(`roles.org.${u.role}`)}</Badge>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function PriceClassList({ title, rows, table, orgId, canEditCosts }: { title: string; rows: PriceRegion[]; table: "price_regions" | "price_work_types"; orgId: string; canEditCosts: boolean }) {
  const save = useSavePriceClass(table, orgId);
  return (
    <div>
      <div className="eyebrow mb-2">{title}</div>
      <ul className="space-y-1.5">
        {rows.map((r) => (
          <li key={r.id} className="flex items-center justify-between gap-3 text-sm">
            <span>{r.name}</span>
            {canEditCosts ? (
              <input
                className="input num h-8 w-24 text-right"
                inputMode="decimal"
                defaultValue={Number(r.coefficient)}
                aria-label={`${t("settings.coefficient")} ${r.name}`}
                onBlur={(e) => {
                  const v = Number(e.target.value.replace(",", "."));
                  if (Number.isFinite(v) && v > 0 && v !== Number(r.coefficient)) save.mutate({ id: r.id, coefficient: v });
                }}
              />
            ) : (
              <span className="num font-medium">× {fmtNum(Number(r.coefficient), 2)}</span>
            )}
          </li>
        ))}
      </ul>
      <ErrorNote error={save.error} />
    </div>
  );
}

export function Settings() {
  const org = useCurrentOrg();
  const { isAdmin, canEditCosts } = useOrg();
  const regions = usePriceRegions(org.id);
  const workTypes = usePriceWorkTypes(org.id);
  const vatRates = useCountrySetting<{ rate: number; label: string }[]>(org.country || "BE", "vat_rates");
  const einvoicing = useCountrySetting<{ network?: string; format?: string; mandatory_b2b_from?: string }>(org.country || "BE", "einvoicing");

  return (
    <>
      <PageHeader title={t("settings.title")} subtitle={org.name} />
      <div className="space-y-6">
        <CompanyCard key={org.id} org={org} isAdmin={isAdmin} />
        <UsersCard orgId={org.id} isAdmin={isAdmin} />
        {isAdmin && <OrgInvitationsCard orgId={org.id} orgName={org.name} />}
        {isAdmin && <EmailJournalCard orgId={org.id} />}

        <Card title={t("theme.title")}>
          <p className="mb-4 text-sm text-muted">{t("theme.help")}</p>
          <ThemeSwitch />
        </Card>

        <Card title={t("settings.priceClasses")}>
          <p className="mb-4 text-sm text-muted">{t("settings.priceClassesHelp")}</p>
          <div className="grid gap-6 sm:grid-cols-2">
            <PriceClassList title={t("settings.regions")} rows={regions.data ?? []} table="price_regions" orgId={org.id} canEditCosts={canEditCosts} />
            <PriceClassList title={t("settings.workTypes")} rows={workTypes.data ?? []} table="price_work_types" orgId={org.id} canEditCosts={canEditCosts} />
          </div>
        </Card>

        <Card title={`${t("settings.country")} — ${org.country || "BE"}`}>
          <p className="mb-4 text-sm text-muted">{t("settings.countryHelp")}</p>
          <div className="grid gap-6 sm:grid-cols-2">
            <div>
              <div className="eyebrow mb-2">{t("settings.vatRates")}</div>
              <ul className="space-y-1.5 text-sm">
                {(vatRates.data ?? []).map((v) => (
                  <li key={v.rate} className="flex gap-3">
                    <span className="num w-12 shrink-0 font-medium">{fmtNum(v.rate)} %</span>
                    <span className="text-muted">{v.label}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <div className="eyebrow mb-2">{t("settings.einvoicing")}</div>
              {einvoicing.data ? (
                <p className="text-sm">
                  {[einvoicing.data.network, einvoicing.data.format].filter(Boolean).join(" · ")}
                  {einvoicing.data.mandatory_b2b_from && <span className="block text-muted">{t("settings.mandatoryFrom", { date: fmtDate(einvoicing.data.mandatory_b2b_from) })}</span>}
                </p>
              ) : (
                <p className="text-sm text-muted">—</p>
              )}
            </div>
          </div>
        </Card>

        {isAdmin && (
          <Card title={t("settings.integrations")}>
            <p className="mb-4 text-sm text-muted">{t("settings.integrationsHelp")}</p>
            <dl className="space-y-3 text-sm">
              <div>
                <dt className="text-xs text-muted">{t("settings.orgId")}</dt>
                <dd className="num select-all break-all font-medium">{org.id}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">{t("settings.apiUrl")}</dt>
                <dd className="select-all break-all font-medium">{import.meta.env.VITE_SUPABASE_URL as string}</dd>
              </div>
            </dl>
          </Card>
        )}
      </div>
    </>
  );
}
