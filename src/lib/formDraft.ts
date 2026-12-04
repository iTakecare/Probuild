/**
 * Reprise d'une saisie non enregistrée, pour n'importe quel formulaire (fenêtre ou page), sans que le formulaire
 * ait à s'en occuper. On observe les champs à l'écran :
 *  - à chaque frappe, leurs valeurs sont gardées sur l'appareil (localStorage) ;
 *  - quand le même formulaire rouvre dans le même état de départ (même page, même titre, mêmes valeurs initiales :
 *    une nouvelle fiche vide, ou la même fiche existante inchangée), la saisie gardée est proposée ;
 *  - « Reprendre » réécrit les champs comme si on les retapait, pour que l'écran suive.
 * Ne sont jamais gardés : mots de passe, fichiers, champs marqués data-nodraft. Les saisies gardées sont propres à
 * un compte, effacées à la déconnexion et après sept jours.
 * Fichier sans dépendance (ni React ni l'application) : le même sert à BuildFlow et à Loge.
 */
type Value = string | boolean;
export type DraftEntry = [key: string, value: Value];
interface Stored {
  at: number;
  path: string;
  label: string;
  entries: DraftEntry[];
}
export interface DraftOffer {
  /** Moment de la dernière frappe gardée (ms). */
  at: number;
  /** Réécrit les champs avec la saisie gardée. */
  apply: () => Promise<void>;
  /** Oublie la saisie gardée. */
  dismiss: () => void;
}

const PREFIX = "formdraft.";
const MAX_AGE = 7 * 24 * 3600 * 1000;
const MAX_SIZE = 200_000;
let owner = "anon";

/** Compte courant : les saisies gardées ne se proposent qu'à celui qui les a tapées. */
export function setDraftOwner(id: string | null | undefined) {
  owner = id || "anon";
}

const store = (): Storage | null => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};
function keysOf(s: Storage): string[] {
  const out: string[] = [];
  for (let i = 0; i < s.length; i++) {
    const k = s.key(i);
    if (k && k.startsWith(PREFIX)) out.push(k);
  }
  return out;
}
/** Efface toutes les saisies gardées sur l'appareil (déconnexion), et les clés commençant par les préfixes donnés en plus. */
export function clearAllDrafts(...alsoPrefixes: string[]) {
  const s = store();
  if (!s) return;
  try {
    keysOf(s).forEach((k) => s.removeItem(k));
    const others: string[] = [];
    for (let i = 0; i < s.length; i++) {
      const k = s.key(i);
      if (k && alsoPrefixes.some((p) => k.startsWith(p))) others.push(k);
    }
    others.forEach((k) => s.removeItem(k));
  } catch {
    // stockage indisponible
  }
}
/** Efface les saisies gardées trop anciennes ou illisibles (au démarrage). */
export function pruneDrafts(now = Date.now()) {
  const s = store();
  if (!s) return;
  try {
    for (const k of keysOf(s)) {
      let at = 0;
      try {
        at = Number((JSON.parse(s.getItem(k) ?? "null") as Stored | null)?.at) || 0;
      } catch {
        at = 0;
      }
      if (now - at > MAX_AGE) s.removeItem(k);
    }
  } catch {
    // stockage indisponible
  }
}

/** Condensat court d'un texte (clé de stockage). */
export function hashText(text: string): string {
  let a = 0x811c9dc5;
  let b = 5381;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193) >>> 0;
    b = (Math.imul(b, 33) + c) >>> 0;
  }
  return a.toString(36) + b.toString(36);
}

type Control = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
// (Une recherche n'est pas une saisie à reprendre.)
const SKIPPED = new Set(["file", "password", "hidden", "submit", "button", "reset", "image", "search"]);

function controls(root: ParentNode): Control[] {
  return Array.from(root.querySelectorAll<Control>("input, textarea, select")).filter((el) => !SKIPPED.has(el.type) && !el.closest("[data-nodraft]"));
}

/** Libellé d'un champ : celui de son <label> (sans la valeur ni l'aide), sinon ce qui le nomme. */
function nameOf(el: Control): string {
  const label = el.closest("label");
  let text = "";
  if (label) {
    const span = label.querySelector("span");
    text = span && !span.contains(el) ? (span.textContent ?? "") : Array.from(label.childNodes).filter((n) => n.nodeType === 3).map((n) => n.textContent ?? "").join(" ");
  }
  text = text.replace(/\s+/g, " ").trim();
  return (text || el.getAttribute("aria-label") || el.getAttribute("name") || el.getAttribute("placeholder") || el.id || "").slice(0, 80);
}

