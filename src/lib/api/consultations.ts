import { createClient } from "@/lib/supabase/client";
import type { PaginatedResult } from "@/lib/types";

const supabase = createClient();

export type ConsultationFilters = {
  project_id?: string;
  lot_id?: string;
  status?: string;
  page?: number;
  limit?: number;
};

export async function getConsultations(companyId: string, filters: ConsultationFilters = {}): Promise<PaginatedResult<any>> {
  const { project_id, lot_id, status, page = 1, limit = 20 } = filters;

  let query = supabase
    .from("subcontractor_consultations")
    .select(
      "*, project:projects(id, name), lot:project_phases(id, name), invitations:subcontractor_invitations(id, status), offers:subcontractor_offers(id, status)",
      { count: "exact" }
    )
    .eq("company_id", companyId)
    .order("created_at", { ascending: false });

  if (project_id) query = query.eq("project_id", project_id);
  if (lot_id) query = query.eq("lot_id", lot_id);
  if (status) query = query.eq("status", status);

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

export async function getConsultation(id: string) {
  const { data, error } = await supabase
    .from("subcontractor_consultations")
    .select(
      `
      *,
      project:projects(*),
      lot:project_phases(*),
      invitations:subcontractor_invitations(*, supplier:suppliers(*)),
      docs:subcontractor_consultation_documents(*, document:documents(*)),
      offers:subcontractor_offers(*, supplier:suppliers(*), document:documents(id, name, file_url, created_at))
    `
    )
    .eq("id", id)
    .single();

  if (error) throw error;
  return data;
}

export async function createConsultation(input: {
  company_id: string;
  project_id: string;
  lot_id: string;
  title: string;
  message?: string | null;
  due_date?: string | null;
  created_by?: string | null;
  supplier_ids: string[];
  document_ids: string[];
}) {
  const { supplier_ids, document_ids, ...consultationData } = input;

  const { data: consultation, error } = await supabase
    .from("subcontractor_consultations")
    .insert({
      ...consultationData,
      message: consultationData.message ?? null,
      due_date: consultationData.due_date ?? null,
      created_by: consultationData.created_by ?? null,
      status: "draft",
    })
    .select()
    .single();

  if (error) throw error;

  if (document_ids.length > 0) {
    const { error: docsError } = await supabase
      .from("subcontractor_consultation_documents")
      .insert(document_ids.map((document_id) => ({ consultation_id: consultation.id, document_id })));
    if (docsError) throw docsError;
  }

  if (supplier_ids.length > 0) {
    const { error: invError } = await supabase
      .from("subcontractor_invitations")
      .insert(
        supplier_ids.map((supplier_id) => ({
          company_id: consultation.company_id,
          consultation_id: consultation.id,
          supplier_id,
          status: "draft",
        }))
      );
    if (invError) throw invError;
  }

  return consultation;
}

export async function updateConsultation(id: string, data: Record<string, unknown>) {
  const { data: consultation, error } = await supabase
    .from("subcontractor_consultations")
    .update(data as any)
    .eq("id", id)
    .select()
    .single();
  if (error) throw error;
  return consultation;
}

export async function deleteConsultation(id: string) {
  const { error } = await supabase.from("subcontractor_consultations").delete().eq("id", id);
  if (error) throw error;
}

export async function sendConsultationInvitations(consultationId: string) {
  const now = new Date().toISOString();
  const { error: invError } = await supabase
    .from("subcontractor_invitations")
    .update({ status: "invited", sent_at: now })
    .eq("consultation_id", consultationId)
    .eq("status", "draft");
  if (invError) throw invError;

  const { error: cError } = await supabase
    .from("subcontractor_consultations")
    .update({ status: "sent" })
    .eq("id", consultationId);
  if (cError) throw cError;
}
