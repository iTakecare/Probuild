/**
 * Nouveau client encodé sans quitter la fiche du chantier : la fiche est créée dans le Carnet (type « client »)
 * puis choisie pour le chantier. Mêmes aides que dans le Carnet : le numéro de TVA remplit la fiche, téléphone normalisé.
 */
import { useEffect, useRef, useState, type FormEvent } from "react";
import { AlertTriangle } from "lucide-react";
import { t } from "@/i18n";
import { useCurrentOrg } from "@/app/org";
import { useSavePartner } from "@/app/api";
import type { Partner } from "@/domain/types";
import { ErrorNote, Field, Modal } from "@/components/ui";
import { PhoneInput } from "@/components/PhoneInput";
import { formatPhone } from "@/lib/contactFormat";
import { completeVat, useCompanyLookup } from "@/app/companyLookup";
import { CompanyLookupNote } from "@/app/CompanyLookupNote";

const blank = { is_company: true, vat: "", name: "", contact_name: "", email: "", phone: "", address: "", postal_code: "", city: "" };

export function NewClientModal({ partners, onClose, onPicked }: { /** Fiches du Carnet, pour signaler un numéro de TVA déjà connu. */ partners: Partner[]; onClose: () => void; /** Client créé, ou fiche existante choisie à la place. */ onPicked: (p: Partner) => void }) {
  const org = useCurrentOrg();
  const save = useSavePartner();
  const [d, setD] = useState(blank);
  const set = <K extends keyof typeof blank>(key: K, value: (typeof blank)[K]) => setD((prev) => ({ ...prev, [key]: value }));

  // Le numéro de TVA suffit : les champs encore vides se remplissent d'eux-mêmes, une fois par numéro.
  const lookup = useCompanyLookup(org.id, d.is_company ? d.vat : "", org.country);
  const filled = useRef("");
  useEffect(() => {
    const vat = lookup.result?.vat ?? "";
    const c = lookup.company;
    if (!c || !vat || filled.current === vat) return;
    filled.current = vat;
    setD((prev) => ({
      ...prev,
      name: prev.name.trim() ? prev.name : c.name,
      address: prev.address.trim() ? prev.address : c.address,
      postal_code: prev.postal_code.trim() ? prev.postal_code : c.postal_code,
      city: prev.city.trim() ? prev.city : c.city,
      phone: prev.phone.trim() ? prev.phone : formatPhone(c.phone, org.country),
      email: prev.email.trim() ? prev.email : c.email,
    }));
  }, [lookup.company, lookup.result?.vat, org.country]);

  // Même numéro de TVA qu'une fiche du Carnet : on le dit avant de créer un doublon.
  const vatId = d.is_company ? completeVat(d.vat, org.country) : "";
  const known = vatId ? partners.find((p) => p.vat && completeVat(p.vat, p.country || org.country) === vatId) : undefined;
  const pickable = !!known && known.kind === "client" && known.status !== "archived";

  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate(
      {
        partner: {
          kind: "client", status: "active", is_general: false, iban: "", peppol_id: "", notes: "",
          is_company: d.is_company, vat: d.is_company ? d.vat.trim() : "", name: d.name.trim(), contact_name: d.contact_name.trim(), email: d.email.trim(),
          phone: formatPhone(d.phone, org.country), address: d.address.trim(), postal_code: d.postal_code.trim(), city: d.city.trim(), org_id: org.id,
        },
      },
      { onSuccess: onPicked },
    );
  };

  return (
    <Modal open onClose={onClose} title={t("projects.newClient")} wide>
      <form onSubmit={submit} className="space-y-4">
        <p className="text-xs text-muted">{t("projects.newClientHelp")}</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input type="checkbox" checked={d.is_company} onChange={(e) => set("is_company", e.target.checked)} />
            {t("partners.isCompany")}
          </label>
          {d.is_company && (
            <div className="sm:col-span-2">
              <Field label={t("partners.vat")} hint={lookup.complete ? undefined : t("partners.vatHint")}>
                <input className="input num" placeholder="BE0123.456.749" value={d.vat} onChange={(e) => set("vat", e.target.value)} autoFocus />
              </Field>
              <CompanyLookupNote lookup={lookup} />
              {known && (
                <p className="mt-1.5 flex flex-wrap items-start gap-x-1.5 gap-y-1 text-xs text-warn">
                  <AlertTriangle className="mt-px h-3.5 w-3.5 shrink-0" />
                  <span>{t("partners.vatKnown", { name: known.name, kind: t(`partners.kinds.${known.kind}`) })}</span>
                  {pickable && (
                    <button type="button" className="underline underline-offset-2 hover:no-underline" onClick={() => onPicked(known)}>
                      {t("partners.vatKnownPick")}
                    </button>
                  )}
                </p>
              )}
            </div>
          )}
          <Field label={t("common.name")}>
            <input className="input" required value={d.name} onChange={(e) => set("name", e.target.value)} autoFocus={!d.is_company} />
          </Field>
          <Field label={t("partners.contactName")}>
            <input className="input" value={d.contact_name} onChange={(e) => set("contact_name", e.target.value)} />
          </Field>
          <Field label={t("common.email")}>
            <input className="input" type="email" value={d.email} onChange={(e) => set("email", e.target.value)} />
          </Field>
          <Field label={t("common.phone")}>
            <PhoneInput value={d.phone} onChange={(v) => set("phone", v)} defaultCountry={org.country} />
          </Field>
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
        <ErrorNote error={save.error} />
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-outline" onClick={onClose}>
            {t("common.cancel")}
          </button>
          <button type="submit" className="btn-accent" disabled={save.isPending}>
            {save.isPending ? t("common.saving") : t("projects.newClientCreate")}
          </button>
        </div>
      </form>
    </Modal>
  );
}
