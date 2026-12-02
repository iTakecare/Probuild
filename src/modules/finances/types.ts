/** Lignes des tables du module Finances (colonnes en snake_case, comme la base ; les montants peuvent arriver en chaîne). */
type Id = string;
type N = number | string;

export type ChangeOrderStatus = "requested" | "priced" | "awaiting_approval" | "validated" | "refused" | "executed" | "cancelled";
export interface ChangeOrder {
  id: Id;
  org_id: Id;
  project_id: Id;
  lot_id: Id | null;
  number: string;
  title: string;
  description: string;
  requested_by: Id | null;
  requested_by_role: string | null;
  requested_by_name: string;
  requested_at: string;
  sale_amount: N;
  cost_amount: N;
  vat_rate: N;
  partner_id: Id | null;
  delay_days: number;
  status: ChangeOrderStatus;
  needs_external_approval: boolean;
  validation_request_id: Id | null;
  validated_by: Id | null;
  validated_at: string | null;
  refused_reason: string;
  purchase_order_id: Id | null;
  priced_by: Id | null;
  priced_at: string | null;
  created_at: string;
}

export type InvoiceKind = "deposit" | "progress" | "final" | "credit_note";
export type InvoiceStatus = "draft" | "controlled" | "sent" | "partially_paid" | "paid" | "cancelled";
export interface Invoice {
  id: Id;
  org_id: Id;
  project_id: Id;
  client_partner_id: Id | null;
  number: string;
  kind: InvoiceKind;
  status: InvoiceStatus;
  statement_id: Id | null;
  issue_date: string | null;
  due_date: string | null;
  total_excl: N;
  total_vat: N;
  total_incl: N;
  paid_amount: N;
  reverse_charge: boolean;
  legal_mentions: string;
  structured_communication: string | null;
  controlled_by: Id | null;
  controlled_at: string | null;
  sent_at: string | null;
  peppol_status: "none" | "queued" | "sent" | "delivered" | "failed";
  exported_at: string | null;
  notes: string;
  reminder_count: number;
  last_reminder_at: string | null;
  credits_invoice_id: Id | null;
  created_at: string;
}
export interface InvoiceLine {
  id: Id;
  invoice_id: Id;
  project_id: Id;
  item_id: Id | null;
  lot_id: Id | null;
  change_order_id: Id | null;
  deducts_invoice_id: Id | null;
  label: string;
  unit: string;
  quantity: N;
  unit_price: N;
  progress_pct: N | null;
  vat_rate: N;
  position: number;
}
export interface Payment {
  id: Id;
  project_id: Id;
  invoice_id: Id | null;
  supplier_invoice_id: Id | null;
  direction: "in" | "out";
  paid_on: string;
  amount: N;
  method: string;
  reference: string;
}

export type SupplierInvoiceStatus = "received" | "to_attribute" | "checked" | "approved" | "paid" | "disputed" | "cancelled";
export interface Discrepancy {
  kind: string;
  expected?: number;
  actual?: number;
  note?: string;
}
export interface SupplierInvoice {
  id: Id;
  org_id: Id;
  project_id: Id | null;
  partner_id: Id | null;
  purchase_order_id: Id | null;
  lot_id: Id | null;
  kind: "subcontractor" | "materials" | "other";
  number: string;
  source: string;
  invoice_date: string | null;
  due_date: string | null;
  total_excl: N;
  total_vat: N;
  total_incl: N;
  paid_amount: N;
  reverse_charge: boolean;
  status: SupplierInvoiceStatus;
  discrepancies: Discrepancy[];
  compliance_checked_at: string | null;
  compliance_ok: boolean | null;
  withholding_30bis: boolean;
  approved_at: string | null;
  paid_at: string | null;
  file_path: string | null;
  ubl_path: string | null;
  exported_at: string | null;
  notes: string;
  created_at: string;
}
export interface PurchaseOrder {
  id: Id;
  project_id: Id;
  lot_id: Id | null;
  partner_id: Id;
  change_order_id: Id | null;
  kind: string;
  number: string;
  title: string;
  amount: N;
  status: string;
}
export interface ProjectFinancials {
  project_id: Id;
  org_id: Id;
  quote_total: N;
  change_orders_sale: N;
  budget_cost: N;
  change_orders_cost: N;
  committed_subcontractors: N;
  committed_materials: N;
  committed_labor: N;
  supplier_invoiced: N;
  invoiced_excl: N;
  collected_incl: N;
  invoiced_incl: N;
  overdue_incl: N;
  supplier_paid_incl: N;
  supplier_due_incl: N;
  change_orders_pending_sale: N;
  change_orders_delay_days: number;
  actual_cost: N;
}
export interface LotFinancials {
  lot_id: Id;
  project_id: Id;
  code: string;
  name: string;
  position: number;
  awarded_partner_id: Id | null;
  quote_total: N;
  budget_cost: N;
  change_orders_sale: N;
  change_orders_cost: N;
  committed_subcontractors: N;
  committed_materials: N;
  supplier_invoiced: N;
  progress_value: N;
}
export interface ProgressStatement {
  id: Id;
  project_id: Id;
  number: number;
  period_end: string;
  partner_id: Id | null;
  status: string;
}
export interface ProgressLine {
  statement_id: Id;
  item_id: Id;
  declared_pct: N;
  validated_pct: N | null;
}
export interface AuditRow {
  id: number;
  actor_id: Id | null;
  action: string;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  created_at: string;
}
export interface FinanceSettingsRow {
  org_id: Id;
  accounting: Record<string, unknown>;
  peppol: Record<string, unknown>;
  updated_at: string;
}
export interface AccountingExport {
  id: Id;
  org_id: Id;
  format: "summary_csv" | "entries_csv" | "winbooks" | "winauditor_ubl";
  period_from: string;
  period_to: string;
  sales_count: number;
  purchases_count: number;
  created_by: Id | null;
  created_at: string;
}
