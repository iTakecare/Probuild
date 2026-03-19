import { createClient } from "@/lib/supabase/client";
import type { ClientPortal } from "@/lib/types";

const supabase = createClient();

export async function getPortals(companyId: string) {
  const { data, error } = await supabase
    .from("client_portals")
    .select("*, client:clients(first_name, last_name, company_name, email), project:projects(name)")
    .eq("company_id", companyId)
    .order("created_at", { ascending: false });

  if (error) throw error;
  return (data || []) as unknown as (ClientPortal & {
    client: { first_name: string; last_name: string; company_name: string | null; email: string | null } | null;
    project: { name: string } | null;
  })[];
}

export async function getPortal(id: string) {
  const { data, error } = await supabase
    .from("client_portals")
    .select("*, client:clients(*), project:projects(*), messages:portal_messages(*)")
    .eq("id", id)
    .single();

  if (error) throw error;
  return data;
}

export async function createPortal(data: {
  company_id: string;
  client_id: string;
  project_id?: string | null;
  status?: string;
  expires_at?: string | null;
  settings?: Record<string, unknown>;
}) {
  const insertData: any = {
    company_id: data.company_id,
    client_id: data.client_id,
    project_id: data.project_id ?? null,
    status: data.status ?? "actif",
    expires_at: data.expires_at ?? null,
    ...(data.settings ? { settings: data.settings as unknown as import("@/lib/types/database").Json } : {}),
  };
  const { data: portal, error } = await supabase
    .from("client_portals")
    .insert(insertData)
    .select()
    .single();

  if (error) throw error;
  return portal as ClientPortal;
}

export async function updatePortal(
  id: string,
  data: { status?: string; project_id?: string | null; expires_at?: string | null; settings?: Record<string, unknown> }
) {
  const { settings, ...rest } = data;
  const payload: any = {
    ...rest,
    ...(settings ? { settings: settings as unknown as import("@/lib/types/database").Json } : {}),
  };
  const { data: portal, error } = await supabase
    .from("client_portals")
    .update(payload)
    .eq("id", id)
    .select()
    .single();

  if (error) throw error;
  return portal;
}

export async function getPortalMessages(portalId: string) {
  const { data, error } = await supabase
    .from("portal_messages")
    .select("*")
    .eq("portal_id", portalId)
    .order("created_at", { ascending: true });

  if (error) throw error;
  return data || [];
}

export async function addPortalMessage(data: {
  portal_id: string;
  sender_type: string;
  sender_name?: string;
  content: string;
}) {
  const { data: msg, error } = await supabase
    .from("portal_messages")
    .insert(data)
    .select()
    .single();

  if (error) throw error;
  return msg;
}

export async function getPortalStats(companyId: string) {
  const { data, error } = await supabase
    .from("client_portals")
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
