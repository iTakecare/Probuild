/** Formats d'affichage. La locale vient de l'i18n ; l'euro est la devise par défaut (§ 1.2 du cahier des charges). */
import { getLocale } from "@/i18n";

const intlLocale = () => ({ fr: "fr-BE", nl: "nl-BE", en: "en-GB" })[getLocale()] ?? "fr-BE";

export const fmtEur = (n: number | null | undefined, decimals = 2) =>
  n === null || n === undefined || Number.isNaN(n) ? "—" : new Intl.NumberFormat(intlLocale(), { style: "currency", currency: "EUR", minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(n);

export const fmtNum = (n: number | null | undefined, decimals = 0) =>
  n === null || n === undefined || Number.isNaN(n) ? "—" : new Intl.NumberFormat(intlLocale(), { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(n);

export const fmtPct = (n: number | null | undefined, decimals = 1) => (n === null || n === undefined || Number.isNaN(n) ? "—" : `${fmtNum(n, decimals)} %`);

export const fmtDate = (d: string | Date | null | undefined) => {
  if (!d) return "—";
  const date = typeof d === "string" ? new Date(d.length === 10 ? `${d}T00:00:00` : d) : d;
  return Number.isNaN(date.getTime()) ? "—" : new Intl.DateTimeFormat(intlLocale(), { day: "2-digit", month: "2-digit", year: "numeric" }).format(date);
};

export const fmtDateTime = (d: string | null | undefined) =>
  d ? new Intl.DateTimeFormat(intlLocale(), { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(d)) : "—";

/** Date du jour au format ISO (YYYY-MM-DD), en heure locale. */
export const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
