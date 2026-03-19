import { createClient } from "@/lib/supabase/client";
import type { PaginatedResult } from "@/lib/types";

const supabase = createClient();

export type SubcontractorInvitationFilters = {
  project_id?: string;
  status?: string;
  page?: number;
  limit?: number;
};

export async function getSubcontractorInvitations(
  companyId: string,
  filters: SubcontractorInvitationFilters = {}
): Promise<PaginatedResult<any>> {
  const { project_id, status, page = 1, limit = 20 } = filters;

  let consultationIds: string[] | null = null;
  if (project_id) {
    const { data: consults, error: cErr } = await supabase
      .from("subcontractor_consultations")
      .select("id")
      .eq("company_id", companyId)
      .eq("project_id", project_id)
      .limit(5000);
    if (cErr) throw cErr;
    consultationIds = (consults || []).map((c: any) => c.id);
    if (consultationIds.length === 0) {
      return { data: [], count: 0, page, limit, totalPages: 1 };
    }
  }

  let query = supabase
    .from("subcontractor_invitations")
    .select(
      `
      id,
      company_id,
      consultation_id,
      supplier_id,
      access_token,
      status,
      sent_at,
      last_visited_at,
      response_submitted_at,
      expires_at,
      created_at,
      supplier:suppliers(id, name, contact_name, email, phone, city),
      consultation:subcontractor_consultations(
        id,
        title,
        status,
        due_date,
        project:projects(id, name),
        lot:project_phases(id, name)
      )
    `,
      { count: "exact" }
    )
    .eq("company_id", companyId)
    .order("created_at", { ascending: false });

  if (status) query = query.eq("status", status);
  if (consultationIds) query = query.in("consultation_id", consultationIds);

  query = query.range((page - 1) * limit, page * limit - 1);

  const { data, count, error } = await query;
  if (error) throw error;

  return {
    data: (data || []) as any[],
    count: count || 0,
    page,
    limit,
    totalPages: Math.ceil((count || 0) / limit),
  };
}

export async function updateSubcontractorInvitation(
  id: string,
  data: Partial<{
    status: string;
    sent_at: string | null;
    expires_at: string | null;
  }>
) {
  const { data: inv, error } = await supabase
    .from("subcontractor_invitations")
    .update(data as any)
    .eq("id", id)
    .select()
    .single();
  if (error) throw error;
  return inv;
}

