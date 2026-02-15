import { createClient } from "@/lib/supabase/client";
import type { Client, ClientInsert, ClientUpdate, ClientFilters, PaginatedResult } from "@/lib/types";

const supabase = createClient();

export async function getClients(
  companyId: string,
  filters: ClientFilters = {}
): Promise<PaginatedResult<Client>> {
  const { search, status, pipeline_stage, sort_by = "created_at", sort_order = "desc", page = 1, limit = 20 } = filters;

  let query = supabase
    .from("clients")
    .select("*", { count: "exact" })
    .eq("company_id", companyId);

  if (search) {
    query = query.or(`first_name.ilike.%${search}%,last_name.ilike.%${search}%,company_name.ilike.%${search}%,email.ilike.%${search}%`);
  }
  if (status) query = query.eq("status", status);
  if (pipeline_stage) query = query.eq("pipeline_stage", pipeline_stage);

  query = query.order(sort_by, { ascending: sort_order === "asc" });
  query = query.range((page - 1) * limit, page * limit - 1);

  const { data, count, error } = await query;

  if (error) throw error;

  return {
    data: (data || []) as Client[],
    count: count || 0,
    page,
    limit,
    totalPages: Math.ceil((count || 0) / limit),
  };
}

export async function getClient(id: string): Promise<Client | null> {
  const { data, error } = await supabase
    .from("clients")
    .select("*")
    .eq("id", id)
    .single();

  if (error) throw error;
  return data as Client;
}

export async function createClientApi(data: ClientInsert): Promise<Client> {
  const { data: client, error } = await supabase
    .from("clients")
    .insert(data)
    .select()
    .single();

  if (error) throw error;
  return client as Client;
}

export async function updateClientApi(id: string, data: ClientUpdate): Promise<Client> {
  const { data: client, error } = await supabase
    .from("clients")
    .update(data)
    .eq("id", id)
    .select()
    .single();

  if (error) throw error;
  return client as Client;
}

export async function deleteClient(id: string): Promise<void> {
  const { error } = await supabase
    .from("clients")
    .update({ status: "inactif" })
    .eq("id", id);

  if (error) throw error;
}

export async function getPipelineCounts(companyId: string): Promise<Record<string, number>> {
  const { data, error } = await supabase
    .from("clients")
    .select("pipeline_stage")
    .eq("company_id", companyId)
    .neq("status", "inactif");

  if (error) throw error;

  const counts: Record<string, number> = {
    nouveau: 0,
    contacte: 0,
    devis_envoye: 0,
    negociation: 0,
    gagne: 0,
    perdu: 0,
  };

  (data || []).forEach((row) => {
    if (counts[row.pipeline_stage] !== undefined) {
      counts[row.pipeline_stage]++;
    }
  });

  return counts;
}

export async function updatePipelineStage(id: string, stage: string): Promise<void> {
  const { error } = await supabase
    .from("clients")
    .update({ pipeline_stage: stage })
    .eq("id", id);

  if (error) throw error;
}

export async function getClientInteractions(clientId: string) {
  const { data, error } = await supabase
    .from("client_interactions")
    .select("*")
    .eq("client_id", clientId)
    .order("date", { ascending: false });

  if (error) throw error;
  return data || [];
}

export async function addInteraction(data: {
  company_id: string;
  client_id: string;
  user_id?: string;
  type: string;
  subject: string;
  description?: string;
  duration?: number;
  outcome?: string;
}) {
  const { data: interaction, error } = await supabase
    .from("client_interactions")
    .insert(data)
    .select()
    .single();

  if (error) throw error;
  return interaction;
}
