/** Requêtes du module Finances (React Query). Clés de cache : [table, portée…]. */
import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { run } from "@/lib/db";
import type { DraftLine } from "./calc";
import type { PeppolTransmission } from "./peppol";
import type { AccountingExport, AuditRow, ChangeOrder, FinanceSettingsRow, Invoice, InvoiceLine, LotFinancials, Payment, ProgressLine, ProgressStatement, ProjectFinancials, PurchaseOrder, SupplierInvoice } from "./types";

const TABLES = new Set(["project_financials", "project_lot_financials", "change_orders", "invoices", "invoice_lines", "payments", "supplier_invoices", "purchase_orders", "audit_log", "project", "projects", "peppol_transmissions", "accounting_exports", "finance_settings"]);
/** Une écriture financière touche plusieurs vues : on rafraîchit tout ce qui en dépend. */
export const refreshFinances = (qc: QueryClient) => qc.invalidateQueries({ predicate: (q) => TABLES.has(String(q.queryKey[0])) });

function useWrite<V, R = unknown>(fn: (v: V) => Promise<R>) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: () => refreshFinances(qc) });
}

// ----- Vue financière -----
export const useProjectFinancials = (projectId: string) =>
  useQuery({ queryKey: ["project_financials", "project", projectId], queryFn: () => run<ProjectFinancials | null>(supabase.from("project_financials").select("*").eq("project_id", projectId).maybeSingle()) });
export const useOrgFinancials = (orgId: string) =>
  useQuery({ queryKey: ["project_financials", "org", orgId], queryFn: () => run<ProjectFinancials[]>(supabase.from("project_financials").select("*").eq("org_id", orgId)) });
export const useLotFinancials = (projectId: string) =>
  useQuery({ queryKey: ["project_lot_financials", projectId], queryFn: () => run<LotFinancials[]>(supabase.from("project_lot_financials").select("*").eq("project_id", projectId).order("position")) });

// ----- Avenants -----
export const useChangeOrders = (projectId: string) =>
  useQuery({ queryKey: ["change_orders", projectId], queryFn: () => run<ChangeOrder[]>(supabase.from("change_orders").select("*").eq("project_id", projectId).order("created_at")) });
export const useSaveChangeOrder = () =>
  useWrite(({ id, ...row }: Partial<ChangeOrder> & { project_id: string }) =>
    id ? run(supabase.from("change_orders").update(row).eq("id", id).select().single()) : run(supabase.from("change_orders").insert(row).select().single()),
  );
export const useDeleteChangeOrder = () => useWrite((id: string) => run(supabase.from("change_orders").delete().eq("id", id).select()));
export const useSubmitChangeOrder = () => useWrite(({ id, roles }: { id: string; roles: string[] }) => run(supabase.rpc("finances_submit_change_order", { p_change_order: id, p_roles: roles })));
export const useDecideChangeOrder = () =>
  useWrite(({ id, decision, reason }: { id: string; decision: "validate" | "refuse" | "execute" | "cancel" | "withdraw"; reason?: string }) =>
    run(supabase.rpc("finances_decide_change_order", { p_change_order: id, p_decision: decision, p_reason: reason ?? "" })),
  );
export const useAudit = (targetType: string, targetId: string | null) =>
  useQuery({
    queryKey: ["audit_log", targetType, targetId],
    enabled: !!targetId,
    queryFn: () => run<AuditRow[]>(supabase.from("audit_log").select("id, actor_id, action, before, after, created_at").eq("target_type", targetType).eq("target_id", targetId!).order("created_at", { ascending: false }).limit(30)),
  });

// ----- Factures client -----
export const useInvoices = (projectId: string, enabled = true) =>
  useQuery({ queryKey: ["invoices", "project", projectId], enabled, queryFn: () => run<Invoice[]>(supabase.from("invoices").select("*").eq("project_id", projectId).order("created_at")) });
export const useOrgInvoices = (orgId: string, enabled = true) =>
  useQuery({ queryKey: ["invoices", "org", orgId], enabled, queryFn: () => run<Invoice[]>(supabase.from("invoices").select("*").eq("org_id", orgId).order("created_at", { ascending: false })) });
