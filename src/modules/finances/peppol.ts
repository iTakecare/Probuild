/**
 * Peppol : réglages de l'entreprise et état d'une transmission. Fonctions pures.
 *
 * L'application ne transmet rien elle-même. Le chemin d'une facture vers le réseau :
 *   1. l'écran contrôle la facture (ubl.ts, checkUbl) et fabrique son fichier UBL ;
 *   2. finances_queue_peppol() garde ce fichier en base, statut « queued » : la facture est PRÊTE À TRANSMETTRE ;
 *   3. un service côté serveur, qui détient la clé du point d'accès agréé choisi par l'entreprise, lit les lignes
 *      « queued » de peppol_transmissions, envoie ubl_xml au point d'accès et rend le résultat par
 *      finances_peppol_result(transmission, 'sent' | 'delivered' | 'failed', prestataire, référence, erreur).
 * L'étape 3 est faite par Overlane (connecteurs Billit et Recommand de ses Intégrations, fonction connector-sync) :
 * il détient la clé du point d'accès de l'entreprise et la clé de service de BuildFlow. Tant que l'entreprise n'y a
 * relié aucun point d'accès, aucune facture ne passe à « transmise ». La clé du prestataire ne se pose jamais dans
 * le navigateur ni dans finance_settings.
 */

/** Points d'accès proposés (voir le rapport du module) ; « other » : un prestataire que l'entreprise a déjà. */
export const PEPPOL_PROVIDERS = ["none", "billit", "recommand", "digiteal", "other"] as const;
export type PeppolProvider = (typeof PEPPOL_PROVIDERS)[number];
export interface PeppolSettings {
  provider: PeppolProvider;
  /** Nom du prestataire quand il n'est pas dans la liste. */
  provider_name: string;
  /** Identifiant de l'entreprise sur le réseau, si elle n'utilise pas son numéro d'entreprise (0208:…). */
  participant_id: string;
}
export const DEFAULT_PEPPOL: PeppolSettings = { provider: "none", provider_name: "", participant_id: "" };
export function peppolSettings(raw: unknown): PeppolSettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const provider = PEPPOL_PROVIDERS.includes(r.provider as PeppolProvider) ? (r.provider as PeppolProvider) : "none";
  return { provider, provider_name: typeof r.provider_name === "string" ? r.provider_name.trim() : "", participant_id: typeof r.participant_id === "string" ? r.participant_id.trim() : "" };
}

export type TransmissionStatus = "queued" | "sent" | "delivered" | "failed" | "received";
export interface PeppolTransmission {
  id: string;
  org_id: string;
  direction: "out" | "in";
  invoice_id: string | null;
  supplier_invoice_id: string | null;
  counterpart_id: string;
  status: TransmissionStatus;
  document_number: string;
  provider: string;
  provider_ref: string;
  error: string;
  sent_at: string | null;
  created_at: string;
  updated_at: string;
}
/** État affiché d'une facture : « ready » (prête, rien n'est parti) n'est jamais présenté comme une transmission. */
export type PeppolState = "none" | "ready" | "sent" | "delivered" | "failed";
export function peppolState(rows: Pick<PeppolTransmission, "invoice_id" | "direction" | "status" | "created_at">[], invoiceId: string): PeppolState {
  const mine = rows.filter((r) => r.invoice_id === invoiceId && r.direction === "out").sort((a, b) => b.created_at.localeCompare(a.created_at));
  if (mine.some((r) => r.status === "delivered")) return "delivered";
  if (mine.some((r) => r.status === "sent")) return "sent";
  const last = mine[0];
  return !last ? "none" : last.status === "failed" ? "failed" : "ready";
}
