/** Types des tables du module Documents (colonnes en snake_case, comme dans la base). */
import type { Id, ProjectRole } from "@/domain/types";

export const DOC_CATEGORIES = ["photo", "plan", "contract", "spec", "quote_source", "invoice", "compliance", "report", "technical_sheet", "warranty", "attestation", "peb", "pv", "video", "other"] as const;
export type DocCategory = (typeof DOC_CATEGORIES)[number];

export interface DocumentRow {
  id: Id;
  org_id: Id;
  project_id: Id | null;
  lot_id: Id | null;
  item_id: Id | null;
  partner_id: Id | null;
  category: string;
  title: string;
  comment: string;
  file_path: string;
  mime_type: string;
  size_bytes: number | null;
  taken_at: string | null;
  room: string;
  ref_type: string | null;
  ref_id: Id | null;
  visible_to: ProjectRole[];
  client_visible: boolean;
  uploaded_by: Id | null;
  created_at: string;
}

export interface Plan {
  id: Id;
  org_id: Id;
  project_id: Id;
  lot_id: Id | null;
  title: string;
  discipline: string;
  visible_to: ProjectRole[];
  created_at: string;
}

export interface PlanVersion {
  id: Id;
  project_id: Id;
  plan_id: Id;
  index_label: string;
  file_path: string;
  format: string;
  version_date: string;
  author: string;
  status: "draft" | "current" | "superseded";
  published_by: Id | null;
  created_at: string;
}

export const ANNOTATION_KINDS = ["question", "reserve", "task", "note"] as const;
export type AnnotationKind = (typeof ANNOTATION_KINDS)[number];

export interface PlanAnnotation {
  id: Id;
  project_id: Id;
  plan_version_id: Id;
  number: number | null;
  page: number;
  x: number;
  y: number;
  kind: string;
  body: string;
  answer: string;
  status: "open" | "answered" | "closed";
  lot_id: Id | null;
  assigned_member_id?: Id | null;
  created_at: string;
  closed_at: string | null;
}

export interface PlanVersionView {
  id: Id;
  plan_version_id: Id;
  user_id: Id;
  viewer_name: string;
  viewer_role: string;
  first_seen_at: string;
  last_seen_at: string;
}

export const HANDOVER_CATEGORIES = ["diu", "attestation", "technical_sheet", "warranty", "peb", "plan", "other"] as const;
export const HANDOVER_STATUSES = ["missing", "to_validate", "validated", "released"] as const;
export type HandoverStatus = (typeof HANDOVER_STATUSES)[number];

export interface HandoverItem {
  id: Id;
  project_id: Id;
  category: (typeof HANDOVER_CATEGORIES)[number];
  title: string;
  document_id: Id | null;
  lot_id: Id | null;
  contributor_member_id: Id | null;
  status: HandoverStatus;
  validated_at: string | null;
  released_at: string | null;
  position: number;
}

/** Rôles de chantier à qui un document ou un plan peut être ouvert. */
export const SHARE_ROLES: ProjectRole[] = ["client", "architect", "project_manager", "subcontractor", "coordinator", "engineer", "peb_certifier", "surveyor"];

export const isImage = (mime: string, path: string) => mime.startsWith("image/") || /\.(png|jpe?g|webp|gif)$/i.test(path);
export const isPdf = (mime: string, path: string) => mime === "application/pdf" || /\.pdf$/i.test(path);
