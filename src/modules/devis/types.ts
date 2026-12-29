/** Types des tables du module Devis (colonnes en snake_case, comme dans la base). */
import type { Id } from "@/domain/types";

export interface LibraryItem {
  id: Id;
  org_id: Id;
  code: string;
  cctb_code: string;
  label: string;
  unit: string;
  base_price: number;
  cost_price: number | null;
  vat_rate: number | null;
  trade_id: Id | null;
  category: string;
  spec_description: string;
  spec_materials: string;
  spec_standards: string;
  spec_execution: string;
  spec_included: string;
  spec_excluded: string;
  spec_interfaces: string;
  active: boolean;
}

export type QuoteStatus = "draft" | "sent" | "accepted" | "refused" | "superseded";
export type QuotePresentation = "detail" | "by_lot";
export type QuoteNomenclature = "house" | "cctb";

/** Ligne figée d'un devis : ce que le client reçoit. Jamais de coût ni de marge ici. */
export interface SnapshotLine {
  id: Id;
  parent_id: Id | null;
  kind: "item" | "text" | "option";
  code: string;
  source_ref: string;
  label: string;
  unit: string;
  quantity: number;
  unit_price: number;
  vat_rate: number;
  total: number;
  description: string;
}
export interface SnapshotLot {
  id: Id;
  code: string;
  name: string;
  total: number;
  lines: SnapshotLine[];
}
export interface VatLine {
  rate: number;
  base: number;
  vat: number;
}
export interface QuoteSnapshot {
  taken_at: string;
  project: { code: string; name: string; address: string; postal_code: string; city: string; reverse_charge: boolean };
  client: { name: string; contact_name: string; address: string; postal_code: string; city: string; vat: string; email: string } | null;
  lots: SnapshotLot[];
  options: SnapshotLine[];
  vat: VatLine[];
  total_excl: number;
  total_vat: number;
  total_incl: number;
}

export interface Quote {
  id: Id;
  org_id: Id;
  project_id: Id;
  number: string;
  version: number;
  title: string;
  status: QuoteStatus;
  presentation: QuotePresentation;
  nomenclature: QuoteNomenclature;
  intro: string;
  conditions: string;
  valid_until: string | null;
  total_excl: number;
  total_vat: number;
  total_incl: number;
  snapshot: QuoteSnapshot | null;
  sent_at: string | null;
  accepted_at: string | null;
  accepted_by_name: string;
  refused_reason: string;
  created_at: string;
}

/** Ligne lue dans un métré ou un cahier des charges importé. */
export interface ImportRow {
  ref: string;
  label: string;
  unit: string;
  quantity: number | null;
  unit_price: number | null;
  description: string;
  lot: string;
  issues: string[];
  library_item_id: Id | null;
  /** Ligne écartée par l'utilisateur */
  skip?: boolean;
  /**
   * D'où vient `unit_price` quand ce n'est pas le fichier importé : « estimate » = proposé par l'assistant, à vérifier
   * (n'entre dans le devis que retenu ou corrigé) ; « said » = dit dans les notes ; « manual » = saisi dans l'aperçu.
   */
  price_source?: "estimate" | "said" | "manual";
  /** Poste rédigé par l'assistant depuis des notes de visite */
  drafted?: boolean;
  /** Poste que les notes ne citent pas, proposé par l'assistant : décoché tant que l'utilisateur ne le reprend pas */
  suggested?: boolean;
}

export interface QuoteImport {
  id: Id;
  org_id: Id;
  project_id: Id;
  document_id: Id | null;
  file_name: string;
  status: "uploaded" | "parsed" | "validated" | "cancelled";
  rows: ImportRow[];
  created_at: string;
  validated_at: string | null;
}

export interface VatRate {
  rate: number;
  label: string;
}
