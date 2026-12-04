/** Types des tables du module Consultations (colonnes en snake_case, comme dans la base). */
import type { Id } from "@/domain/types";

export type TenderStatus = "draft" | "sent" | "closed" | "awarded" | "cancelled";
export const TENDER_STATUSES: TenderStatus[] = ["draft", "sent", "closed", "awarded", "cancelled"];

export interface Tender {
  id: Id;
  org_id: Id;
  project_id: Id;
  lot_id: Id | null;
  number: string;
  title: string;
  description: string;
  origin: "visit" | "document" | "reassign";
  status: TenderStatus;
  deadline: string | null;
  reminder_every_days: number;
  public_qa: boolean;
  partial_allowed: boolean;
  clauses_acceptance_required: boolean;
  target_margin_pct: number | null;
  sent_at: string | null;
  awarded_offer_id: Id | null;
  awarded_at: string | null;
  /** Dernière annulation d'attribution (la consultation a été rouverte). */
  reopened_at: string | null;
  reopened_reason: string;
  created_at: string;
}

export interface TenderItem {
  id: Id;
  org_id: Id;
  project_id: Id;
  tender_id: Id;
  item_id: Id | null;
  code: string;
  label: string;
  unit: string;
  quantity: number;
  description: string;
  position: number;
  /** Coût budgété du poste juste avant l'attribution (l'attribution peut remplacer le coût du devis). */
  budget_cost_before: number | null;
}

export type InvitationStatus = "draft" | "invited" | "viewed" | "declined" | "submitted" | "awarded" | "not_retained";

export interface TenderInvitation {
  id: Id;
  org_id: Id;
  project_id: Id;
  tender_id: Id;
  partner_id: Id;
  access_token_id: Id | null;
  status: InvitationStatus;
  sent_at: string | null;
  viewed_at: string | null;
  declined_reason: string;
  clauses_accepted_at: string | null;
  clauses_accepted_by: string;
  last_reminder_at: string | null;
  reminder_count: number;
  not_retained_notified_at: string | null;
  /** Date à laquelle le sous-traitant retenu a été prévenu. */
  awarded_notified_at: string | null;
  created_at: string;
}

export type OfferStatus = "submitted" | "late" | "change_requested" | "replaced" | "accepted" | "rejected";

export interface TenderOffer {
  id: Id;
  org_id: Id;
  project_id: Id;
  tender_id: Id;
  invitation_id: Id;
  partner_id: Id;
  version: number;
  status: OfferStatus;
  is_late: boolean;
  is_partial: boolean;
  submitted_at: string;
  submitted_by_name: string;
  lead_time_days: number | null;
  available_from: string | null;
  availability_note: string;
  global_discount: number;
  comment: string;
  total: number;
  replaces_offer_id: Id | null;
  decided_at: string | null;
}

export interface TenderOfferItem {
  id: Id;
  offer_id: Id;
  tender_item_id: Id;
  unit_price: number | null;
  not_quoted: boolean;
  remark: string;
  quantity_issue: string;
  variant_label: string;
  variant_unit_price: number | null;
}

export interface TenderQuestion {
  id: Id;
  tender_id: Id;
  invitation_id: Id | null;
  tender_item_id: Id | null;
  question: string;
  asked_at: string;
  answer: string;
  answered_at: string | null;
}

export interface Clause {
  id: Id;
  org_id: Id;
  category: string;
  title: string;
  body: string;
  active: boolean;
  position: number;
}

export interface InterfaceTask {
  id: Id;
  org_id: Id;
  project_id: Id | null;
  label: string;
  trade_ids: Id[];
  responsible: "trades" | "general_contractor" | "each_subcontractor";
  note: string;
  position: number;
}

export interface PurchaseOrder {
  id: Id;
  org_id: Id;
  project_id: Id;
  lot_id: Id | null;
  partner_id: Id;
  tender_offer_id: Id | null;
  kind: "subcontract" | "materials" | "complementary";
  number: string;
  title: string;
  amount: number;
  status: "draft" | "sent" | "accepted" | "cancelled";
  sent_at: string | null;
  created_at: string;
}

export interface PurchaseOrderItem {
  id: Id;
  purchase_order_id: Id;
  item_id: Id | null;
  label: string;
  unit: string;
  quantity: number;
  unit_price: number;
  position: number;
}

export interface PartnerDocument {
  id: Id;
  org_id: Id;
  partner_id: Id;
  kind: string;
  label: string;
  file_path: string | null;
  issued_at: string | null;
  expires_at: string | null;
  status: "requested" | "submitted" | "validated" | "refused" | "expired";
  validated_at: string | null;
  note: string;
  created_at: string;
}

export interface DocumentRequirement {
  id: Id;
  org_id: Id;
  project_id: Id;
  partner_id: Id;
  kind: string;
  label: string;
  status: "requested" | "submitted" | "validated" | "waived";
  partner_document_id: Id | null;
  requested_at: string;
  waived_at: string | null;
  waiver_reason: string;
}

/** Documents proposés à la liste à cocher (§ 5.4). Les libellés sont dans fr.ts : consultations.docKinds.<clé>. */
export const DOCUMENT_KINDS = ["onss_30bis", "fiscal_30bis", "rc_pro", "decennale", "acces_profession", "bce", "vca", "other"] as const;

/** Ce que rend token_consultations_get au sous-traitant, par son lien. */
export interface TokenTender {
  tender: {
    title: string;
    number: string;
    description: string;
    deadline: string | null;
    open: boolean;
    cancelled: boolean;
    late_now: boolean;
    partial_allowed: boolean;
    public_qa: boolean;
    clauses_acceptance_required: boolean;
  };
  lot: { code: string; name: string } | null;
  items: { id: Id; code: string; label: string; unit: string; quantity: number; description: string }[];
  clauses: { category: string; title: string; body: string }[];
  interfaces: { label: string; responsible: InterfaceTask["responsible"]; note: string; trades: string[]; mine: boolean }[];
  invitation: { status: InvitationStatus; clauses_accepted_at: string | null; clauses_accepted_by: string; declined_reason: string };
  offer: (Pick<TenderOffer, "version" | "status" | "is_late" | "is_partial" | "submitted_at" | "submitted_by_name" | "lead_time_days" | "available_from" | "availability_note" | "global_discount" | "comment" | "total"> & {
    items: Pick<TenderOfferItem, "tender_item_id" | "unit_price" | "not_quoted" | "remark" | "quantity_issue" | "variant_label" | "variant_unit_price">[];
  }) | null;
  change_request: { version: number; submitted_at: string; total: number } | null;
  questions: { id: Id; question: string; asked_at: string; answer: string; answered_at: string | null; tender_item_id: Id | null; mine: boolean }[];
}
