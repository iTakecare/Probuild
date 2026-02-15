import { createClient } from "@/lib/supabase/client";

const supabase = createClient();

export type DashboardInsights = {
  projectsAtRisk: Array<{
    id: string;
    name: string;
    status: string;
    end_date: string | null;
    budget: number;
    spent: number;
    progress: number;
    riskReasons: string[];
  }>;
  overdueTasks: Array<{
    id: string;
    title: string;
    project_id: string | null;
    due_date: string | null;
    priority: string;
  }>;
  architectPending: Array<{
    id: string;
    reference: string;
    project_id: string | null;
    total_ttc: number;
    created_at: string;
  }>;
  subcontractorOverdue: Array<{
    id: string;
    title: string;
    project_id: string;
    lot_id: string;
    due_date: string | null;
    status: string;
  }>;
  architectPendingCount: number;
  subcontractorOverdueCount: number;
  urgentCount: number;
};

export async function getDashboardInsights(companyId: string): Promise<DashboardInsights> {
  const today = new Date().toISOString().slice(0, 10);

  const [projectsResult, tasksResult, architectResult, subcResult] = await Promise.all([
    supabase
      .from("projects")
      .select("id, name, status, end_date, budget, spent, progress")
      .eq("company_id", companyId)
      .order("updated_at", { ascending: false })
      .limit(100),
    supabase
      .from("tasks")
      .select("id, title, project_id, due_date, priority, status")
      .eq("company_id", companyId)
      .not("due_date", "is", null)
      .lt("due_date", today)
      .neq("status", "done")
      .order("due_date", { ascending: true })
      .limit(50),
    supabase
      .from("factures")
      .select("id, reference, project_id, total_ttc, created_at")
      .eq("company_id", companyId)
      .eq("architect_required", true)
      .eq("architect_status", "pending")
      .order("created_at", { ascending: false })
      .limit(20),
    supabase
      .from("subcontractor_consultations")
      .select("id, title, project_id, lot_id, due_date, status")
      .eq("company_id", companyId)
      .eq("status", "sent")
      .not("due_date", "is", null)
      .lt("due_date", today)
      .order("due_date", { ascending: true })
      .limit(20),
  ]);

  if (projectsResult.error) throw projectsResult.error;
  if (tasksResult.error) throw tasksResult.error;
  if (architectResult.error) throw architectResult.error;
  if (subcResult.error) throw subcResult.error;

  const projects = (projectsResult.data || []) as any[];
  const overdueTasks = (tasksResult.data || []).map((t: any) => ({
    id: t.id,
    title: t.title,
    project_id: t.project_id,
    due_date: t.due_date,
    priority: t.priority,
  }));

  const architectPending = (architectResult.data || []).map((f: any) => ({
    id: f.id,
    reference: f.reference,
    project_id: f.project_id,
    total_ttc: Number(f.total_ttc || 0),
    created_at: f.created_at,
  }));

  const subcontractorOverdue = (subcResult.data || []).map((c: any) => ({
    id: c.id,
    title: c.title,
    project_id: c.project_id,
    lot_id: c.lot_id,
    due_date: c.due_date,
    status: c.status,
  }));

  const projectsAtRisk = projects
    .map((p: any) => {
      const reasons: string[] = [];

      if (p.end_date && p.end_date < today && p.status !== "termine") {
        reasons.push("Date de fin depassee");
      }
      if ((p.spent || 0) > (p.budget || 0) && (p.budget || 0) > 0) {
        reasons.push("Depassement budget");
      }
      const mp = p.budget > 0 ? ((p.budget - p.spent) / p.budget) * 100 : 0;
      if (p.budget > 0 && mp < 10) {
        reasons.push("Marge faible");
      }
      if ((p.progress || 0) < 30 && p.end_date && p.end_date <= today) {
        reasons.push("Progression faible");
      }

      return {
        id: p.id,
        name: p.name,
        status: p.status,
        end_date: p.end_date,
        budget: p.budget || 0,
        spent: p.spent || 0,
        progress: p.progress || 0,
        riskReasons: reasons,
      };
    })
    .filter((p: any) => p.riskReasons.length > 0)
    .slice(0, 8);

  const urgentCount = projectsAtRisk.length + overdueTasks.length;
  const architectPendingCount = architectPending.length;
  const subcontractorOverdueCount = subcontractorOverdue.length;
  const totalUrgentCount = urgentCount + architectPendingCount + subcontractorOverdueCount;

  return {
    projectsAtRisk,
    overdueTasks,
    architectPending,
    subcontractorOverdue,
    architectPendingCount,
    subcontractorOverdueCount,
    urgentCount: totalUrgentCount,
  };
}
