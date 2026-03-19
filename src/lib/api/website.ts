import { createClient } from "@/lib/supabase/client";
import type { Json } from "@/lib/types/database";

const supabase = createClient();

export async function getWebsitePages(companyId: string) {
  const { data, error } = await supabase
    .from("website_pages")
    .select("*")
    .eq("company_id", companyId)
    .order("order_index", { ascending: true });

  if (error) throw error;
  return data || [];
}

export async function getWebsitePage(id: string) {
  const { data, error } = await supabase
    .from("website_pages")
    .select("*")
    .eq("id", id)
    .single();

  if (error) throw error;
  return data;
}

export async function createWebsitePage(input: {
  company_id: string;
  title: string;
  slug: string;
  content?: Record<string, unknown>;
  meta_title?: string | null;
  meta_description?: string | null;
  status?: string;
  order_index?: number;
}) {
  const { content, ...rest } = input;
  const data = {
    ...rest,
    ...(content ? { content: content as unknown as Json } : {}),
  };
  const { data: page, error } = await supabase
    .from("website_pages")
    .insert(data)
    .select()
    .single();

  if (error) throw error;
  return page;
}

export async function updateWebsitePage(id: string, input: {
  title?: string;
  slug?: string;
  content?: Record<string, unknown>;
  meta_title?: string | null;
  meta_description?: string | null;
  status?: string;
  order_index?: number;
}) {
  const { content, ...rest } = input;
  const data = {
    ...rest,
    ...(content ? { content: content as unknown as Json } : {}),
  };
  const { data: page, error } = await supabase
    .from("website_pages")
    .update(data)
    .eq("id", id)
    .select()
    .single();

  if (error) throw error;
  return page;
}

export async function deleteWebsitePage(id: string) {
  const { error } = await supabase.from("website_pages").delete().eq("id", id);
  if (error) throw error;
}

export async function getWebsiteLeads(companyId: string) {
  const { data, error } = await supabase
    .from("website_leads")
    .select("*")
    .eq("company_id", companyId)
    .order("created_at", { ascending: false })
    .limit(50);

  if (error) throw error;
  return data || [];
}

export async function getWebsiteStats(companyId: string) {
  const [pagesResult, leadsResult] = await Promise.all([
    supabase.from("website_pages").select("status", { count: "exact" }).eq("company_id", companyId),
    supabase.from("website_leads").select("*", { count: "exact" }).eq("company_id", companyId),
  ]);

  return {
    totalPages: pagesResult.count || 0,
    publishedPages: (pagesResult.data || []).filter((p: any) => p.status === "publiee").length,
    totalLeads: leadsResult.count || 0,
  };
}
