import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "./useAuth";
import {
  getArchitectPortals,
  getArchitectPortalStats,
  createArchitectPortal,
  updateArchitectPortal,
} from "@/lib/api/architect-portals";

export function useArchitectPortals() {
  const { companyId } = useAuth();
  return useQuery({
    queryKey: ["architect", "portals", "list", companyId],
    queryFn: () => getArchitectPortals(companyId!),
    enabled: !!companyId,
  });
}

export function useArchitectPortalStats() {
  const { companyId } = useAuth();
  return useQuery({
    queryKey: ["architect", "portals", "stats", companyId],
    queryFn: () => getArchitectPortalStats(companyId!),
    enabled: !!companyId,
  });
}

export function useCreateArchitectPortal() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createArchitectPortal,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["architect", "portals"] });
    },
  });
}

export function useUpdateArchitectPortal() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Record<string, unknown> }) => updateArchitectPortal(id, data as any),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["architect", "portals"] });
    },
  });
}

