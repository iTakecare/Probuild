import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "./useAuth";
import { createTask, updateTask, deleteTask } from "@/lib/api/tasks";
import type { TaskInsert, TaskUpdate } from "@/lib/types";

function invalidateProjectTaskQueries(queryClient: ReturnType<typeof useQueryClient>, projectId: string | null | undefined) {
  if (projectId) {
    queryClient.invalidateQueries({ queryKey: ["projects", "tasks", projectId] });
    queryClient.invalidateQueries({ queryKey: ["projects", "detail", projectId] });
  }
  queryClient.invalidateQueries({ queryKey: ["dashboard"] });
  queryClient.invalidateQueries({ queryKey: ["reports"] });
}

export function useCreateTask(projectId?: string) {
  const { companyId } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: Omit<TaskInsert, "company_id">) => createTask({ ...data, company_id: companyId! }),
    onSuccess: (_task, variables) => {
      invalidateProjectTaskQueries(queryClient, variables.project_id || projectId);
    },
  });
}

export function useUpdateTask(projectId?: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: TaskUpdate }) => updateTask(id, data),
    onSuccess: (_task, variables) => {
      invalidateProjectTaskQueries(queryClient, projectId || variables.data.project_id);
    },
  });
}

export function useDeleteTask(projectId?: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteTask(id),
    onSuccess: () => {
      invalidateProjectTaskQueries(queryClient, projectId);
    },
  });
}