/** Les champs avec une clé stable : type, libellé, et rang parmi les champs de même libellé (lignes d'un tableau). */
function keyed(root: ParentNode): [string, Control][] {
  const seen = new Map<string, number>();
  return controls(root).map((el) => {
    const base = `${el.tagName.toLowerCase()}:${el.type}:${nameOf(el)}`;
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    return [`${base}#${n}`, el];
  });
}
const valueOf = (el: Control): Value => (el instanceof HTMLInputElement && (el.type === "checkbox" || el.type === "radio") ? el.checked : el.value);

/** Valeurs des champs d'un formulaire. */
export function snapshotForm(root: ParentNode): DraftEntry[] {
  return keyed(root).map(([k, el]) => [k, valueOf(el)]);
}

function setValue(el: Control, value: Value) {
  if (el instanceof HTMLInputElement && (el.type === "checkbox" || el.type === "radio")) {
    // Un clic : c'est l'événement que l'écran écoute pour une case.
    if (el.checked !== value && (el.type === "checkbox" || value === true)) el.click();
    return;
  }
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  // La valeur passe par l'écriture native, puis l'événement que produit une vraie frappe : l'écran se met à jour.
  Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(el, String(value));
  if (el instanceof HTMLSelectElement && el.value !== String(value)) return;
  el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
}

const pause = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * Réécrit les champs. Plusieurs passes : un champ peut n'apparaître qu'après un autre (case cochée, type choisi),
 * et un choix peut préremplir ses voisins avant que la saisie gardée ne les reprenne.
 */
export async function applyEntries(root: ParentNode, entries: DraftEntry[]): Promise<void> {
  const tried = new Map<string, number>();
  for (let pass = 0; pass < 4; pass++) {
    const now = new Map(keyed(root));
    let changed = 0;
    for (const [k, v] of entries) {
      const el = now.get(k);
      if (!el || el.disabled || valueOf(el) === v) continue;
      // Un champ qui remet lui-même sa valeur en forme n'est pas réécrit sans fin.
      const n = tried.get(k) ?? 0;
      if (n >= 2) continue;
      tried.set(k, n + 1);
      setValue(el, v);
      changed++;
    }
    if (!changed) break;
    await pause(60);
  }
}

const same = (a: DraftEntry[], b: DraftEntry[]) => JSON.stringify(a) === JSON.stringify(b);

// Formulaires modifiés et pas encore envoyés : le navigateur demande confirmation avant de quitter ou de réactualiser.
let unsaved = 0;
let guarding = false;
function guardUnload() {
  if (guarding || typeof window === "undefined") return;
  guarding = true;
  window.addEventListener("beforeunload", (e) => {
    if (unsaved > 0) {
      e.preventDefault();
      e.returnValue = "";
    }
  });
}

export interface FormWatch {
  /** keep : garder la saisie pour la proposer plus tard (fermeture par la croix) ; sinon elle est oubliée (enregistrement, annulation). */
  stop: (keep: boolean) => void;
}

/**
 * Surveille un formulaire. `label` le distingue des autres formulaires de la page (titre de la fenêtre).
 * `onOffer` reçoit la saisie gardée à proposer, ou null quand il n'y a plus rien à proposer.
 * `loose` : pour un formulaire de page dont l'adresse désigne déjà la fiche (nouveau chantier, réglages). Si l'état de
 * départ a changé (un champ ajouté au formulaire par une nouvelle version), la dernière saisie gardée pour cette page
 * est proposée quand même.
 */
