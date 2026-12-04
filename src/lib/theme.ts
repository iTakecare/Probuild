/**
 * Apparence : automatique (celle de l'appareil), claire ou sombre. Le choix est gardé sur l'appareil, pas sur le compte :
 * un téléphone de chantier et l'ordinateur du bureau n'ont pas à suivre le même réglage.
 * Les couleurs des deux apparences sont dans src/index.css (variables de :root).
 */
import { useSyncExternalStore } from "react";

export type Theme = "auto" | "light" | "dark";
export const THEMES: Theme[] = ["auto", "light", "dark"];

const KEY = "buildflow.theme";
const BAR = { light: "#fbfbfd", dark: "#0b0b0f" };
const listeners = new Set<() => void>();
const system = () => window.matchMedia("(prefers-color-scheme: dark)");

function stored(): Theme {
  try {
    const v = localStorage.getItem(KEY);
    return v === "light" || v === "dark" ? v : "auto";
  } catch {
    return "auto";
  }
}

let current: Theme = "auto";

function apply() {
  const dark = current === "dark" || (current === "auto" && system().matches);
  const root = document.documentElement;
  root.classList.toggle("dark", dark);
  root.setAttribute("data-theme", dark ? "dark" : "light");
  // Barre du navigateur et de l'application installée : la couleur de fond de l'apparence affichée.
  for (const m of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) m.content = dark ? BAR.dark : BAR.light;
}

/** À appeler une fois, avant le premier rendu : applique le choix gardé et suit l'appareil en mode automatique. */
export function startTheme() {
  current = stored();
  apply();
  system().addEventListener("change", () => current === "auto" && apply());
  // Le choix fait dans un autre onglet s'applique ici aussi.
  window.addEventListener("storage", (e) => {
    if (e.key !== KEY) return;
    current = stored();
    apply();
    listeners.forEach((l) => l());
  });
}

export function setTheme(theme: Theme) {
  current = theme;
  try {
    if (theme === "auto") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, theme);
  } catch {
    // Stockage refusé (navigation privée) : le choix vaut pour la session.
  }
  apply();
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => (listeners.add(l), () => void listeners.delete(l));
export const useTheme = (): Theme => useSyncExternalStore(subscribe, () => current);
