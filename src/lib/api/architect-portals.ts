import { createClient } from "@/lib/supabase/client";
import type { ArchitectPortal } from "@/lib/types/database";

const supabase = createClient();

export async function getArchitectPortals(companyId: string) {
  const { data, error } = await supabase
    .from("architect_portals")
    .select("*, project:projects(id, name)")
    .eq("company_id", companyId)
    .order("created_at", { ascending: false });

  if (error) throw error;
  return (data || []) as unknown as (ArchitectPortal & { project: { id: string; name: string } | null })[];
}

export async function createArchitectPortal(data: {
  company_id: string;
  project_id?: string | null;
  architect_name?: string | null;
  email?: string | null;
  status?: string;
}) {
  const { data: portal, error } = await supabase
    .from("architect_portals")
    .insert({
      company_id: data.company_id,
      project_id: data.project_id ?? null,
      architect_name: data.architect_name ?? null,
      email: data.email ?? null,
      status: data.status ?? "actif",
    })
    .select()
    .single();

  if (error) throw error;
  return portal as ArchitectPortal;
}

export async function updateArchitectPortal(id: string, data: { status?: string; project_id?: string | null; architect_name?: string | null; email?: string | null }) {
  const { data: portal, error } = await supabase
    .from("architect_portals")
    .update(data as any)
    .eq("id", id)
    .select()
    .single();

  if (error) throw error;
  return portal as ArchitectPortal;
}

export async function getArchitectPortalStats(companyId: string) {
  const { data, error } = await supabase
    .from("architect_portals")
    .select("status")
    .eq("company_id", companyId);

  if (error) throw error;

  const stats = {
    total: 0,
    actif: 0,
    suspendu: 0,
    expire: 0,
  };

  (data || []).forEach((p: any) => {
    stats.total++;
    if (p.status === "actif") stats.actif++;
    else if (p.status === "suspendu") stats.suspendu++;
    else if (p.status === "expire") stats.expire++;
  });

  return stats;
}

