/** Formulaire d'un chantier, commun à la création et à la modification. */
import { useState, type FormEvent } from "react";
import { t } from "@/i18n";
import { Plus } from "lucide-react";
import { useCurrentOrg, useOrg } from "@/app/org";
import { useAuth } from "@/app/auth";
import { useCountrySetting, useLogeProperties, useOrgUsers, usePartners, usePriceRegions, usePriceWorkTypes, useSaveProject } from "@/app/api";
import { PROJECT_STATUSES, type Partner, type Project } from "@/domain/types";
import { fmtNum } from "@/lib/format";
import { ErrorNote, Field } from "@/components/ui";
import { DraftForm } from "@/components/FormDraft";
import { NewClientModal } from "./NewClientModal";

type Draft = Pick<
  Project,
  | "name" | "code" | "description" | "status" | "detail_level" | "client_partner_id" | "address" | "postal_code" | "city"
  | "region_id" | "work_type_id" | "surcharge_access_pct" | "surcharge_urgency_pct" | "minimum_fee" | "manager_user_id"
  | "start_date" | "planned_end_date" | "contractual_end_date" | "default_vat_rate" | "reverse_charge"
  | "loge_org_slug" | "loge_property_id" | "loge_property_label"
>;

const blank = (userId: string | null): Draft => ({
  name: "", code: "", description: "", status: "lead", detail_level: "full", client_partner_id: null, address: "", postal_code: "", city: "",
  region_id: null, work_type_id: null, surcharge_access_pct: 0, surcharge_urgency_pct: 0, minimum_fee: 0, manager_user_id: userId,
  start_date: null, planned_end_date: null, contractual_end_date: null, default_vat_rate: 21, reverse_charge: false,
  loge_org_slug: null, loge_property_id: null, loge_property_label: null,
});

const fromProject = (p: Project): Draft => ({
  name: p.name, code: p.code, description: p.description, status: p.status, detail_level: p.detail_level, client_partner_id: p.client_partner_id,
  address: p.address, postal_code: p.postal_code, city: p.city, region_id: p.region_id, work_type_id: p.work_type_id,
  surcharge_access_pct: Number(p.surcharge_access_pct), surcharge_urgency_pct: Number(p.surcharge_urgency_pct), minimum_fee: Number(p.minimum_fee),
  manager_user_id: p.manager_user_id, start_date: p.start_date, planned_end_date: p.planned_end_date, contractual_end_date: p.contractual_end_date,
  default_vat_rate: Number(p.default_vat_rate), reverse_charge: p.reverse_charge,
  loge_org_slug: p.loge_org_slug, loge_property_id: p.loge_property_id, loge_property_label: p.loge_property_label,
});

