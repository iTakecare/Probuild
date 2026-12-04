/**
 * Contrat de domaine du socle (miroir des tables de supabase/migrations/2026120201*_socle_*.sql).
 * Les types propres à un module vivent dans src/modules/<module>/types.ts.
 * Les colonnes sont en snake_case, comme dans la base : aucune couche de conversion.
 */
export type Id = string;

export type OrgKind = "general" | "subcontractor" | "architect" | "engineering" | "client" | "other";
/** Rôles internes d'une entreprise (§ 2.2, 2.7) */
export type OrgRole = "admin" | "works_manager" | "site_manager" | "accountant" | "worker" | "overlane";
export const STAFF_ROLES: OrgRole[] = ["admin", "works_manager", "site_manager", "accountant"];

export interface Organization {
  id: Id;
  name: string;
  slug: string;
  short_name: string;
  kind: OrgKind;
  legal_form: string;
  vat: string;
  address: string;
  postal_code: string;
  city: string;
  country: string;
  phone: string;
  email: string;
  iban: string;
  bic: string;
  website: string;
  logo_path: string | null;
  locale: string;
  currency: string;
  settings: Record<string, unknown>;
  is_demo: boolean;
}

export interface Profile {
  id: Id;
  email: string;
  full_name: string;
  phone: string;
  locale: string;
}

export interface Membership {
  id: Id;
  user_id: Id;
  org_id: Id;
  role: OrgRole;
  job_title: string;
  hourly_cost: number | null;
  active: boolean;
}

export interface Trade {
  id: Id;
  org_id: Id | null;
  key: string;
  label: string;
  position: number;
}

export type PartnerKind = "subcontractor" | "client" | "architect" | "engineering" | "supplier" | "coordinator" | "agent" | "other";
export const PARTNER_KINDS: PartnerKind[] = ["client", "subcontractor", "architect", "engineering", "supplier", "coordinator", "agent", "other"];

export interface Partner {
  id: Id;
  org_id: Id;
  kind: PartnerKind;
  is_company: boolean;
  name: string;
  contact_name: string;
  vat: string;
  email: string;
  phone: string;
  address: string;
  postal_code: string;
  city: string;
  country: string;
  iban: string;
  peppol_id: string;
  is_general: boolean;
  linked_org_id: Id | null;
  status: "active" | "pending" | "archived";
  notes: string;
}

export type ProjectStatus = "lead" | "quote" | "planned" | "active" | "paused" | "reception" | "closed" | "cancelled";
export const PROJECT_STATUSES: ProjectStatus[] = ["lead", "quote", "planned", "active", "paused", "reception", "closed", "cancelled"];
export const OPEN_STATUSES: ProjectStatus[] = ["planned", "active", "paused", "reception"];

export interface Project {
  id: Id;
  org_id: Id;
  code: string;
  name: string;
  description: string;
  status: ProjectStatus;
  detail_level: "simple" | "full";
  modules: Record<string, boolean>;
  client_partner_id: Id | null;
  address: string;
  postal_code: string;
  city: string;
  country: string;
  region_id: Id | null;
  work_type_id: Id | null;
  surcharge_access_pct: number;
  surcharge_urgency_pct: number;
  minimum_fee: number;
  manager_user_id: Id | null;
  start_date: string | null;
  planned_end_date: string | null;
  contractual_end_date: string | null;
  actual_end_date: string | null;
  confirm_delay_days: number;
  validation_delay_days: number;
  default_vat_rate: number;
  reverse_charge: boolean;
  loge_org_slug: string | null;
  loge_property_id: string | null;
  loge_property_label: string | null;
  source: string;
  created_at: string;
  updated_at: string;
}

export interface ProjectTotals {
  project_id: Id;
  org_id: Id;
  sale_total: number;
  cost_total: number;
  lot_count: number;
  item_count: number;
}

/** Rôles par chantier (§ 2.1) */
export type ProjectRole =
  | "general_contractor"
  | "client"
  | "architect"
  | "project_manager"
  | "subcontractor"
  | "coordinator"
  | "engineer"
  | "peb_certifier"
  | "surveyor"
  | "real_estate_agent";
export const PROJECT_ROLES: ProjectRole[] = ["client", "architect", "project_manager", "subcontractor", "coordinator", "engineer", "peb_certifier", "surveyor", "real_estate_agent", "general_contractor"];

export interface ProjectMember {
  id: Id;
  org_id: Id;
  project_id: Id;
  role: ProjectRole;
  partner_id: Id | null;
  user_id: Id | null;
  member_org_id: Id | null;
  display_name: string;
  email: string;
  phone: string;
  trade_id: Id | null;
  /** 1 anonyme (métier), 2 nommé (entreprise), 3 contact (nom, e-mail, téléphone) : § 2.4 */
  visibility_level: 1 | 2 | 3;
  permissions: Record<string, boolean>;
  status: "invited" | "active" | "removed";
  /** « award » : entré dans l'équipe par l'attribution d'un lot. */
  source: string;
}

export interface PriceRegion {
  id: Id;
  org_id: Id;
  name: string;
  coefficient: number;
  position: number;
}
export type PriceWorkType = PriceRegion;

export interface Lot {
  id: Id;
  org_id: Id;
  project_id: Id;
  code: string;
  name: string;
  trade_id: Id | null;
  position: number;
  awarded_partner_id: Id | null;
}

/** Ligne de métré : nombre × dimensions renseignées (longueur, largeur, hauteur), comptée en plus ou en moins (une baie). */
export interface MeasureRow {
  label: string;
  count: number | null;
  a: number | null;
  b: number | null;
  c: number | null;
  minus: boolean;
}
export interface ItemMeasure {
  rows: MeasureRow[];
}

/** Intitulé complet d'un poste, tel qu'il se lit hors de l'éditeur : « Cloison double (ch2) ». */
export const itemTitle = (i: { label: string; location?: string | null }) => (i.location && i.location.trim() ? `${i.label} (${i.location.trim()})` : i.label);

/** Poste (ou sous-poste quand parent_id est renseigné) : structure vivante du chantier */
export interface Item {
  id: Id;
  org_id: Id;
  project_id: Id;
  lot_id: Id;
  parent_id: Id | null;
  kind: "item" | "text" | "option";
  code: string;
  source_ref: string;
  label: string;
  /** Emplacement dans le chantier (« ch2 », « WC »), affiché après l'intitulé. */
  location: string;
  /** Détail du métré qui donne la quantité (null : quantité saisie directement). */
  measure: ItemMeasure | null;
  unit: string;
  quantity: number;
  unit_price: number;
  cost_price: number | null;
  vat_rate: number | null;
  trade_id: Id | null;
  origin: "library" | "architect" | "free" | "ai";
  library_item_id: Id | null;
  change_order_id: Id | null;
  spec_description: string;
  spec_materials: string;
  spec_standards: string;
  spec_execution: string;
  spec_included: string;
  spec_excluded: string;
  spec_interfaces: string;
  progress_pct: number;
  position: number;
}

export interface Task {
  id: Id;
  org_id: Id;
  project_id: Id | null;
  title: string;
  detail: string;
  assignee_id: Id | null;
  due_date: string | null;
  priority: "low" | "normal" | "high" | "critical";
  status: "open" | "done" | "cancelled";
  origin: string;
  created_at: string;
}
