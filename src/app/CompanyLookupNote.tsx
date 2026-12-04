/**
 * Ce que les registres publics (BCE, registre TVA européen) disent d'un numéro de TVA, sous le champ où on l'encode.
 * Sert à la fiche du Carnet et à la fenêtre « Nouveau client » d'un chantier.
 */
import { AlertTriangle, Building2 } from "lucide-react";
import { t } from "@/i18n";
import type { useCompanyLookup } from "@/app/companyLookup";

export function CompanyLookupNote({ lookup, onApply }: { lookup: ReturnType<typeof useCompanyLookup>; /** Présent quand la fiche diffère du registre : reprend ses données. */ onApply?: () => void }) {
  if (lookup.pending) return <p className="mt-1.5 text-xs text-faint">{t("partners.lookup.searching")}</p>;
  if (lookup.company)
    return (
      <div className="mt-1.5 text-xs">
        <p className="flex items-start gap-1.5 text-ok">
          <Building2 className="mt-px h-3.5 w-3.5 shrink-0" />
          <span>
            {t(`partners.lookup.source.${lookup.result?.source ?? "kbo"}`)} {[lookup.company.name, lookup.company.address, [lookup.company.postal_code, lookup.company.city].filter(Boolean).join(" ")].filter(Boolean).join(", ")}
          </span>
        </p>
        {lookup.company.active === false && (
          <p className="mt-1 flex items-start gap-1.5 text-warn">
            <AlertTriangle className="mt-px h-3.5 w-3.5 shrink-0" /> {t("partners.lookup.stopped")}
          </p>
        )}
        {onApply && (
          <button type="button" className="mt-1 underline underline-offset-2 hover:no-underline" onClick={onApply}>
            {t("partners.lookup.apply")}
          </button>
        )}
      </div>
    );
  if (lookup.result?.status === "not_found")
    return (
      <p className="mt-1.5 flex items-start gap-1.5 text-xs text-warn">
        <AlertTriangle className="mt-px h-3.5 w-3.5 shrink-0" /> {t(`partners.lookup.notFound.${lookup.result.source ?? "kbo"}`)}
      </p>
    );
  if (lookup.result) return <p className="mt-1.5 text-xs text-muted">{t("partners.lookup.unknown")}</p>;
  return null;
}
