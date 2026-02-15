import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "./useAuth";
import { createClient } from "@/lib/supabase/client";
import type { PaginatedResult } from "@/lib/types";

const supabase = createClient();

interface FactureFilters {
  search?: string;
  status?: string;
  client_id?: string;
  sort_by?: string;
  sort_order?: "asc" | "desc";
  page?: number;
  limit?: number;
}

async function getFactures(companyId: string, filters: FactureFilters = {}) {
  const { search, status, client_id, sort_by = "created_at", sort_order = "desc", page = 1, limit = 20 } = filters;

  let query = supabase
    .from("factures")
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
    data: data || [],
    count: count || 0,
    page,
    limit,
    totalPages: Math.ceil((count || 0) / limit),
  };
}

async function getFacture(id: string) {
  const { data, error } = await supabase
    .from("factures")
    .select("*, client:clients(*), items:facture_items(*), payments:payments(*)")
    .eq("id", id)
    .single();

  if (error) throw error;
  return data;
}

async function getFactureStats(companyId: string) {
  const { data, error } = await supabase
    .from("factures")
    .select("status, total_ttc, amount_paid")
    .eq("company_id", companyId);

  if (error) throw error;

  const stats = {
    total: 0,
    brouillon: 0,
    envoyee: 0,
    payee: 0,
    en_retard: 0,
    partielle: 0,
    montant_total: 0,
    montant_paye: 0,
    montant_en_attente: 0,
  };

  (data || []).forEach((f: any) => {
    stats.total++;
    stats.montant_total += f.total_ttc || 0;
    stats.montant_paye += f.amount_paid || 0;
    if (f.status === "brouillon") stats.brouillon++;
    if (f.status === "envoyee") stats.envoyee++;
    if (f.status === "payee") stats.payee++;
    if (f.status === "en_retard") stats.en_retard++;
    if (f.status === "partielle") stats.partielle++;
  });

  stats.montant_en_attente = stats.montant_total - stats.montant_paye;
  return stats;
}

async function createFacture(data: any) {
  const { data: facture, error } = await supabase
    .from("factures")
    .insert(data)
    .select()
    .single();

  if (error) throw error;
  return facture;
}

async function updateFacture(id: string, data: any) {
  const { data: facture, error } = await supabase
    .from("factures")
    .update(data)
    .eq("id", id)
    .select()
    .single();

  if (error) throw error;
  return facture;
}

async function addPayment(data: { company_id: string; facture_id: string; amount: number; method: string; reference?: string }) {
  const { data: payment, error } = await supabase
    .from("payments")
    .insert(data)
    .select()
    .single();

  if (error) throw error;

  // Update facture amount_paid
  const { data: facture } = await supabase
    .from("factures")
    .select("amount_paid, total_ttc")
    .eq("id", data.facture_id)
    .single();

  if (facture) {
    const newAmountPaid = (facture.amount_paid || 0) + data.amount;
    const newStatus = newAmountPaid >= facture.total_ttc ? "payee" : "partielle";
    await supabase
      .from("factures")
      .update({ amount_paid: newAmountPaid, status: newStatus })
      .eq("id", data.facture_id);
  }

  return payment;
}

// Hooks
export function useFactures(filters: FactureFilters = {}) {
  const { companyId } = useAuth();
  return useQuery({
    queryKey: ["factures", "list", companyId, filters],
    queryFn: () => getFactures(companyId!, filters),
    enabled: !!companyId,
  });
}

export function useFacture(id: string | undefined) {
  return useQuery({
    queryKey: ["factures", "detail", id],
    queryFn: () => getFacture(id!),
    enabled: !!id,
  });
}

export function useFactureStats() {
  const { companyId } = useAuth();
  return useQuery({
    queryKey: ["factures", "stats", companyId],
    queryFn: () => getFactureStats(companyId!),
    enabled: !!companyId,
  });
}

export function useCreateFacture() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: any) => createFacture(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["factures"] });
    },
  });
}

export function useUpdateFacture() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: any }) => updateFacture(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["factures"] });
    },
  });
}

export function useAddPayment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: { company_id: string; facture_id: string; amount: number; method: string; reference?: string }) =>
      addPayment(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["factures"] });
    },
  });
}
