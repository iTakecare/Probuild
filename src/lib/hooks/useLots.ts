import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getProjectLots, createLot, updateLot, deleteLot } from "@/lib/api/lots";

export function useProjectLots(projectId: string | undefined) {
  return useQuery({
    queryKey: ["lots", "project", projectId],
    queryFn: () => getProjectLots(projectId!),
    enabled: !!projectId,
  });
}

export function useCreateLot() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createLot,
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ["lots", "project", variables.project_id] });
      queryClient.invalidateQueries({ queryKey: ["projects"] });
    },
  });
}

export function useUpdateLot(projectId?: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Record<string, unknown> }) =>
      updateLot(id, data as any),
    onSuccess: () => {
      if (projectId) queryClient.invalidateQueries({ queryKey: ["lots", "project", projectId] });
      queryClient.invalidateQueries({ queryKey: ["projects"] });
    },
  });
}

export function useDeleteLot(projectId?: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteLot(id),
    onSuccess: () => {
      if (projectId) queryClient.invalidateQueries({ queryKey: ["lots", "project", projectId] });
      queryClient.invalidateQueries({ queryKey: ["projects"] });
    },
  });
}

