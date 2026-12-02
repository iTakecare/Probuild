/**
 * Ce que le module Suivi sait garder sans réseau, puis envoyer au retour du réseau (file src/lib/offline/outbox.ts) :
 *  - un pointage d'arrivée ou de départ (QR code du chantier) ;
 *  - une note du journal de chantier (texte ; les photos demandent le réseau).
 * Les deux sont rejouables : l'identifiant créé sur l'appareil est celui que le serveur enregistre.
 */
import { supabase } from "@/lib/supabase";
import { OutboxRefused, registerOutboxHandler } from "@/lib/offline/outbox";
import { forgetAccountPunches, PunchRefused, sendPunch, type PunchPayload } from "./punch";
import type { Attendee } from "./types";

export const PUNCH_KIND = "suivi.punch";
export const JOURNAL_KIND = "suivi.journal";

/** Note de journal saisie sans réseau : l'identifiant de la file est celui de l'entrée. */
export interface JournalDraft {
  project_id: string;
  author_id: string;
  author_name: string;
  entry_date: string;
  body: string;
  weather: string;
  lot_id: string | null;
  attendees: Attendee[];
}

supabase.auth.onAuthStateChange((event) => {
  if (event === "SIGNED_OUT") forgetAccountPunches();
});

registerOutboxHandler<PunchPayload>(PUNCH_KIND, async (item, accessToken) => {
  try {
    await sendPunch(item.payload, item.id, accessToken);
  } catch (e) {
    if (e instanceof PunchRefused) throw new OutboxRefused(e.message);
    throw e;
  }
  return [["attendance"], ["token_attendance"]];
});

registerOutboxHandler<JournalDraft>(JOURNAL_KIND, async (item) => {
  const { error, status } = await supabase.from("journal_entries").insert({ ...item.payload, id: item.id, status: "submitted", source: "app" });
  // 23505 : l'entrée existe déjà — un envoi précédent avait abouti sans que la réponse revienne.
  if (error && error.code !== "23505") {
    if (error.code && status >= 400 && status < 500 && status !== 401 && status !== 408 && status !== 429) throw new OutboxRefused(error.message);
    throw new Error(error.message);
  }
  return [["journal_entries", item.payload.project_id]];
});
