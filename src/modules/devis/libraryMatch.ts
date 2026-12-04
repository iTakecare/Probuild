/**
 * Rapprochements autour de la bibliothèque, sans dépendance (testés par libraryMatch.test.mjs) :
 *  - doublons : deux postes sont le même quand ils ont le même code, ou le même libellé, la même unité et la même
 *    catégorie (majuscules, accents, ponctuation et espaces ne comptent pas) ;
 *  - import d'une liste de prix : seuls les postes absents de la bibliothèque sont ajoutés ;
 *  - métier d'un lot d'après son nom (« Plafonnage et cloisons » → Plafonnage).
 */

/** Texte ramené à ses lettres et chiffres : « Fourniture & pose  cloison (5cm) » → « fourniture pose cloison 5cm ». */
export const plainKey = (s: string | null | undefined) =>
  (s ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/²/g, "2")
    .replace(/³/g, "3")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const unitKey = (u: string | null | undefined) => plainKey(u).replace(/\s+/g, "");

export interface LibraryLike {
  id: string;
  code: string;
  label: string;
  unit: string;
  category: string;
  base_price: number | string;
}

export interface PriceRow {
  code: string;
  label: string;
  unit: string;
  category: string;
  base_price: number;
  spec_description: string;
}

/** Clé d'un poste : libellé, unité, catégorie. */
export const itemKey = (r: { label: string; unit: string; category?: string | null }) => `${plainKey(r.label)}|${unitKey(r.unit)}|${plainKey(r.category)}`;
const looseKey = (r: { label: string; unit: string }) => `${plainKey(r.label)}|${unitKey(r.unit)}`;

export interface ImportPlan {
  /** Postes absents de la bibliothèque : à ajouter. */
  fresh: PriceRow[];
  /** Lignes du fichier reconnues dans la bibliothèque (non ajoutées). */
  known: number;
  /** Lignes répétées dans le fichier lui-même (comptées une fois). */
  repeated: number;
  /** Postes déjà présents dont le prix du fichier diffère. */
  priceChanges: { id: string; label: string; unit: string; from: number; to: number }[];
}

/** Trie les lignes d'une liste de prix : nouveaux postes, postes déjà connus, prix qui ont changé. */
export function planLibraryImport(rows: PriceRow[], existing: LibraryLike[]): ImportPlan {
  const byCode = new Map<string, LibraryLike>();
  const byKey = new Map<string, LibraryLike>();
  const byLoose = new Map<string, LibraryLike>();
  for (const l of existing) {
    const code = plainKey(l.code);
    if (code && !byCode.has(code)) byCode.set(code, l);
    if (!byKey.has(itemKey(l))) byKey.set(itemKey(l), l);
    if (!byLoose.has(looseKey(l))) byLoose.set(looseKey(l), l);
  }
  const plan: ImportPlan = { fresh: [], known: 0, repeated: 0, priceChanges: [] };
  const seenCode = new Set<string>();
  const seenKey = new Set<string>();
  const changed = new Set<string>();
  for (const r of rows) {
    if (!plainKey(r.label)) continue;
    const code = plainKey(r.code);
    const key = itemKey(r);
    // Sans catégorie dans le fichier, le libellé et l'unité suffisent à reconnaître le poste.
    const match = (code ? byCode.get(code) : undefined) ?? byKey.get(key) ?? (plainKey(r.category) ? undefined : byLoose.get(looseKey(r)));
    if (match) {
      plan.known++;
      const from = Number(match.base_price);
      if (r.base_price > 0 && Math.abs(from - r.base_price) >= 0.005 && !changed.has(match.id)) {
        changed.add(match.id);
        plan.priceChanges.push({ id: match.id, label: match.label, unit: match.unit, from, to: r.base_price });
      }
      continue;
    }
    if ((code && seenCode.has(code)) || seenKey.has(key)) {
      plan.repeated++;
      continue;
    }
    if (code) seenCode.add(code);
    seenKey.add(key);
    plan.fresh.push(r);
  }
  return plan;
}

/** Postes de la bibliothèque présents plusieurs fois (même libellé, même unité, même catégorie) : identifiants des répétitions. */
export function duplicateIds(existing: LibraryLike[]): Set<string> {
  const groups = new Map<string, string[]>();
  for (const l of existing) {
    const k = itemKey(l);
    groups.set(k, [...(groups.get(k) ?? []), l.id]);
  }
  return new Set([...groups.values()].filter((g) => g.length > 1).flat());
}

/** Catégories de la bibliothèque, dans l'ordre alphabétique. */
export const libraryCategories = (items: { category: string; active?: boolean }[]) =>
  [...new Set(items.filter((l) => l.active !== false).map((l) => l.category.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));

/** Catégorie de la bibliothèque qui porte ce nom de lot (aux majuscules et accents près). */
export const categoryOf = (name: string, categories: string[]) => categories.find((c) => plainKey(c) === plainKey(name)) ?? null;

/** Métier le plus proche d'un nom de lot : même nom, ou l'un commence par l'autre, ou même premier mot. */
export function matchTrade<T extends { id: string; label: string; key: string }>(name: string, trades: T[]): T | null {
  const n = plainKey(name);
  if (!n) return null;
  const first = (s: string) => s.split(" ")[0] ?? "";
  return (
    trades.find((x) => plainKey(x.label) === n || plainKey(x.key) === n) ??
    trades.find((x) => plainKey(x.label).startsWith(`${n} `) || n.startsWith(`${plainKey(x.label)} `)) ??
    trades.find((x) => first(n).length >= 5 && first(plainKey(x.label)) === first(n)) ??
    null
  );
}
