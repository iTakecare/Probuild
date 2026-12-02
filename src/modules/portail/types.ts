/** Types du module Portail et échanges (colonnes en snake_case, comme dans la base). */
import type { Id, ProjectRole } from "@/domain/types";

export interface Message {
  id: Id;
  project_id: Id;
  lot_id: Id | null;
  /** general | client_questions | internal | direct (fil privé avec un intervenant, member_id renseigné) */
  thread: string;
  member_id: Id | null;
  author_id: Id | null;
  author_member_id: Id | null;
  author_name: string;
  body: string;
  created_at: string;
}

export interface ValidationOption {
  key: string;
  label: string;
  description?: string;
  price_delta?: number | null;
  delay_days?: number | null;
}

export const VALIDATION_KINDS = ["plan", "quote", "change_order", "finish", "date", "other"] as const;
export type ValidationStatus = "draft" | "pending" | "approved" | "refused" | "expired" | "applied" | "cancelled";

export interface ValidationRequest {
  id: Id;
  project_id: Id;
  kind: string;
  title: string;
  description: string;
  options: ValidationOption[];
  /** Renseigné quand la demande appartient à un autre écran (avenant, devis…) qui en tient le cycle de vie. */
  target_type?: string | null;
  target_version: number;
  required_roles?: ProjectRole[];
  due_date: string | null;
  status: ValidationStatus;
  chosen_option: string | null;
  created_at: string;
  closed_at?: string | null;
}

export interface ValidationResponse {
  id: Id;
  request_id: Id;
  member_id?: Id | null;
  role?: string;
  responder_name: string;
  decision: "approved" | "refused";
  chosen_option: string | null;
  reason: string;
  target_version: number;
  responded_at: string;
  via?: "account" | "token" | "staff";
}

export interface MinutesAttendee {
  name: string;
  company?: string;
  present?: boolean;
}
export interface MinutesAction {
  text: string;
  assignee_member_id?: Id | null;
  assignee_name?: string;
  assignee?: string;
  due_date?: string | null;
  task_id?: Id | null;
}
export interface MeetingMinutes {
  id: Id;
  project_id: Id;
  number: number;
  meeting_date: string;
  attendees: MinutesAttendee[];
  decisions: { text: string }[];
  actions: MinutesAction[];
  status?: "draft" | "published";
}

export interface FinishOption {
  id: Id;
  choice_id?: Id;
  label: string;
  description: string;
  photo_path: string | null;
  is_included: boolean;
  price_delta: number | string | null;
  position?: number;
}
export interface FinishChoice {
  id: Id;
  project_id: Id;
  title: string;
  description: string;
  deadline: string | null;
  status: "draft" | "published" | "chosen" | "confirmed" | "cancelled";
  chosen_option_id: Id | null;
  chosen_at: string | null;
  chosen_by_name?: string | null;
  position: number;
  /** Présent dans la vue portal_finish_choices */
  options?: FinishOption[];
}

export interface Notification {
  id: Id;
  project_id: Id | null;
  kind: string;
  title: string;
  body: string;
  href: string | null;
  read_at: string | null;
  created_at: string;
}

export const validationTone = (s: string) => (s === "approved" || s === "applied" ? "ok" : s === "refused" ? "bad" : s === "pending" ? "warn" : "neutral") as "ok" | "bad" | "warn" | "neutral";
export const choiceTone = (s: string) => (s === "confirmed" ? "ok" : s === "chosen" ? "info" : s === "published" ? "warn" : "neutral") as "ok" | "info" | "warn" | "neutral";
