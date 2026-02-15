import { createClient } from "@/lib/supabase/client";

const supabase = createClient();

export async function getReports(companyId: string, filters: { type?: string; project_id?: string } = {}) {
  let query = supabase
    .from("reports")
    .select("*, project:projects(name)")
    .eq("company_id", companyId)
    .order("created_at", { ascending: false });

  if (filters.type) query = query.eq("type", filters.type);
  if (filters.project_id) query = query.eq("project_id", filters.project_id);

  const { data, error } = await query;
  if (error) throw error;
  return (data || []) as unknown as any[];
}

export async function getReport(id: string) {
  const { data, error } = await supabase
    .from("reports")
    .select("*, project:projects(*)")
    .eq("id", id)
    .single();

  if (error) throw error;
  return data;
}

export async function createReport(input: {
  company_id: string;
  project_id?: string | null;
  title: string;
  type: string;
  content?: Record<string, unknown>;
  status?: string;
}) {
  // Remove status if not in DB schema, cast content to Json
  const { status, content, ...rest } = input;
  const data = { ...rest, ...(content ? { content: content as unknown as import("@/lib/types/database").Json } : {}) };
  const { data: report, error } = await supabase
    .from("reports")
    .insert(data)
    .select()
    .single();

  if (error) throw error;
  return report;
}

export async function deleteReport(id: string) {
  const { error } = await supabase.from("reports").delete().eq("id", id);
  if (error) throw error;
}

export async function getFinancialStats(companyId: string) {
  const [facturesResult, devisResult, projectsResult] = await Promise.all([
    supabase.from("factures").select("total_ttc, amount_paid, status").eq("company_id", companyId),
    supabase.from("devis").select("total_ttc, status").eq("company_id", companyId),
    supabase.from("projects").select("status, budget, actual_cost").eq("company_id", companyId),
  ]);

  const factures = facturesResult.data || [];
  const devis = devisResult.data || [];
  const projects = projectsResult.data || [];

  const totalCA = factures.reduce((sum: number, f: any) => sum + (f.total_ttc || 0), 0);
  const totalPaid = factures.reduce((sum: number, f: any) => sum + (f.amount_paid || 0), 0);
  const totalBudget = projects.reduce((sum: number, p: any) => sum + (p.budget || 0), 0);
  const totalActualCost = projects.reduce((sum: number, p: any) => sum + (p.actual_cost || 0), 0);
  const terminatedProjects = projects.filter((p: any) => p.status === "termine").length;
  const devisAcceptes = devis.filter((d: any) => d.status === "accepte").length;
  const margin = totalCA > 0 ? ((totalCA - totalActualCost) / totalCA) * 100 : 0;

  return {
    totalCA,
    totalPaid,
    totalUnpaid: totalCA - totalPaid,
    totalBudget,
    totalActualCost,
    margin,
    terminatedProjects,
    activeProjects: projects.filter((p: any) => p.status === "en_cours").length,
    totalDevis: devis.length,
    devisAcceptes,
    acceptRate: devis.length > 0 ? (devisAcceptes / devis.length) * 100 : 0,
  };
}

export async function getMonthlyRevenue(companyId: string, year: number = new Date().getFullYear()) {
  const { data, error } = await supabase
    .from("factures")
    .select("total_ttc, amount_paid, created_at, status")
    .eq("company_id", companyId)
    .gte("created_at", `${year}-01-01`)
    .lte("created_at", `${year}-12-31`);

  if (error) throw error;

  const months = Array.from({ length: 12 }, (_, i) => ({
    month: ["Jan", "Fév", "Mar", "Avr", "Mai", "Jun", "Jul", "Aoû", "Sep", "Oct", "Nov", "Déc"][i],
    ca: 0,
    encaisse: 0,
  }));

  (data || []).forEach((f: any) => {
    const monthIdx = new Date(f.created_at).getMonth();
    months[monthIdx].ca += f.total_ttc || 0;
    months[monthIdx].encaisse += f.amount_paid || 0;
  });

  return months;
}
