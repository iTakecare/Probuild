/**
 * État du réseau, vu par l'application. Trois raisons d'être « hors connexion » :
 *  - le navigateur le dit (mode avion, plus de réseau) ;
 *  - le navigateur se croit en ligne mais rien ne passe (réseau de chantier trop faible) : une requête a échoué,
 *    on sonde alors /version.json jusqu'à ce qu'il réponde ;
 *  - la session n'a pas pu être rafraîchie (jeton expiré sans réseau) : rien ne doit partir sous une identité anonyme.
 * React Query suit cet état : hors connexion, les lectures se mettent en pause et les écrans gardent ce qu'ils ont.
 */
import { useSyncExternalStore } from "react";
import { onlineManager } from "@tanstack/react-query";

let browserOnline = typeof navigator === "undefined" ? true : navigator.onLine !== false;
let unreachable = false;
let authSuspended = false;
let probeTimer: number | undefined;
const listeners = new Set<() => void>();

/** Vrai quand une requête a une chance d'aboutir. */
export const isOnline = () => browserOnline && !unreachable;

function apply() {
  onlineManager.setOnline(isOnline() && !authSuspended);
  for (const l of listeners) l();
}

/** Le serveur de l'application répond-il ? (une réponse, même une erreur de page, prouve que le réseau passe) */
async function reachable(): Promise<boolean> {
  const ctl = new AbortController();
  const timer = window.setTimeout(() => ctl.abort(), 5000);
  try {
    const res = await fetch(`/version.json?ts=${Date.now()}`, { cache: "no-store", signal: ctl.signal });
    return res.status < 500;
  } catch {
    return false;
  } finally {
    window.clearTimeout(timer);
  }
}

async function probe() {
  probeTimer = undefined;
  if (!browserOnline || !unreachable) return;
  if (await reachable()) {
    unreachable = false;
    apply();
    return;
  }
  probeTimer = window.setTimeout(() => void probe(), 15_000);
}

/** À appeler quand une requête a échoué faute de réseau : l'application passe hors connexion et sonde le retour. */
export function reportNetworkFailure() {
  if (unreachable || !browserOnline) return;
  unreachable = true;
  apply();
  if (probeTimer === undefined) probeTimer = window.setTimeout(() => void probe(), 5000);
}

/** Session non rafraîchie faute de réseau : les lectures attendent qu'elle revienne. */
export function setAuthSuspended(value: boolean) {
  if (authSuspended === value) return;
  authSuspended = value;
  apply();
}

/** Une erreur qui vient du réseau (requête jamais arrivée), pas d'un refus du serveur. */
export function isNetworkError(e: unknown): boolean {
  // Un code (PostgREST, Postgres) prouve que le serveur a répondu.
  if (typeof e === "object" && e && "code" in e && (e as { code?: unknown }).code) return false;
  if (typeof navigator !== "undefined" && navigator.onLine === false) return true;
  const message = e instanceof Error ? e.message : typeof e === "object" && e && "message" in e ? String((e as { message: unknown }).message) : String(e ?? "");
  return /failed to fetch|networkerror|load failed|fetch failed|network request failed|network connection was lost/i.test(message);
}

export function subscribeNet(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Vrai tant que l'application est en ligne (se met à jour tout seul). */
export const useOnline = () => useSyncExternalStore(subscribeNet, isOnline, () => true);

let started = false;
/** Branche l'état du réseau sur le navigateur et sur React Query. À appeler une fois, avant le premier rendu. */
export function startNet() {
  if (started || typeof window === "undefined") return;
  started = true;
  // React Query n'écoute plus le navigateur lui-même : c'est ce module qui lui dit quand reprendre.
  onlineManager.setEventListener(() => () => undefined);
  window.addEventListener("online", () => {
    browserOnline = true;
    unreachable = false;
    apply();
  });
  window.addEventListener("offline", () => {
    browserOnline = false;
    apply();
  });
  apply();
  // Le navigateur peut se croire en ligne alors que rien ne passe : un essai au démarrage le dit tout de suite,
  // sans attendre qu'une lecture échoue.
  if (browserOnline) void reachable().then((ok) => !ok && reportNetworkFailure());
}
