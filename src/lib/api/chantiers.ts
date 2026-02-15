import { createClient } from "@/lib/supabase/client";
import type { Project, ProjectInsert, ProjectUpdate, ProjectFilters, PaginatedResult } from "@/lib/types";

const supabase = createClient();

export async function getProjects(
  companyId: string,
  filters: ProjectFilters = {}
): Promise<PaginatedResult<Project & { client: { first_name: string; last_name: string } | null }>> {
  const { search, status, client_id, sort_by = "created_at", sort_order = "desc", page = 1, limit = 20 } = filters;

  let query = supabase
    .from("projects")
    .select("*, client:clients(first_name, last_name)", { count: "exact" })
    .eq("company_id", companyId);

  if (search) query = query.or(`name.ilike.%${search}%,address.ilike.%${search}%`);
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

export async function getProject(id: string) {
  const { data, error } = await supabase
    .from("projects")
    .select("*, client:clients(*), phases:project_phases(*), tasks:tasks(*)")
    .eq("id", id)
    .single();

  if (error) throw error;
  return data;
}

export async function createProject(data: ProjectInsert): Promise<Project> {
  const { data: project, error } = await supabase
    .from("projects")
    .insert(data)
    .select()
    .single();

  if (error) throw error;
  return project as Project;
}

export async function updateProject(id: string, data: ProjectUpdate): Promise<Project> {
  const { data: project, error } = await supabase
    .from("projects")
    .update(data)
    .eq("id", id)
    .select()
    .single();

  if (error) throw error;
  return project as Project;
}

export async function getProjectTasks(projectId: string) {
  const { data, error } = await supabase
    .from("tasks")
    .select("*, assigned_user:user_profiles(first_name, last_name)")
    .eq("project_id", projectId)
    .order("order_index");

  if (error) throw error;
  return data || [];
}

export async function getProjectPhotos(projectId: string) {
  const { data, error } = await supabase
    .from("documents")
    .select("*")
    .eq("project_id", projectId)
    .eq("category", "photo")
    .order("created_at", { ascending: false });

  if (error) throw error;
  return data || [];
}
