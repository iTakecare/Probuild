/**
 * Téléphones et numéros de compte : une seule présentation, quelle que soit la façon dont ils ont été saisis.
 *  - téléphone : format international avec l'indicatif du pays, « +32 471 30 97 31 » ;
 *  - IBAN : majuscules, par groupes de quatre, « BE57 0689 4552 7735 ».
 * Une valeur qui n'est pas reconnue (numéro incomplet, compte hors IBAN) est rendue telle quelle : rien n'est perdu.
 */
import { getCountries, getCountryCallingCode, parsePhoneNumberFromString, type CountryCode, type PhoneNumber } from "libphonenumber-js/min";

export type { CountryCode };

const asCountry = (c: string | null | undefined): CountryCode => {
  const up = (c ?? "").trim().toUpperCase();
  return (getCountries() as string[]).includes(up) ? (up as CountryCode) : "BE";
};

/** Numéro reconnu, ou null. Sans indicatif, le numéro est lu comme un numéro du pays par défaut. */
export function parsePhone(raw: string | null | undefined, defaultCountry?: string | null): PhoneNumber | null {
  const s = (raw ?? "").trim().replace(/^00(?=[1-9])/, "+");
  if (s.replace(/\D/g, "").length < 6) return null;
  const p = parsePhoneNumberFromString(s, asCountry(defaultCountry));
  return p && p.isValid() ? p : null;
}

/** « +32 471 30 97 31 », ou la saisie d'origine si le numéro n'est pas reconnu. */
export const formatPhone = (raw: string | null | undefined, defaultCountry?: string | null): string => parsePhone(raw, defaultCountry)?.formatInternational() ?? (raw ?? "").trim();

/** Lien « tel: » d'un numéro reconnu (sans espaces), sinon null. */
export const phoneHref = (raw: string | null | undefined, defaultCountry?: string | null): string | null => {
  const p = parsePhone(raw, defaultCountry);
  return p ? `tel:${p.number}` : null;
};

export interface PhoneCountry {
  code: CountryCode;
  dial: string;
  name: string;
  flag: string;
}

/** Drapeau d'un pays : les deux lettres de son code, en « indicateurs régionaux ». */
export const flagOf = (code: string) => String.fromCodePoint(...[...code.toUpperCase()].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));

const FIRST: CountryCode[] = ["BE", "FR", "NL", "LU", "DE"];
const cache = new Map<string, PhoneCountry[]>();

/** Tous les pays avec leur indicatif, les pays voisins d'abord, puis par ordre alphabétique dans la langue donnée. */
export function phoneCountries(locale = "fr"): PhoneCountry[] {
  const known = cache.get(locale);
  if (known) return known;
  let names: Intl.DisplayNames | null = null;
  try {
    names = new Intl.DisplayNames([locale], { type: "region" });
  } catch {
    names = null;
  }
  const all = getCountries()
    // Territoires sans nom dans la langue (codes techniques) : écartés de la liste.
    .map((code): PhoneCountry => ({ code, dial: getCountryCallingCode(code), name: names?.of(code) ?? code, flag: flagOf(code) }))
    .filter((c) => c.name !== c.code)
    .sort((a, b) => a.name.localeCompare(b.name, locale));
  const out = [...FIRST.map((f) => all.find((c) => c.code === f)!).filter(Boolean), ...all.filter((c) => !FIRST.includes(c.code))];
  cache.set(locale, out);
  return out;
}

export const dialOf = (country: string) => getCountryCallingCode(asCountry(country));
export const countryOf = asCountry;

// ----- IBAN -----

export const ibanCompact = (raw: string | null | undefined) => (raw ?? "").replace(/[^0-9A-Za-z]/g, "").toUpperCase();
const IBAN_SHAPE = /^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/;

/** « BE57 0689 4552 7735 », ou la saisie d'origine si ce n'est pas un IBAN. */
export function formatIban(raw: string | null | undefined): string {
  const c = ibanCompact(raw);
  return IBAN_SHAPE.test(c) ? c.replace(/(.{4})(?=.)/g, "$1 ") : (raw ?? "").trim();
}

/** Longueur d'un IBAN par pays, pour les pays courants ; les autres ne sont contrôlés que par leur clé. */
const IBAN_LENGTH: Record<string, number> = { BE: 16, FR: 27, NL: 18, LU: 20, DE: 22, ES: 24, IT: 27, PT: 25, GB: 22, CH: 21, AT: 20, IE: 22, PL: 28, RO: 24, DK: 18, SE: 24, FI: 18, NO: 15, CZ: 24, GR: 27, HU: 28, BG: 22, HR: 21, MC: 27 };

/** Contrôle de la clé (modulo 97) et, pour les pays courants, de la longueur. */
export function ibanValid(raw: string | null | undefined): boolean {
  const c = ibanCompact(raw);
  if (!IBAN_SHAPE.test(c)) return false;
  const length = IBAN_LENGTH[c.slice(0, 2)];
  if (length && c.length !== length) return false;
  let rest = 0;
  for (const ch of c.slice(4) + c.slice(0, 4)) {
    const v = ch >= "A" ? String(ch.charCodeAt(0) - 55) : ch;
    for (const d of v) rest = (rest * 10 + Number(d)) % 97;
  }
  return rest === 1;
}