export function ProjectForm({ project, onSaved, onCancel }: { project?: Project; onSaved: (p: Project) => void; onCancel: () => void }) {
  const org = useCurrentOrg();
  const { userId } = useAuth();
  const [d, setD] = useState<Draft>(() => (project ? fromProject(project) : blank(userId)));
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setD((prev) => ({ ...prev, [key]: value }));
  // Tous les contrats ne fixent pas une date de fin : la date ne se saisit que si la case est cochée.
  const [hasContractualEnd, setHasContractualEnd] = useState(() => !!project?.contractual_end_date);
  const partners = usePartners(org.id);
  const { canEdit } = useOrg();
  // Client encodé depuis cette fiche : créé dans le Carnet, choisi ici. Il figure dans la liste sans attendre son rechargement.
  const [addingClient, setAddingClient] = useState(false);
  const [added, setAdded] = useState<Partner[]>([]);
  const clients = [...(partners.data ?? []), ...added.filter((a) => !(partners.data ?? []).some((p) => p.id === a.id))]
    .filter((p) => p.kind === "client" && (p.status !== "archived" || p.id === d.client_partner_id))
    .sort((a, b) => a.name.localeCompare(b.name));
  const regions = usePriceRegions(org.id);
  const workTypes = usePriceWorkTypes(org.id);
  const users = useOrgUsers(org.id);
  const vatRates = useCountrySetting<{ rate: number; label: string }[]>(org.country || "BE", "vat_rates");
  const save = useSaveProject();
  const logeProperties = useLogeProperties(org.id);
  const logeList = logeProperties.data ?? [];
  const logeKey = d.loge_property_id ? `${d.loge_org_slug ?? ""}|${d.loge_property_id}` : "";
  const logeKnown = logeList.some((p) => `${p.loge_org_slug}|${p.loge_property_id}` === logeKey);
  /** Choix d'un bien dans la liste : la référence est reprise, et l'adresse du chantier si elle est encore vide. */
  const pickLoge = (key: string) => {
    const p = logeList.find((x) => `${x.loge_org_slug}|${x.loge_property_id}` === key);
    setD((prev) => (p
      ? { ...prev, loge_org_slug: p.loge_org_slug, loge_property_id: p.loge_property_id, loge_property_label: p.label,
          address: prev.address || p.address, postal_code: prev.postal_code || p.postal_code, city: prev.city || p.city }
      : { ...prev, loge_org_slug: null, loge_property_id: null, loge_property_label: null }));
  };

  const coefficient = Number(regions.data?.find((r) => r.id === d.region_id)?.coefficient ?? 1) * Number(workTypes.data?.find((w) => w.id === d.work_type_id)?.coefficient ?? 1);
  const text = (v: string | null) => (v && v.trim() ? v.trim() : null);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate(
      {
        ...d,
        contractual_end_date: hasContractualEnd ? d.contractual_end_date : null,
        name: d.name.trim(),
        code: d.code.trim(),
        loge_org_slug: text(d.loge_org_slug),
        loge_property_id: text(d.loge_property_id),
        loge_property_label: text(d.loge_property_label),
        org_id: org.id,
        ...(project ? { id: project.id } : {}),
      },
      { onSuccess: onSaved },
    );
  };

  const num = (v: string) => (v === "" ? 0 : Number(v.replace(",", ".")));
  const section = "grid gap-4 sm:grid-cols-2";
  const legend = "eyebrow mb-3 mt-6 first:mt-0";

  return (
    <>
    <DraftForm draftLabel="project" draftLoose onSubmit={submit}>
      <div className={legend}>{t("projects.overview.summary")}</div>
      <div className={section}>
        <Field label={t("projects.name")} className="sm:col-span-2">
          <input className="input" required value={d.name} onChange={(e) => set("name", e.target.value)} autoFocus={!project} />
        </Field>
        <Field label={`${t("projects.code")} (${t("common.optional")})`}>
          <input className="input" value={d.code} onChange={(e) => set("code", e.target.value)} />
        </Field>
        <div className="flex items-end gap-2">
          <Field label={t("projects.client")} className="min-w-0 flex-1">
            <select className="input" value={d.client_partner_id ?? ""} onChange={(e) => set("client_partner_id", e.target.value || null)}>
              <option value="">{t("projects.noClient")}</option>
              {clients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </Field>
          {canEdit && (
            <button type="button" className="btn-outline shrink-0" onClick={() => setAddingClient(true)} title={t("projects.newClientHelp")}>
              <Plus className="h-4 w-4" />
              {t("projects.newClientShort")}
            </button>
          )}
        </div>
        <Field label={t("projects.status")}>
          <select className="input" value={d.status} onChange={(e) => set("status", e.target.value as Draft["status"])}>
            {PROJECT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {t(`projects.statuses.${s}`)}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t("projects.detailLevel")} hint={t(`projects.detailLevelHelp.${d.detail_level}`)}>
          <select className="input" value={d.detail_level} onChange={(e) => set("detail_level", e.target.value as Draft["detail_level"])}>
            <option value="full">{t("projects.detailLevels.full")}</option>
            <option value="simple">{t("projects.detailLevels.simple")}</option>
          </select>
        </Field>
        <Field label={`${t("projects.description")} (${t("common.optional")})`} className="sm:col-span-2">
          <textarea className="input h-20 py-2" value={d.description} onChange={(e) => set("description", e.target.value)} />
        </Field>
      </div>

      <div className={legend}>{t("projects.location")}</div>
      <div className={section}>
        <Field label={t("common.address")} className="sm:col-span-2">
          <input className="input" value={d.address} onChange={(e) => set("address", e.target.value)} />
        </Field>
        <Field label={t("common.postalCode")}>
          <input className="input" value={d.postal_code} onChange={(e) => set("postal_code", e.target.value)} />
        </Field>
        <Field label={t("common.city")}>
          <input className="input" value={d.city} onChange={(e) => set("city", e.target.value)} />
        </Field>
      </div>

      <div className={legend}>{t("projects.priceClass")}</div>
      <p className="-mt-2 mb-3 text-xs text-muted">
        {t("projects.priceClassHelp")} {t("projects.coefficient", { value: fmtNum(coefficient, 3) })}
      </p>
      <div className={section}>
        <Field label={t("projects.region")}>
          <select className="input" value={d.region_id ?? ""} onChange={(e) => set("region_id", e.target.value || null)}>
            <option value="">—</option>
            {(regions.data ?? []).map((r) => (
              <option key={r.id} value={r.id}>
                {r.name} (× {fmtNum(Number(r.coefficient), 2)})
              </option>
            ))}
          </select>
        </Field>
        <Field label={t("projects.workType")}>
          <select className="input" value={d.work_type_id ?? ""} onChange={(e) => set("work_type_id", e.target.value || null)}>
            <option value="">—</option>
            {(workTypes.data ?? []).map((w) => (
              <option key={w.id} value={w.id}>
                {w.name} (× {fmtNum(Number(w.coefficient), 2)})
              </option>
            ))}
          </select>
        </Field>
        <Field label={t("projects.surchargeAccess")}>
          <input className="input num" inputMode="decimal" value={d.surcharge_access_pct} onChange={(e) => set("surcharge_access_pct", num(e.target.value))} />
        </Field>
        <Field label={t("projects.surchargeUrgency")}>
          <input className="input num" inputMode="decimal" value={d.surcharge_urgency_pct} onChange={(e) => set("surcharge_urgency_pct", num(e.target.value))} />
        </Field>
        <Field label={t("projects.minimumFee")}>
          <input className="input num" inputMode="decimal" value={d.minimum_fee} onChange={(e) => set("minimum_fee", num(e.target.value))} />
        </Field>
        <Field label={t("projects.vat")}>
          <select className="input" value={d.default_vat_rate} onChange={(e) => set("default_vat_rate", Number(e.target.value))}>
            {(vatRates.data ?? [{ rate: d.default_vat_rate, label: "" }]).map((v) => (
              <option key={v.rate} value={v.rate}>
                {fmtNum(v.rate)} % {v.label ? `— ${v.label}` : ""}
              </option>
            ))}
          </select>
        </Field>
        <label className="flex items-center gap-2 text-sm sm:col-span-2">
          <input type="checkbox" checked={d.reverse_charge} onChange={(e) => set("reverse_charge", e.target.checked)} />
          {t("projects.reverseCharge")}
        </label>
      </div>

      <div className={legend}>{t("projects.dates")}</div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label={t("projects.startDate")}>
          <input className="input" type="date" value={d.start_date ?? ""} onChange={(e) => set("start_date", e.target.value || null)} />
        </Field>
        <Field label={t("projects.plannedEnd")}>
          <input className="input" type="date" value={d.planned_end_date ?? ""} onChange={(e) => set("planned_end_date", e.target.value || null)} />
        </Field>
        <div>
          <label className="mb-1.5 flex items-center gap-2 text-xs font-medium text-muted">
            <input
              type="checkbox"
              checked={hasContractualEnd}
              onChange={(e) => {
                setHasContractualEnd(e.target.checked);
                if (!e.target.checked) set("contractual_end_date", null);
              }}
            />
            {t("projects.contractualEnd")}
          </label>
          {hasContractualEnd ? (
            <input className="input" type="date" aria-label={t("projects.contractualEndDate")} value={d.contractual_end_date ?? ""} onChange={(e) => set("contractual_end_date", e.target.value || null)} />
          ) : (
            <p className="flex h-10 items-center text-xs text-faint">{t("projects.contractualEndNone")}</p>
          )}
        </div>
        <Field label={t("projects.manager")} hint={t("projects.managerHelp")} className="sm:col-span-3">
          <select className="input" value={d.manager_user_id ?? ""} onChange={(e) => set("manager_user_id", e.target.value || null)}>
            <option value="">—</option>
            {(users.data ?? []).filter((u) => u.active && u.role !== "worker").map((u) => (
              <option key={u.user_id} value={u.user_id}>
                {u.profile?.full_name || u.profile?.email || u.user_id} — {t(`roles.org.${u.role}`)}
              </option>
            ))}
          </select>
        </Field>
      </div>

      <div className={legend}>{t("projects.logeLink")}</div>
      <p className="-mt-2 mb-3 text-xs text-muted">{t("projects.logeHelp")}</p>
      {logeList.length > 0 && (
        <div className="mb-4">
          <Field label={t("projects.logePick")}>
            <select className="input" value={logeKnown ? logeKey : ""} onChange={(e) => pickLoge(e.target.value)}>
              <option value="">{t("projects.logeNone")}</option>
              {logeList.map((p) => (
                <option key={p.id} value={`${p.loge_org_slug}|${p.loge_property_id}`}>
                  {p.label}{p.city ? ` · ${p.city}` : ""}
                </option>
              ))}
            </select>
          </Field>
        </div>
      )}
      {(logeList.length === 0 || (logeKey !== "" && !logeKnown)) && (
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label={t("projects.logeOrgSlug")}>
            <input className="input" value={d.loge_org_slug ?? ""} onChange={(e) => set("loge_org_slug", e.target.value)} />
          </Field>
          <Field label={t("projects.logePropertyId")}>
            <input className="input" value={d.loge_property_id ?? ""} onChange={(e) => set("loge_property_id", e.target.value)} />
          </Field>
          <Field label={t("projects.logePropertyLabel")}>
            <input className="input" value={d.loge_property_label ?? ""} onChange={(e) => set("loge_property_label", e.target.value)} />
          </Field>
        </div>
      )}

      <div className="mt-6 space-y-3">
        <ErrorNote error={save.error} />
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-outline" onClick={onCancel}>
            {t("common.cancel")}
          </button>
          <button type="submit" className="btn-accent" disabled={save.isPending}>
            {save.isPending ? t("common.saving") : project ? t("common.save") : t("common.create")}
          </button>
        </div>
      </div>
    </DraftForm>
    {/* Hors du formulaire du chantier : la fenêtre a son propre formulaire. */}
    {addingClient && (
      <NewClientModal
        partners={partners.data ?? []}
        onClose={() => setAddingClient(false)}
        onPicked={(p) => {
          setAdded((list) => [...list.filter((x) => x.id !== p.id), p]);
          set("client_partner_id", p.id);
          setAddingClient(false);
        }}
      />
    )}
    </>
  );
}
