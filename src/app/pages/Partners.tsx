/** Carnet de l'entreprise : clients, sous-traitants (classés par métier), architectes, fournisseurs (§ 4.2). */
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { BookUser, Plus, Search } from "lucide-react";
import { t } from "@/i18n";
import { useCurrentOrg, useOrg } from "@/app/org";
import { usePartnerTrades, usePartners, useSavePartner, useTrades } from "@/app/api";
import { PARTNER_KINDS, type Partner, type PartnerKind } from "@/domain/types";
import { Badge, EmptyState, ErrorNote, Field, Modal, PageHeader, Spinner } from "@/components/ui";
import { IbanInput, PhoneInput } from "@/components/PhoneInput";
import { formatIban, formatPhone } from "@/lib/contactFormat";
// Adresse Peppol déduite du numéro de TVA : la même règle que celle de la facture électronique.
import { endpointText, peppolEndpoint } from "@/modules/finances/ubl";
import { PeppolStatus } from "@/modules/finances/PeppolStatus";

type Draft = Pick<Partner, "kind" | "is_company" | "name" | "contact_name" | "vat" | "email" | "phone" | "address" | "postal_code" | "city" | "iban" | "peppol_id" | "is_general" | "status" | "notes"> & {
  id?: string;
  tradeIds: string[];
};
const blank: Draft = { kind: "subcontractor", is_company: true, name: "", contact_name: "", vat: "", email: "", phone: "", address: "", postal_code: "", city: "", iban: "", peppol_id: "", is_general: false, status: "active", notes: "", tradeIds: [] };

