/** Types des tables du module Planning (miroir de supabase/migrations/20261202014000_planning_suivi.sql). */
import type { Id } from "@/domain/types";
import type { Shift, TemplateTask } from "./calc";

export type TaskStatus = "planned" | "in_progress" | "done" | "cancelled";
export type ConfirmationStatus = "none" | "pending" | "confirmed" | "refused";

export interface Phase {
  id: Id;
  org_id: Id;
  project_id: Id;
  name: string;
  position: number;
}

export interface ScheduleTask {
  id: Id;
  org_id: Id;
  project_id: Id;
  lot_id: Id | null;
  item_id: Id | null;
  phase_id: Id | null;
  name: string;
  start_date: string;
  end_date: string;
  duration_days: number;
  assigned_partner_id: Id | null;
  assigned_member_id: Id | null;
  is_milestone: boolean;
  milestone_kind: string | null;
  status: TaskStatus;
  progress_pct: number;
  confirmation_status: ConfirmationStatus;
  confirmation_due: string | null;
  confirmed_at: string | null;
  confirmed_by_name: string;
  checklist_required: boolean;
  color: string | null;
  position: number;
}

export interface ScheduleDependency {
  task_id: Id;
  depends_on_id: Id;
  org_id: Id;
  project_id: Id;
  lag_days: number;
}

export type ChangeKind = "delay" | "date_proposal" | "replanning" | "refusal";
export type ChangeStatus = "proposed" | "validated" | "adjusted" | "refused" | "cancelled";

export interface ScheduleChange {
  id: Id;
  org_id: Id;
  project_id: Id;
  task_id: Id;
  kind: ChangeKind;
  reason: string;
  requested_by: Id | null;
  requested_by_name: string;
  old_start: string | null;
  old_end: string | null;
  new_start: string | null;
  new_end: string | null;
  impact: Shift[];
  old_project_end: string | null;
  new_project_end: string | null;
  status: ChangeStatus;
  decided_by: Id | null;
  decided_by_kind: "user" | "agent";
  decided_at: string | null;
  decision_note: string;
  created_at: string;
}

export interface PartnerUnavailability {
  id: Id;
  org_id: Id;
  partner_id: Id;
  date_from: string;
  date_to: string;
  source: "declared" | "own_projects";
}

export interface ScheduleTemplate {
  id: Id;
  org_id: Id;
  name: string;
  tasks: TemplateTask[];
  created_at: string;
}

export type TaskDraft = Partial<ScheduleTask> & { project_id: Id; name: string; start_date: string; end_date: string };
