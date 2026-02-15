import { createClient } from "@/lib/supabase/client";
import type { Devis, DevisInsert, DevisUpdate, DevisItem, DevisItemInsert, DevisFilters, PaginatedResult } from "@/lib/types";

const supabase = createClient();

export async function getDevisList(
  companyId: string,
  filters: DevisFilters = {}
): Promise<PaginatedResult<Devis & { client: { first_name: string; last_name: string; company_name: string | null } | null }>> {
  const { search, status, client_id, sort_by = "created_at", sort_order = "desc", page = 1, limit = 20 } = filters;

  let query = supabase
    .from("devis")
    .select("*, client:clients(first_name, last_name, company_name)", { count: "exact" })
    .eq("company_id", companyId);

  if (search) query = query.or(`reference.ilike.%${search}%,subject.ilike.%${search}%`);
  if (status) query = query.eq("status", status);
  if (client_id) query = query.eq("client_id", client_id);

  query = query.order(sort_by, { ascending: sort_order === "asc" });
  query = query.range((page - 1) * limit, page * limit - 1);

  const { data, count, error } = await query;
  if (error) throw error;

  return {
    data: (data || []) as any,
    count: count || 0,
    page,
    limit,
    totalPages: Math.ceil((count || 0) / limit),
  };
}

export async function getDevis(id: string) {
  const { data, error } = await supabase
    .from("devis")
    .select("*, client:clients(*), items:devis_items(*))")
    .eq("id", id)
    .single();

  if (error) throw error;
  return data;
}

export async function createDevis(data: DevisInsert): Promise<Devis> {
  const { data: devis, error } = await supabase
    .from("devis")
    .insert(data)
    .select()
    .single();

  if (error) throw error;
  return devis as Devis;
}

export async function updateDevis(id: string, data: DevisUpdate): Promise<Devis> {
  const { data: devis, error } = await supabase
    .from("devis")
    .update(data)
    .eq("id", id)
    .select()
    .single();

  if (error) throw error;
  return devis as Devis;
}

export async function deleteDevis(id: string): Promise<void> {
  const { error } = await supabase.from("devis").update({ status: "annule" }).eq("id", id);
  if (error) throw error;
}

// Devis Items
export async function addDevisItem(data: DevisItemInsert): Promise<DevisItem> {
  const { data: item, error } = await supabase
    .from("devis_items")
    .insert(data)
    .select()
    .single();

  if (error) throw error;
  return item as DevisItem;
}

export async function updateDevisItem(id: string, data: Partial<DevisItemInsert>): Promise<DevisItem> {
  const { data: item, error } = await supabase
    .from("devis_items")
    .update(data)
    .eq("id", id)
    .select()
    .single();

  if (error) throw error;
  return item as DevisItem;
}

export async function deleteDevisItem(id: string): Promise<void> {
  const { error } = await supabase.from("devis_items").delete().eq("id", id);
  if (error) throw error;
}

export async function getDevisStats(companyId: string) {
  const { data, error } = await supabase
    .from("devis")
    .select("status, total_ttc")
    .eq("company_id", companyId);

  if (error) throw error;

  const stats = {
    total: 0,
    brouillon: 0,
    envoye: 0,
    accepte: 0,
    refuse: 0,
    montant_total: 0,
    montant_accepte: 0,
  };

  (data || []).forEach((d) => {
    stats.total++;
    stats.montant_total += d.total_ttc || 0;
    if (d.status === "brouillon") stats.brouillon++;
    if (d.status === "envoye" || d.status === "consulte") stats.envoye++;
    if (d.status === "accepte") { stats.accepte++; stats.montant_accepte += d.total_ttc || 0; }
    if (d.status === "refuse") stats.refuse++;
  });

  return stats;
}