/** Toutes les lignes facturées d'un chantier : sert à savoir ce qui est déjà facturé (postes, avenants, acomptes déduits). */
export const useProjectInvoiceLines = (projectId: string, enabled = true) =>
  useQuery({ queryKey: ["invoice_lines", "project", projectId], enabled, queryFn: () => run<InvoiceLine[]>(supabase.from("invoice_lines").select("*").eq("project_id", projectId).order("position")) });
export const useOrgInvoiceLines = (orgId: string, enabled = true) =>
  useQuery({ queryKey: ["invoice_lines", "org", orgId], enabled, queryFn: () => run<InvoiceLine[]>(supabase.from("invoice_lines").select("*").eq("org_id", orgId).order("position")) });

const lineRow = (invoice: { id: string; project_id: string }, l: DraftLine, i: number) => ({ ...l, invoice_id: invoice.id, project_id: invoice.project_id, position: i });

export const useCreateInvoice = () =>
  useWrite(async ({ header, lines }: { header: Partial<Invoice> & { project_id: string }; lines: DraftLine[] }) => {
    const inv = await run<Invoice>(supabase.from("invoices").insert(header).select().single());
    if (lines.length) {
      try {
        await run(supabase.from("invoice_lines").insert(lines.map((l, i) => lineRow(inv, l, i))).select("id"));
      } catch (e) {
        // Pas de brouillon vide laissé derrière une erreur de lignes.
        await supabase.from("invoices").delete().eq("id", inv.id);
        throw e;
      }
    }
    return inv;
  });
export const useSaveInvoice = () => useWrite(({ id, ...row }: Partial<Invoice> & { id: string }) => run(supabase.from("invoices").update(row).eq("id", id).select().single()));
export const useReplaceLines = () =>
  useWrite(async ({ invoice, lines }: { invoice: Invoice; lines: DraftLine[] }) => {
    await run(supabase.from("invoice_lines").delete().eq("invoice_id", invoice.id).select("id"));
    if (lines.length) await run(supabase.from("invoice_lines").insert(lines.map((l, i) => lineRow(invoice, l, i))).select("id"));
  });
export const useDeleteInvoice = () => useWrite((id: string) => run(supabase.from("invoices").delete().eq("id", id).select("id")));
export const useIssueInvoice = () => useWrite(({ id, date }: { id: string; date: string }) => run<Invoice>(supabase.rpc("finances_issue_invoice", { p_invoice: id, p_issue_date: date })));
export const useCreditInvoice = () => useWrite(({ id, reason }: { id: string; reason: string }) => run<Invoice>(supabase.rpc("finances_credit_invoice", { p_invoice: id, p_reason: reason })));
export const useLogReminder = () => useWrite((id: string) => run<Invoice>(supabase.rpc("finances_log_reminder", { p_invoice: id })));

// ----- Paiements -----
export const usePayments = (projectId: string, enabled = true) =>
  useQuery({ queryKey: ["payments", projectId], enabled, queryFn: () => run<Payment[]>(supabase.from("payments").select("*").eq("project_id", projectId).order("paid_on")) });
export const useAddPayment = () => useWrite((row: Partial<Payment> & { project_id: string }) => run(supabase.from("payments").insert(row).select().single()));
export const useDeletePayment = () => useWrite((id: string) => run(supabase.from("payments").delete().eq("id", id).select("id")));

// ----- États d'avancement (écrits par le module Suivi : lecture seule ici) -----
export const useStatements = (projectId: string, enabled = true) =>
  useQuery({
    queryKey: ["progress_statements", "billable", projectId],
    enabled,
    queryFn: () => run<ProgressStatement[]>(supabase.from("progress_statements").select("id, project_id, number, period_end, partner_id, status").eq("project_id", projectId).is("partner_id", null).in("status", ["validated", "controlled", "invoiced"]).order("number")),
  });
export const useStatementLines = (statementId: string | null) =>
  useQuery({ queryKey: ["progress_lines", statementId], enabled: !!statementId, queryFn: () => run<ProgressLine[]>(supabase.from("progress_lines").select("statement_id, item_id, declared_pct, validated_pct").eq("statement_id", statementId!)) });

// ----- Factures reçues -----
export const useSupplierInvoices = (projectId: string) =>
  useQuery({ queryKey: ["supplier_invoices", "project", projectId], queryFn: () => run<SupplierInvoice[]>(supabase.from("supplier_invoices").select("*").eq("project_id", projectId).order("created_at")) });
