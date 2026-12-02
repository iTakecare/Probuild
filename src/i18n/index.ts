/**
 * Traductions. Aucun texte d'interface en dur dans les composants : tout passe par t("espace.cle").
 *  - src/i18n/fr.ts : textes du socle (espaces common, nav, auth, projects, team, partners, settings, roles…) ;
 *  - src/modules/<module>/fr.ts : textes du module, sous SON espace de noms (devis.*, planning.*…),
 *    enregistrés par src/modules/registry.ts. Un module n'écrit jamais dans le fichier d'un autre.
 * Le néerlandais et l'anglais s'ajouteront en déposant nl.ts / en.ts à côté de chaque fr.ts.
 */
export type Locale = "fr" | "nl" | "en";
export interface Dict {
  [key: string]: string | Dict;
}

const dictionaries: Record<Locale, Dict> = { fr: {}, nl: {}, en: {} };
let current: Locale = "fr";

export const getLocale = () => current;
export const setLocale = (l: Locale) => {
  current = l;
  document.documentElement.lang = l;
};

/** Enregistre un espace de noms (ex. « devis ») pour une langue. */
export function registerTranslations(locale: Locale, namespace: string, dict: Dict) {
  dictionaries[locale][namespace] = { ...((dictionaries[locale][namespace] as Dict) ?? {}), ...dict };
}

/** Enregistre un dictionnaire entier (plusieurs espaces de noms à la racine). */
export function registerDictionary(locale: Locale, dict: Dict) {
  for (const [ns, value] of Object.entries(dict)) {
    if (typeof value === "string") dictionaries[locale][ns] = value;
    else registerTranslations(locale, ns, value);
  }
}

function lookup(dict: Dict, key: string): string | undefined {
  let node: string | Dict | undefined = dict;
  for (const part of key.split(".")) {
    if (typeof node !== "object" || node === null) return undefined;
    node = node[part];
  }
  return typeof node === "string" ? node : undefined;
}

/**
 * Texte traduit. Paramètres entre accolades : t("projects.count", { n: 3 }) avec "{n} chantiers".
 * Une clé absente dans la langue courante retombe sur le français, puis sur la clé elle-même (visible, donc corrigée).
 */
export function t(key: string, params?: Record<string, string | number>): string {
  const text = lookup(dictionaries[current], key) ?? lookup(dictionaries.fr, key) ?? key;
  return params ? text.replace(/\{(\w+)\}/g, (_m, name: string) => (name in params ? String(params[name]) : `{${name}}`)) : text;
}
