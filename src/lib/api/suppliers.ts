import { createClient } from "@/lib/supabase/client";
import type { Supplier, PaginatedResult } from "@/lib/types";

const supabase = createClient();

export async function getSuppliers(
  companyId: string,
  filters: { search?: string; category?: string; is_active?: boolean; page?: number; limit?: number } = {}
): Promise<PaginatedResult<Supplier>> {
  const { search, category, is_active, page = 1, limit = 30 } = filters;

  let query = supabase
    .from("suppliers")
    .select("*", { count: "exact" })
    .eq("company_id", companyId)
    .order("created_at", { ascending: false });

  if (category) query = query.eq("category", category);
  if (typeof is_active === "boolean") query = query.eq("is_active", is_active);
  if (search) query = query.or(`name.ilike.%${search}%,contact_name.ilike.%${search}%,email.ilike.%${search}%`);

  query = query.range((page - 1) * limit, page * limit - 1);

  const { data, count, error } = await query;
  if (error) throw error;

  return {
    data: (data || []) as Supplier[],
    count: count || 0,
    page,
    limit,
    totalPages: Math.ceil((count || 0) / limit),
  };
}

export async function createSupplier(data: {
  company_id: string;
  name: string;
  category?: string | null;
  contact_name?: string | null;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  postal_code?: string | null;
  city?: string | null;
  tva_number?: string | null;
  notes?: string | null;
  is_active?: boolean;
}) {
  const { data: supplier, error } = await supabase
    .from("suppliers")
    .insert({
      ...data,
      category: data.category ?? null,
      contact_name: data.contact_name ?? null,
      email: data.email ?? null,
      phone: data.phone ?? null,
      address: data.address ?? null,
      postal_code: data.postal_code ?? null,
      city: data.city ?? null,
      tva_number: data.tva_number ?? null,
      notes: data.notes ?? null,
      is_active: data.is_active ?? true,
    })
    .select()
    .single();

  if (error) throw error;
  return supplier as Supplier;
}

export async function updateSupplier(id: string, data: Partial<Omit<Parameters<typeof createSupplier>[0], "company_id">>) {
  const { data: supplier, error } = await supabase
    .from("suppliers")
    .update(data)
    .eq("id", id)
    .select()
    .single();

  if (error) throw error;
  return supplier as Supplier;
}

export async function deleteSupplier(id: string) {
  const { error } = await supabase.from("suppliers").delete().eq("id", id);
  if (error) throw error;
}