export const useOrgSupplierInvoices = (orgId: string) =>
  useQuery({ queryKey: ["supplier_invoices", "org", orgId], queryFn: () => run<SupplierInvoice[]>(supabase.from("supplier_invoices").select("*").eq("org_id", orgId).order("created_at", { ascending: false })) });
export const useSaveSupplierInvoice = () =>
  useWrite(({ id, ...row }: Partial<SupplierInvoice> & { org_id: string }) =>
    id ? run(supabase.from("supplier_invoices").update(row).eq("id", id).select().single()) : run(supabase.from("supplier_invoices").insert(row).select().single()),
  );
export const useDeleteSupplierInvoice = () => useWrite((id: string) => run(supabase.from("supplier_invoices").delete().eq("id", id).select("id")));
export const useCheckSupplierInvoice = () => useWrite((id: string) => run<SupplierInvoice>(supabase.rpc("finances_check_supplier_invoice", { p_invoice: id })));
export const useApproveSupplierInvoice = () =>
  useWrite(({ id, decision }: { id: string; decision: "approve" | "dispute" | "cancel" }) => run<SupplierInvoice>(supabase.rpc("finances_approve_supplier_invoice", { p_invoice: id, p_decision: decision })));
export const usePurchaseOrders = (projectId: string) =>
  useQuery({ queryKey: ["purchase_orders", projectId], queryFn: () => run<PurchaseOrder[]>(supabase.from("purchase_orders").select("id, project_id, lot_id, partner_id, change_order_id, kind, number, title, amount, status").eq("project_id", projectId).order("created_at")) });

// ----- Réglages comptables et Peppol de l'entreprise -----
export const useFinanceSettings = (orgId: string, enabled = true) =>
  useQuery({ queryKey: ["finance_settings", orgId], enabled, queryFn: () => run<FinanceSettingsRow | null>(supabase.from("finance_settings").select("org_id, accounting, peppol, updated_at").eq("org_id", orgId).maybeSingle()) });
export const useSaveFinanceSettings = () =>
  useWrite((row: { org_id: string; accounting: Record<string, unknown>; peppol: Record<string, unknown> }) => run(supabase.from("finance_settings").upsert(row, { onConflict: "org_id" }).select("org_id").single()));

// ----- Peppol : file des factures prêtes à transmettre (le fichier UBL reste en base, il n'est pas relu ici) -----
const TRANSMISSION = "id, org_id, direction, invoice_id, supplier_invoice_id, counterpart_id, status, document_number, provider, provider_ref, error, sent_at, created_at, updated_at";
export const usePeppolTransmissions = (orgId: string, enabled = true) =>
  useQuery({ queryKey: ["peppol_transmissions", orgId], enabled, queryFn: () => run<PeppolTransmission[]>(supabase.from("peppol_transmissions").select(TRANSMISSION).eq("org_id", orgId).order("created_at", { ascending: false }).limit(500)) });
export const useQueuePeppol = () => useWrite(({ invoice, ubl, counterpart }: { invoice: string; ubl: string; counterpart: string }) => run<PeppolTransmission>(supabase.rpc("finances_queue_peppol", { p_invoice: invoice, p_ubl: ubl, p_counterpart: counterpart })));
export const useUnqueuePeppol = () => useWrite((id: string) => run(supabase.rpc("finances_unqueue_peppol", { p_transmission: id })));

// ----- Trace des exports comptables -----
export const useAccountingExports = (orgId: string, enabled = true) =>
  useQuery({ queryKey: ["accounting_exports", orgId], enabled, queryFn: () => run<AccountingExport[]>(supabase.from("accounting_exports").select("*").eq("org_id", orgId).order("created_at", { ascending: false }).limit(8)) });
export const useLogExport = () =>
  useWrite(({ org, format, from, to, invoices, supplierInvoices }: { org: string; format: AccountingExport["format"]; from: string; to: string; invoices: string[]; supplierInvoices: string[] }) =>
    run<AccountingExport>(supabase.rpc("finances_log_export", { p_org: org, p_format: format, p_from: from, p_to: to, p_invoices: invoices, p_supplier_invoices: supplierInvoices })),
  );