export function watchForm(root: HTMLElement, label: () => string, onOffer: (offer: DraftOffer | null) => void, options?: { loose?: boolean }): FormWatch {
  guardUnload();
  const s = store();
  let key = "";
  let baseline: DraftEntry[] | null = null;
  // Après un envoi sans fermeture (page de réglages) : l'état envoyé est peut-être le nouvel état de départ. On ne sait
  // pas si l'enregistrement a réussi : la suite de la saisie est gardée pour les deux états de départ possibles.
  let sentBase: DraftEntry[] | null = null;
  let sentKey = "";
  let dirty = false;
  let counted = false;
  let applying = false;
  let stopped = false;
  let saveTimer: ReturnType<typeof setTimeout> | undefined;
  const path = window.location.pathname;

  const count = (on: boolean) => {
    if (on === counted) return;
    counted = on;
    unsaved += on ? 1 : -1;
  };
  // L'état de départ donne la clé : la saisie ne se reproposera que sur ce même formulaire, dans ce même état.
  const keyFor = (base: DraftEntry[]) => `${PREFIX}${owner}.${hashText(`${path}|${label()}|${JSON.stringify(base)}`)}`;
  const rebase = () => {
    baseline = snapshotForm(root);
    key = keyFor(baseline);
  };
  const read = (): Stored | null => {
    if (!s || !key) return null;
    try {
      const v = JSON.parse(s.getItem(key) ?? "null") as Stored | null;
      return v && Array.isArray(v.entries) && v.path === path && Date.now() - v.at < MAX_AGE ? v : null;
    } catch {
      return null;
    }
  };
  // Saisie retrouvée sous une autre clé (formulaire modifié depuis) : effacée une fois reprise ou ignorée.
  let looseKey = "";
  const readLoose = (): Stored | null => {
    looseKey = "";
    if (!s || !options?.loose) return null;
    let best: Stored | null = null;
    try {
      const mine = `${PREFIX}${owner}.`;
      const name = label();
      for (const k of keysOf(s)) {
        if (!k.startsWith(mine) || k === key) continue;
        let v: Stored | null = null;
        try {
          v = JSON.parse(s.getItem(k) ?? "null") as Stored | null;
        } catch {
          v = null;
        }
        if (!v || !Array.isArray(v.entries) || v.path !== path || v.label !== name || Date.now() - v.at >= MAX_AGE) continue;
        if (!best || v.at > best.at) {
          best = v;
          looseKey = k;
        }
      }
    } catch {
      return null;
    }
    return best;
  };
  const forget = () => {
    try {
      if (s && looseKey) s.removeItem(looseKey);
      if (s && key) s.removeItem(key);
      if (s && sentKey) s.removeItem(sentKey);
    } catch {
      // stockage indisponible
    }
  };
  const save = () => {
    clearTimeout(saveTimer);
    if (!s || !key || !dirty || stopped) return;
    const entries = snapshotForm(root);
    try {
      const text = JSON.stringify({ at: Date.now(), path, label: label(), entries } satisfies Stored);
      if (text.length > MAX_SIZE) return;
      if (baseline && same(entries, baseline)) s.removeItem(key);
      else s.setItem(key, text);
      if (sentKey && sentKey !== key) {
        if (sentBase && same(entries, sentBase)) s.removeItem(sentKey);
        else s.setItem(sentKey, text);
      }
    } catch {
      // stockage plein ou indisponible : la saisie reste à l'écran, simplement pas gardée
    }
  };

  // À l'ouverture, puis une fois les données du formulaire chargées : y a-t-il une saisie gardée pour cet état ?
  const check = () => {
    if (stopped || dirty || applying) return;
    rebase();
    const stored = read() ?? readLoose();
    if (!stored || same(stored.entries, baseline ?? [])) return onOffer(null);
    onOffer({
      at: stored.at,
      apply: async () => {
        if (stopped) return;
        applying = true;
        onOffer(null);
        try {
          await applyEntries(root, stored.entries);
        } finally {
          applying = false;
        }
        dirty = true;
        count(true);
        save();
        try {
          if (s && looseKey && looseKey !== key) s.removeItem(looseKey);
        } catch {
          // stockage indisponible
        }
      },
      dismiss: () => {
        forget();
        onOffer(null);
      },
    });
  };
  const timers = [setTimeout(check, 350), setTimeout(check, 1500), setTimeout(check, 4000)];

  // Avant la première frappe : l'état de départ, tel qu'il est maintenant.
  const onApproach = () => {
    if (!dirty && !applying) rebase();
  };
  const onEdit = (e: Event) => {
    if (applying || stopped) return;
    const el = e.target as Element | null;
    if (!el || !(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) || SKIPPED.has(el.type) || el.closest("[data-nodraft]")) return;
    if (!baseline) rebase();
    if (!dirty) onOffer(null);
    dirty = true;
    count(true);
    clearTimeout(saveTimer);
    saveTimer = setTimeout(save, 300);
  };
  // Formulaire envoyé : plus de confirmation à demander avant de quitter (la saisie reste gardée tant qu'il est ouvert).
  const onSubmit = () => {
    count(false);
    if (!dirty) return;
    sentBase = snapshotForm(root);
    sentKey = keyFor(sentBase);
  };
  const onHide = () => save();

  root.addEventListener("focusin", onApproach, true);
  root.addEventListener("pointerdown", onApproach, true);
  root.addEventListener("input", onEdit, true);
  root.addEventListener("change", onEdit, true);
  root.addEventListener("submit", onSubmit, true);
  window.addEventListener("pagehide", onHide);
  document.addEventListener("visibilitychange", onHide);

  return {
    stop: (keep) => {
      if (stopped) return;
      if (keep) save();
      stopped = true;
      timers.forEach(clearTimeout);
      clearTimeout(saveTimer);
      root.removeEventListener("focusin", onApproach, true);
      root.removeEventListener("pointerdown", onApproach, true);
      root.removeEventListener("input", onEdit, true);
      root.removeEventListener("change", onEdit, true);
      root.removeEventListener("submit", onSubmit, true);
      window.removeEventListener("pagehide", onHide);
      document.removeEventListener("visibilitychange", onHide);
      count(false);
      if (!keep) forget();
      onOffer(null);
    },
  };
}
