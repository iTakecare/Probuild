import { createClient } from "@/lib/supabase/client";
import type { Event, EventInsert, EventUpdate, EventFilters } from "@/lib/types";

const supabase = createClient();

export async function getEvents(companyId: string, filters: EventFilters) {
  const { start_date, end_date, project_id, assigned_to } = filters;

  let query = supabase
    .from("events")
    .select("*, project:projects(name)")
    .eq("company_id", companyId)
    .gte("start_time", start_date)
    .lte("start_time", end_date)
    .order("start_time");

  if (project_id) query = query.eq("project_id", project_id);
  if (assigned_to) query = query.contains("assignees", [assigned_to]);

  const { data, error } = await query;
  if (error) throw error;
  return (data || []) as unknown as (Event & { project: { name: string } | null })[];
}

export async function createEvent(data: EventInsert): Promise<Event> {
  const { data: event, error } = await supabase
    .from("events")
    .insert(data)
    .select()
    .single();

  if (error) throw error;
  return event as Event;
}

export async function updateEvent(id: string, data: EventUpdate): Promise<Event> {
  const { data: event, error } = await supabase
    .from("events")
    .update(data)
    .eq("id", id)
    .select()
    .single();

  if (error) throw error;
  return event as Event;
}

export async function deleteEvent(id: string): Promise<void> {
  const { error } = await supabase.from("events").delete().eq("id", id);
  if (error) throw error;
}
