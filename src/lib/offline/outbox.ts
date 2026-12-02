/**
 * File des envois en attente : ce qui a été saisi sans réseau (pointage, note de journal) est gardé sur l'appareil
 * puis envoyé au retour du réseau, dans l'ordre de saisie.
 *
 * Règles :
 *  - chaque élément porte un identifiant créé sur l'appareil, que le serveur reconnaît : le renvoyer deux fois ne crée
 *    pas de doublon (un envoi dont la réponse s'est perdue repart sans risque) ;
 *  - un élément saisi sous un compte ne part que sous CE compte ; saisi sans compte, il part sans compte ;
 *  - un refus du serveur est définitif : l'élément reste visible, marqué « refusé », jusqu'à ce qu'on l'écarte ;
 *    une panne (réseau, serveur) laisse l'élément en attente.
 * Un module déclare son type d'envoi avec registerOutboxHandler() ; il ne touche jamais IndexedDB.
 */
import { useSyncExternalStore } from "react";
import { supabase } from "@/lib/supabase";
import { idbAll, idbDelete, idbPut } from "./idb";
import { isNetworkError, isOnline, reportNetworkFailure, subscribeNet } from "./net";

export interface OutboxItem<P = unknown> {
  /** Identifiant créé sur l'appareil : clé de la file ET clé d'idempotence côté serveur */
  id: string;
  kind: string;
  /** Compte sous lequel l'élément doit partir (null : sans compte) */
  userId: string | null;
  createdAt: string;
  /** Ce que la personne a fait, en clair (affiché dans la liste d'attente) */
  label: string;
  payload: P;
  state: "pending" | "failed";
  error?: string;
  attempts: number;
}

/** Refus définitif du serveur : inutile de réessayer. */
export class OutboxRefused extends Error {}

/**
 * Envoie un élément. accessToken : jeton du compte de l'élément, ou null s'il part sans compte.
 * Rend les clés React Query à rafraîchir. Lève OutboxRefused pour un refus définitif, toute autre erreur = on réessaiera.
 */
export type OutboxHandler<P = unknown> = (item: OutboxItem<P>, accessToken: string | null) => Promise<readonly unknown[][] | void>;

const handlers = new Map<string, OutboxHandler>();
let items: OutboxItem[] = [];
let loaded: Promise<void> | null = null;
let currentUserId: string | null = null;
let flushing = false;
let again = false;
let onSent: (keys: readonly unknown[][]) => void = () => undefined;
const listeners = new Set<() => void>();

const emit = () => {
  for (const l of listeners) l();
};
const setItems = (next: OutboxItem[]) => {
  items = next.slice().sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  emit();
};

function load(): Promise<void> {
  loaded ??= idbAll<OutboxItem>("outbox").then((stored) => setItems(stored.filter((i) => i && typeof i.id === "string")));
  return loaded;
}

export function registerOutboxHandler<P>(kind: string, handler: OutboxHandler<P>) {
  handlers.set(kind, handler as OutboxHandler);
}

/** Met un élément en attente et tente de l'envoyer tout de suite si le réseau est là. */
export async function enqueue<P>(item: Pick<OutboxItem<P>, "id" | "kind" | "userId" | "label" | "payload"> & { createdAt?: string }): Promise<void> {
  await load();
  const full: OutboxItem = { ...item, createdAt: item.createdAt ?? new Date().toISOString(), state: "pending", attempts: 0 };
  await idbPut("outbox", full.id, full);
  setItems([...items.filter((i) => i.id !== full.id), full]);
  void flushOutbox();
}

/** Écarte un élément (refusé, ou qu'on renonce à envoyer). */
export async function dismissOutboxItem(id: string): Promise<void> {
  await idbDelete("outbox", id);
  setItems(items.filter((i) => i.id !== id));
}

/** Remet un élément refusé en attente (après une correction côté bureau, par exemple). */
export async function retryOutboxItem(id: string): Promise<void> {
  const item = items.find((i) => i.id === id);
  if (!item) return;
  const next: OutboxItem = { ...item, state: "pending", error: undefined };
  await idbPut("outbox", id, next);
  setItems(items.map((i) => (i.id === id ? next : i)));
  void flushOutbox();
}

/** Envoie tout ce qui peut partir. Sans effet hors connexion ; jamais deux passes en même temps. */
export async function flushOutbox(): Promise<void> {
  await load();
  if (flushing) {
    again = true;
    return;
  }
  if (!isOnline() || !items.some((i) => i.state === "pending")) return;
  flushing = true;
  const invalidate: unknown[][] = [];
  try {
    const { data } = await supabase.auth.getSession();
    currentUserId = data.session?.user.id ?? null;
    for (const item of items.filter((i) => i.state === "pending")) {
      if (!isOnline()) break;
      if (item.userId && item.userId !== currentUserId) continue; // attend le retour de son auteur
      const handler = handlers.get(item.kind);
      if (!handler) continue;
      try {
        const keys = await handler(item, item.userId ? (data.session?.access_token ?? null) : null);
        await idbDelete("outbox", item.id);
        setItems(items.filter((i) => i.id !== item.id));
        if (keys) invalidate.push(...keys);
      } catch (e) {
        if (e instanceof OutboxRefused) {
          const failed: OutboxItem = { ...item, state: "failed", error: e.message, attempts: item.attempts + 1 };
          await idbPut("outbox", item.id, failed);
          setItems(items.map((i) => (i.id === item.id ? failed : i)));
          continue;
        }
        if (isNetworkError(e)) reportNetworkFailure();
        const kept: OutboxItem = { ...item, attempts: item.attempts + 1 };
        await idbPut("outbox", item.id, kept);
        setItems(items.map((i) => (i.id === item.id ? kept : i)));
        break; // l'ordre de saisie compte : on ne saute pas un élément en panne
      }
    }
  } finally {
    flushing = false;
    if (invalidate.length) onSent(invalidate);
    emit();
    if (again) {
      again = false;
      void flushOutbox();
    }
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
const snapshot = () => items;

/** Éléments en attente ou refusés, dans l'ordre de saisie (se met à jour tout seul). */
export const useOutbox = () => useSyncExternalStore(subscribe, snapshot, snapshot);

/** Compte connu au dernier passage de la file : un élément d'un autre compte attend son auteur. */
export const outboxUserId = () => currentUserId;

let started = false;
/** Démarre la file : envoi au retour du réseau, à la reconnexion d'un compte, et toutes les minutes tant qu'il reste des éléments. */
export function startOutbox(options: { onSent: (keys: readonly unknown[][]) => void }) {
  onSent = options.onSent;
  if (started || typeof window === "undefined") return;
  started = true;
  void load().then(() => flushOutbox());
  subscribeNet(() => {
    if (isOnline()) void flushOutbox();
  });
  supabase.auth.onAuthStateChange((_evt, session) => {
    currentUserId = session?.user.id ?? null;
    emit();
    // Hors du verrou d'authentification : la file relit la session elle-même.
    window.setTimeout(() => void flushOutbox(), 0);
  });
  window.setInterval(() => void flushOutbox(), 60_000);
}
