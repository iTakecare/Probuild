import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "./useAuth";
import { getPortals, getPortal, createPortal, updatePortal, getPortalMessages, addPortalMessage, getPortalStats } from "@/lib/api/portals";

export function usePortals() {
  const { companyId } = useAuth();
  return useQuery({
    queryKey: ["portals", companyId],
    queryFn: () => getPortals(companyId!),
    enabled: !!companyId,
  });
}

export function usePortal(id: string | undefined) {
  return useQuery({
    queryKey: ["portals", "detail", id],
    queryFn: () => getPortal(id!),
    enabled: !!id,
  });
}

export function usePortalStats() {
  const { companyId } = useAuth();
  return useQuery({
    queryKey: ["portals", "stats", companyId],
    queryFn: () => getPortalStats(companyId!),
    enabled: !!companyId,
  });
}

export function usePortalMessages(portalId: string | undefined) {
  return useQuery({
    queryKey: ["portals", "messages", portalId],
    queryFn: () => getPortalMessages(portalId!),
    enabled: !!portalId,
  });
}

export function useCreatePortal() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createPortal,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["portals"] });
    },
  });
}

export function useUpdatePortal() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: string;
      data: { status?: string; project_id?: string | null; expires_at?: string | null; settings?: Record<string, unknown> };
    }) => updatePortal(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["portals"] });
    },
  });
}

export function useAddPortalMessage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: addPortalMessage,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["portals", "messages"] });
    },
  });
}
