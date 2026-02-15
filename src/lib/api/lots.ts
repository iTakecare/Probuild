import { createClient } from "@/lib/supabase/client";
import type { ProjectPhase } from "@/lib/types";

const supabase = createClient();

export async function getProjectLots(projectId: string): Promise<ProjectPhase[]> {
  const { data, error } = await supabase
    .from("project_phases")
    .select("*")
    .eq("project_id", projectId)
    .order("order_index", { ascending: true });

  if (error) throw error;
  return (data || []) as ProjectPhase[];
}

export async function createLot(data: {
  project_id: string;
  name: string;
  description?: string | null;
  order_index?: number;
  status?: string;
  start_date?: string | null;
  end_date?: string | null;
  progress?: number;
  budget?: number;
  spent?: number;
}) {
  const { data: lot, error } = await supabase
    .from("project_phases")
    .insert({
      project_id: data.project_id,
      name: data.name,
      description: data.description ?? null,
      order_index: data.order_index ?? 0,
      status: data.status ?? "pending",
      start_date: data.start_date ?? null,
      end_date: data.end_date ?? null,
      progress: data.progress ?? 0,
      budget: data.budget ?? 0,
      spent: data.spent ?? 0,
    })
    .select()
    .single();

  if (error) throw error;
  return lot as ProjectPhase;
}

export async function updateLot(
  id: string,
  data: Partial<{
    name: string;
    description: string | null;
    order_index: number;
    status: string;
    start_date: string | null;
    end_date: string | null;
    progress: number;
    budget: number;
    spent: number;
  }>
) {
  const { data: lot, error } = await supabase
    .from("project_phases")
    .update(data)
    .eq("id", id)
    .select()
    .single();

  if (error) throw error;
  return lot as ProjectPhase;
}

export async function deleteLot(id: string) {
  const { error } = await supabase.from("project_phases").delete().eq("id", id);
  if (error) throw error;
}

