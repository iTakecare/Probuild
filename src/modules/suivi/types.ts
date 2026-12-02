/** Types des tables du module Suivi (miroir de supabase/migrations/20261202014000_planning_suivi.sql). */
import type { Id } from "@/domain/types";

export interface Photo {
  id: Id;
  project_id: Id;
  title: string;
  comment: string;
  file_path: string;
  mime_type: string;
  taken_at: string | null;
  latitude: number | null;
  longitude: number | null;
  room: string;
  ref_type: string | null;
  ref_id: Id | null;
  created_at: string;
}
/** Objets auxquels une photo se rattache (documents.ref_type) */
export type PhotoRef = "journal_entry" | "reserve" | "reserve_fix" | "checklist_run";

export interface Attendee {
  name: string;
  company: string;
}
export type JournalStatus = "draft" | "submitted" | "validated" | "rejected";
export interface JournalEntry {
  id: Id;
  org_id: Id;
  project_id: Id;
  lot_id: Id | null;
  entry_date: string;
  body: string;
  weather: string;
  attendees: Attendee[];
  source: "app" | "whatsapp" | "import";
  status: JournalStatus;
  author_id: Id | null;
  author_name: string;
  validated_by: Id | null;
  validated_at: string | null;
  created_at: string;
}

export type StatementStatus = "draft" | "declared" | "validated" | "controlled" | "invoiced" | "rejected";
export interface ProgressStatement {
  id: Id;
  org_id: Id;
  project_id: Id;
  number: number;
  period_end: string;
  partner_id: Id | null;
  status: StatementStatus;
  declared_by: Id | null;
  declared_by_name: string;
  validated_by: Id | null;
  validated_at: string | null;
  controlled_by: Id | null;
  controlled_at: string | null;
  note: string;
  created_at: string;
}
export interface ProgressLine {
  id: Id;
  project_id: Id;
  statement_id: Id;
  item_id: Id;
  previous_pct: number;
  declared_pct: number;
  validated_pct: number | null;
  note: string;
}

export type ReserveStatus = "open" | "assigned" | "fixed" | "lifted" | "rejected" | "cancelled";
export type Severity = "minor" | "normal" | "blocking";
export interface Reserve {
  id: Id;
  org_id: Id;
  project_id: Id;
  lot_id: Id | null;
  item_id: Id | null;
  reception_id: Id | null;
  number: number;
  title: string;
  description: string;
  room: string;
  severity: Severity;
  assigned_partner_id: Id | null;
  assigned_member_id: Id | null;
  due_date: string | null;
  status: ReserveStatus;
  detected_by: Id | null;
  detected_by_name: string;
  fixed_at: string | null;
  fixed_note: string;
  lifted_by: Id | null;
  lifted_at: string | null;
  created_at: string;
}

export type ReceptionKind = "subcontract" | "client_provisional" | "client_final";
export type ReceptionStatus = "draft" | "to_sign" | "signed" | "refused";
export interface Signature {
  role: "contractor" | "subcontractor" | "client" | "architect";
  name: string;
  signed_at: string;
  method: "on_site" | "account";
  member_id?: Id | null;
}
export interface Reception {
  id: Id;
  org_id: Id;
  project_id: Id;
  kind: ReceptionKind;
  scope: "project" | "lot" | "item" | "statement";
  lot_id: Id | null;
  item_id: Id | null;
  statement_id: Id | null;
  partner_id: Id | null;
  reception_date: string;
  status: ReceptionStatus;
  signatures: Signature[];
  with_architect: boolean;
  remarks: string;
  pv_path: string | null;
  final_due_date: string | null;
  created_at: string;
}

export interface ChecklistItem {
  label: string;
  photo_required: boolean;
  peb?: boolean;
}
export interface ChecklistTemplate {
  id: Id;
  org_id: Id;
  trade_id: Id | null;
  name: string;
  stage: string;
  items: ChecklistItem[];
  active: boolean;
}
export interface ChecklistAnswer extends ChecklistItem {
  done: boolean;
  document_id?: Id | null;
  done_by?: string;
  done_at?: string | null;
  note?: string;
}
export interface ChecklistRun {
  id: Id;
  org_id: Id;
  project_id: Id;
  template_id: Id | null;
  lot_id: Id | null;
  task_id: Id | null;
  name: string;
  answers: ChecklistAnswer[];
  status: "open" | "complete" | "waived";
  completed_at: string | null;
  waived_by: Id | null;
  waived_at: string | null;
  waiver_reason: string;
  created_at: string;
}

export interface Attendance {
  id: Id;
  org_id: Id;
  project_id: Id;
  user_id: Id | null;
  partner_id: Id | null;
  worker_name: string;
  item_id: Id | null;
  check_in: string;
  check_out: string | null;
  method: "qr" | "manual" | "import";
  hourly_cost: number | null;
  note: string;
  /** Entreprise donnée par une personne sans compte (pointage par QR) */
  company_name: string;
  /** Distance au chantier à l'arrivée et au départ, en mètres (si la personne a partagé sa position et que le chantier a la sienne) */
  distance_m: number | null;
  out_distance_m: number | null;
  latitude: number | null;
  longitude: number | null;
  /** Pointé sans réseau : l'heure vient de l'appareil et a été transmise plus tard */
  offline: boolean;
}
