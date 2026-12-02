/**
 * Copie sur l'appareil des écrans consultés : le cache React Query est enregistré dans IndexedDB et rechargé au
 * démarrage, pour que les écrans déjà ouverts se relisent sans réseau.
 *
 * Garde-fous :
 *  - la copie appartient à UN compte : elle n'est rechargée que pour lui, et effacée à la déconnexion ou dès qu'un
 *    autre compte se connecte (les prix d'une entreprise ne restent pas sur l'appareil pour le compte suivant) ;
 *  - elle est liée à la version de l'application : après une mise à jour, on repart des données du serveur ;
 *  - elle expire après sept jours ; les liens temporaires vers des fichiers et les pages à jeton n'y entrent pas.
 */
import { dehydrate, hydrate, type DehydratedState, type QueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { idbDelete, idbGet, idbPut } from "./idb";
import { forgetIdentity, rememberIdentity, rememberedIdentity } from "./identity";

const KEY = "queries";
const MAX_AGE = 7 * 24 * 3600 * 1000;
/** Durée de garde en mémoire : sans elle, une donnée non affichée depuis 5 minutes disparaîtrait de la copie. */
export const OFFLINE_GC_TIME = 24 * 3600 * 1000;
/** Jamais copiés : pages ouvertes par un lien à jeton (elles ne sont pas celles du compte). */
const EXCLUDED = new Set(["token_info", "token_attendance"]);

interface Stored {
  userId: string;
  version: string;
  savedAt: number;
  state: DehydratedState;
}

const isSignedUrl = (data: unknown) => typeof data === "string" && /\/storage\/v1\/object\/sign\//.test(data);

/** Recharge la copie du compte connu sur l'appareil. À appeler avant le premier rendu (rapide, borné à 600 ms). */
export async function restoreQueries(client: QueryClient): Promise<void> {
  const identity = rememberedIdentity();
  if (!identity) return;
  const read = idbGet<Stored>("kv", KEY).then((stored) => {
    if (!stored || stored.userId !== identity.id || stored.version !== __APP_VERSION__ || Date.now() - stored.savedAt > MAX_AGE) return;
    hydrate(client, stored.state);
  });
  await Promise.race([read.catch(() => undefined), new Promise((resolve) => window.setTimeout(resolve, 600))]);
}

/** Enregistre la copie à chaque changement (regroupé), et l'efface quand le compte change ou se déconnecte. */
export function persistQueries(client: QueryClient) {
  let userId = rememberedIdentity()?.id ?? null;
  let timer: number | undefined;

  const save = () => {
    timer = undefined;
    if (!userId) return;
    const state = dehydrate(client, {
      shouldDehydrateQuery: (q) => q.state.status === "success" && !EXCLUDED.has(String(q.queryKey[0])) && !isSignedUrl(q.state.data),
    });
    void idbPut("kv", KEY, { userId, version: __APP_VERSION__, savedAt: Date.now(), state } satisfies Stored);
  };
  const wipe = () => {
    window.clearTimeout(timer);
    timer = undefined;
    client.clear();
    void idbDelete("kv", KEY);
  };

  client.getQueryCache().subscribe((event) => {
    if (event.type !== "updated" && event.type !== "added" && event.type !== "removed") return;
    if (event.type === "updated" && event.action.type !== "success") return;
    if (timer === undefined) timer = window.setTimeout(save, 2000);
  });
  // Dernière chance avant que l'onglet passe en arrière-plan (sur téléphone, il peut ne jamais revenir).
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden" && timer !== undefined) {
      window.clearTimeout(timer);
      save();
    }
  });

  supabase.auth.onAuthStateChange((event, session) => {
    if (event === "SIGNED_OUT") {
      userId = null;
      forgetIdentity();
      wipe();
      return;
    }
    if (!session) return;
    if (userId && userId !== session.user.id) wipe();
    userId = session.user.id;
    rememberIdentity(session.user);
  });
}
