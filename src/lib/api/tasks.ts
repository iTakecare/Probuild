import { createClient } from "@/lib/supabase/client";
import type { Task, TaskInsert, TaskUpdate } from "@/lib/types";

const supabase = createClient();

export async function createTask(data: TaskInsert): Promise<Task> {
  const { data: task, error } = await supabase
    .from("tasks")
    .insert(data)
    .select()
    .single();

  if (error) throw error;
  return task as Task;
}

export async function updateTask(id: string, data: TaskUpdate): Promise<Task> {
  const { data: task, error } = await supabase
    .from("tasks")
    .update(data)
    .eq("id", id)
    .select()
    .single();

  if (error) throw error;
  return task as Task;
}

export async function deleteTask(id: string): Promise<void> {
  const { error } = await supabase.from("tasks").delete().eq("id", id);
  if (error) throw error;
}

