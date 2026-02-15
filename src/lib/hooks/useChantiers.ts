import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  getProjects,
  getProject,
  createProject,
  updateProject,
  getProjectTasks,
  getProjectPhotos,
} from "@/lib/api/chantiers";
import { useAuth } from "./useAuth";
import type { ProjectInsert, ProjectUpdate, ProjectFilters } from "@/lib/types";

export function useProjects(filters: ProjectFilters = {}) {
  const { companyId } = useAuth();
  return useQuery({
    queryKey: ["projects", "list", companyId, filters],
    queryFn: () => getProjects(companyId!, filters),
    enabled: !!companyId,
  });
}

export function useProject(id: string | undefined) {
  return useQuery({
    queryKey: ["projects", "detail", id],
    queryFn: () => getProject(id!),
    enabled: !!id,
  });
}

export function useCreateProject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: ProjectInsert) => createProject(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["projects"] });
    },
  });
}

export function useUpdateProject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: ProjectUpdate }) => updateProject(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["projects"] });
    },
  });
}

export function useProjectTasks(projectId: string | undefined) {
  return useQuery({
    queryKey: ["projects", "tasks", projectId],
    queryFn: () => getProjectTasks(projectId!),
    enabled: !!projectId,
  });
}

export function useProjectPhotos(projectId: string | undefined) {
  return useQuery({
    queryKey: ["projects", "photos", projectId],
    queryFn: () => getProjectPhotos(projectId!),
    enabled: !!projectId,
  });
}