export function Partners() {
  const org = useCurrentOrg();
  const { canEdit } = useOrg();
  const navigate = useNavigate();
  const { partnerId } = useParams();
  const partners = usePartners(org.id);
  const partnerTrades = usePartnerTrades(org.id);
  const trades = useTrades(org.id);
  const save = useSavePartner();
  const [search, setSearch] = useState("");
  const [kind, setKind] = useState<PartnerKind | "all">("all");
  const [draft, setDraft] = useState<Draft | null>(null);

  const tradeLabel = useMemo(() => new Map((trades.data ?? []).map((x) => [x.id, x.label])), [trades.data]);
  const tradesOf = (id: string) => (partnerTrades.data ?? []).filter((x) => x.partner_id === id).map((x) => x.trade_id);

  // /app/partenaires/<id> ouvre la fiche.
  useEffect(() => {
    if (!partnerId || !partners.data) return;
    const p = partners.data.find((x) => x.id === partnerId);
    if (p) setDraft({ ...p, tradeIds: (partnerTrades.data ?? []).filter((x) => x.partner_id === p.id).map((x) => x.trade_id) });
  }, [partnerId, partners.data, partnerTrades.data]);

  const close = () => {
    setDraft(null);
    if (partnerId) navigate("/app/partenaires", { replace: true });
  };

  const list = (partners.data ?? []).filter((p) => {
    if (kind !== "all" && p.kind !== kind) return false;
    const q = search.trim().toLowerCase();
    return !q || [p.name, p.city, p.email, p.contact_name].some((v) => (v ?? "").toLowerCase().includes(q));
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    const { tradeIds, id, ...values } = draft;
    save.mutate({ partner: { ...values, name: values.name.trim(), phone: formatPhone(values.phone, org.country), iban: formatIban(values.iban), org_id: org.id, ...(id ? { id } : {}) }, tradeIds: values.kind === "subcontractor" ? tradeIds : [] }, { onSuccess: close });
  };
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => (d ? { ...d, [key]: value } : d));

  // Sans identifiant saisi, la facture électronique part vers l'adresse déduite du numéro de TVA : on la montre.
  const deduced = draft?.is_company ? endpointText(peppolEndpoint({ name: draft.name, vat: draft.vat, address: "", postal_code: "", city: "", country: org.country || "BE", peppol_id: "" })) : "";

  const newButton = canEdit && (
    <button type="button" className="btn-accent" onClick={() => setDraft({ ...blank })}>
      <Plus className="h-4 w-4" />
      {t("partners.new")}
    </button>
  );

  return (
    <>
      <PageHeader title={t("partners.title")} subtitle={t("partners.subtitle")} actions={newButton} />
      <div className="mb-4 flex flex-wrap gap-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-faint" />
          <input className="input pl-9" placeholder={t("partners.searchPlaceholder")} value={search} onChange={(e) => setSearch(e.target.value)} aria-label={t("common.search")} />
        </div>
        <select className="input w-auto" value={kind} onChange={(e) => setKind(e.target.value as PartnerKind | "all")} aria-label={t("partners.kind")}>
          <option value="all">{t("common.all")}</option>
          {PARTNER_KINDS.map((k) => (
            <option key={k} value={k}>
              {t(`partners.kinds.${k}`)}
            </option>
          ))}
        </select>
      </div>
      <ErrorNote error={partners.error} />
      {partners.isLoading ? (
        <Spinner />
      ) : list.length === 0 ? (
        <EmptyState icon={<BookUser className="h-8 w-8" />} title={(partners.data ?? []).length === 0 ? t("partners.empty") : t("partners.emptyFiltered")} action={(partners.data ?? []).length === 0 ? newButton : undefined} />
      ) : (
        <div className="card divide-y divide-line/70 overflow-hidden">
          {list.map((p) => (
            <button key={p.id} type="button" className="flex w-full flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-left hover:bg-surface-2" onClick={() => setDraft({ ...p, tradeIds: tradesOf(p.id) })}>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{p.name}</span>
                  <Badge tone="accent">{t(`partners.kinds.${p.kind}`)}</Badge>
                  {p.status !== "active" && <Badge tone={p.status === "pending" ? "warn" : "neutral"}>{t(`partners.statuses.${p.status}`)}</Badge>}
                </div>
                <div className="mt-0.5 truncate text-xs text-muted">
                  {[p.contact_name, p.email, formatPhone(p.phone, p.country || org.country), [p.postal_code, p.city].filter(Boolean).join(" ")].filter(Boolean).join(" · ")}
                </div>
              </div>
              <div className="flex max-w-full flex-wrap gap-1">
                {tradesOf(p.id).slice(0, 4).map((id) => (
                  <Badge key={id}>{tradeLabel.get(id)}</Badge>
                ))}
              </div>
            </button>
          ))}
        </div>
      )}

      <Modal open={!!draft} onClose={close} title={draft?.id ? t("partners.edit") : t("partners.new")} wide>
        {draft && (
          <form onSubmit={submit} className="space-y-4">
            <fieldset disabled={!canEdit} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={t("partners.kind")}>
                  <select className="input" value={draft.kind} onChange={(e) => set("kind", e.target.value as PartnerKind)}>
                    {PARTNER_KINDS.map((k) => (
                      <option key={k} value={k}>
                        {t(`partners.kinds.${k}`)}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label={t("common.status")}>
                  <select className="input" value={draft.status} onChange={(e) => set("status", e.target.value as Draft["status"])}>
                    {(["active", "pending", "archived"] as const).map((s) => (
                      <option key={s} value={s}>
                        {t(`partners.statuses.${s}`)}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label={t("common.name")}>
                  <input className="input" required value={draft.name} onChange={(e) => set("name", e.target.value)} />
                </Field>
                <Field label={t("partners.contactName")}>
                  <input className="input" value={draft.contact_name} onChange={(e) => set("contact_name", e.target.value)} />
                </Field>
                <label className="flex items-center gap-2 text-sm sm:col-span-2">
                  <input type="checkbox" checked={draft.is_company} onChange={(e) => set("is_company", e.target.checked)} />
                  {t("partners.isCompany")}
                </label>
                <Field label={t("common.email")}>
                  <input className="input" type="email" value={draft.email} onChange={(e) => set("email", e.target.value)} />
                </Field>
                <Field label={t("common.phone")}>
                  <PhoneInput value={draft.phone} onChange={(v) => set("phone", v)} defaultCountry={org.country} />
                </Field>
                <Field label={t("common.address")} className="sm:col-span-2">
                  <input className="input" value={draft.address} onChange={(e) => set("address", e.target.value)} />
                </Field>
                <Field label={t("common.postalCode")}>
                  <input className="input" value={draft.postal_code} onChange={(e) => set("postal_code", e.target.value)} />
                </Field>
                <Field label={t("common.city")}>
                  <input className="input" value={draft.city} onChange={(e) => set("city", e.target.value)} />
                </Field>
                {draft.is_company && (
                  <>
                    <Field label={t("partners.vat")}>
                      <input className="input" value={draft.vat} onChange={(e) => set("vat", e.target.value)} />
                    </Field>
                    <div>
                      <Field label={t("partners.peppolId")} hint={draft.peppol_id.trim() ? undefined : deduced ? t("partners.peppolDeduced", { id: deduced }) : t("partners.peppolFromVat")}>
                        <input className="input num" placeholder={deduced || "0208:…"} value={draft.peppol_id} onChange={(e) => set("peppol_id", e.target.value)} />
                      </Field>
                      {/* Inscription vérifiée sur le réseau, pour l'identifiant saisi ou, à défaut, celui déduit de la TVA. */}
                      <PeppolStatus orgId={org.id} participant={/^\d{4}:\S/.test(draft.peppol_id.trim()) ? draft.peppol_id.trim() : deduced} className="mt-1.5" />
                    </div>
                    <Field label={t("partners.iban")} className="sm:col-span-2">
                      <IbanInput value={draft.iban} onChange={(v) => set("iban", v)} />
                    </Field>
                  </>
                )}
              </div>
              {draft.kind === "subcontractor" && (
                <div>
                  <div className="mb-1.5 text-xs font-medium text-muted">{t("partners.trades")}</div>
                  <div className="grid gap-1.5 sm:grid-cols-3">
                    {(trades.data ?? []).map((x) => (
                      <label key={x.id} className="flex items-center gap-2 text-sm">
                        <input type="checkbox" checked={draft.tradeIds.includes(x.id)} onChange={(e) => set("tradeIds", e.target.checked ? [...draft.tradeIds, x.id] : draft.tradeIds.filter((id) => id !== x.id))} />
                        {x.label}
                      </label>
                    ))}
                  </div>
                  <label className="mt-3 flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={draft.is_general} onChange={(e) => set("is_general", e.target.checked)} />
                    {t("partners.isGeneral")}
                  </label>
                </div>
              )}
              <Field label={t("common.notes")}>
                <textarea className="input h-20 py-2" value={draft.notes} onChange={(e) => set("notes", e.target.value)} />
              </Field>
            </fieldset>
            <ErrorNote error={save.error} />
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-outline" onClick={close}>
                {canEdit ? t("common.cancel") : t("common.close")}
              </button>
              {canEdit && (
                <button type="submit" className="btn-accent" disabled={save.isPending}>
                  {save.isPending ? t("common.saving") : t("common.save")}
                </button>
              )}
            </div>
          </form>
        )}
      </Modal>
    </>
  );
}
