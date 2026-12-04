/**
 * Saisie d'un téléphone et d'un numéro de compte, toujours présentés de la même façon (voir src/lib/contactFormat.ts).
 *  - PhoneInput : le pays (drapeau, nom, indicatif) devant le numéro. On tape le numéro comme on veut (« 0471/30.97.31 »,
 *    « +33 6 12 34 56 78 ») : le pays suit l'indicatif saisi, et la valeur gardée est « +32 471 30 97 31 ».
 *  - IbanInput : majuscules et groupes de quatre en quittant le champ ; un numéro qui ne passe pas le contrôle est signalé.
 */
import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { t } from "@/i18n";
import { cn } from "@/lib/utils";
import { countryOf, dialOf, formatIban, ibanValid, parsePhone, phoneCountries, type CountryCode } from "@/lib/contactFormat";

/** Pays et partie nationale d'une valeur gardée : « +32 471 30 97 31 » → BE, « 471 30 97 31 ». */
function split(value: string, fallback: CountryCode): { country: CountryCode; national: string } {
  const p = parsePhone(value, fallback);
  if (p) {
    const country = p.country ?? fallback;
    return { country, national: p.formatInternational().replace(`+${p.countryCallingCode}`, "").trim() };
  }
  // Numéro non reconnu (incomplet) : on retire l'indicatif du pays par défaut s'il est en tête, le reste est gardé tel quel.
  const raw = value.trim();
  const dial = `+${dialOf(fallback)}`;
  return { country: fallback, national: raw.startsWith(dial) ? raw.slice(dial.length).trim() : raw };
}

/** Valeur gardée pour un numéro saisi : format international s'il est reconnu, sinon l'indicatif choisi et la saisie. */
function compose(text: string, country: CountryCode): string {
  const typed = text.trim();
  if (!typed) return "";
  const p = parsePhone(typed, country);
  if (p) return p.formatInternational();
  return /^(\+|00)/.test(typed) ? typed : `+${dialOf(country)} ${typed.replace(/^0+/, "")}`;
}

export function PhoneInput({ value, onChange, defaultCountry, className, id, required, disabled }: { value: string; onChange: (v: string) => void; defaultCountry?: string | null; className?: string; id?: string; required?: boolean; disabled?: boolean }) {
  const fallback = countryOf(defaultCountry);
  const [state, setState] = useState(() => split(value ?? "", fallback));
  // Valeur changée de l'extérieur (fiche ouverte, reprise d'un contact du carnet) : le champ se recale dessus.
  // (La dernière valeur connue est un état, pas une référence : un rendu abandonné par React ne doit pas la fausser.)
  const [seen, setSeen] = useState(value ?? "");
  if ((value ?? "") !== seen) {
    setSeen(value ?? "");
    setState(split(value ?? "", state.country));
  }
  const emit = (national: string, country: CountryCode) => {
    const v = compose(national, country);
    setSeen(v);
    onChange(v);
  };
  const countries = phoneCountries("fr");
  const current = countries.find((c) => c.code === state.country);

  return (
    <div className={cn("flex gap-2", className)}>
      <div className="relative shrink-0">
        <div className={cn("input flex w-auto items-center gap-1.5 pr-2", disabled && "opacity-60")} aria-hidden>
          <span className="text-base leading-none">{current?.flag}</span>
          <span className="num text-sm">+{current?.dial ?? dialOf(state.country)}</span>
          <ChevronDown className="h-3.5 w-3.5 text-muted" />
        </div>
        <select
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          aria-label={t("common.phoneCountry")}
          title={current ? `${current.name} (+${current.dial})` : undefined}
          disabled={disabled}
          value={state.country}
          onChange={(e) => {
            const country = e.target.value as CountryCode;
            // Le numéro déjà saisi passe sous le nouvel indicatif : on n'en garde que la partie nationale.
            const p = parsePhone(state.national, state.country);
            const national = p ? p.nationalNumber : state.national.replace(/^\s*(\+|00)\d{1,3}\s*/, "");
            setState(split(compose(national, country), country));
            emit(national, country);
          }}
        >
          {countries.map((c) => (
            <option key={c.code} value={c.code}>
              {c.flag} {c.name} (+{c.dial})
            </option>
          ))}
        </select>
      </div>
      <input
        id={id}
        className="input min-w-0 flex-1"
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        required={required}
        disabled={disabled}
        value={state.national}
        onChange={(e) => {
          const text = e.target.value;
          // Un indicatif tapé ou collé (« +33… », « 0033… ») choisit le pays.
          const typed = /^\s*(\+|00)/.test(text) ? parsePhone(text, state.country) : null;
          const country = typed?.country ?? state.country;
          setState({ country, national: text });
          emit(text, country);
        }}
        onBlur={() => setState(split(compose(state.national, state.country), state.country))}
      />
    </div>
  );
}

export function IbanInput({ value, onChange, className, id, disabled }: { value: string; onChange: (v: string) => void; className?: string; id?: string; disabled?: boolean }) {
  const [focused, setFocused] = useState(false);
  const filled = (value ?? "").trim() !== "";
  const bad = filled && !ibanValid(value);
  return (
    <div className={className}>
      <input
        id={id}
        className={cn("input num", bad && !focused && "border-warn/70")}
        autoComplete="off"
        spellCheck={false}
        disabled={disabled}
        // Hors saisie, le numéro est toujours montré par groupes de quatre, même s'il a été gardé autrement.
        value={focused ? (value ?? "") : formatIban(value)}
        onFocus={() => setFocused(true)}
        onChange={(e) => onChange(e.target.value.toUpperCase())}
        onBlur={() => {
          setFocused(false);
          if (filled && formatIban(value) !== value) onChange(formatIban(value));
        }}
      />
      {bad && !focused && <span className="mt-1 block text-xs text-warn">{t("common.ibanInvalid")}</span>}
    </div>
  );
}
