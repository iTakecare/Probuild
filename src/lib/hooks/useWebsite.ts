import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "./useAuth";
import { getWebsitePages, getWebsitePage, createWebsitePage, updateWebsitePage, deleteWebsitePage, getWebsiteLeads, getWebsiteStats } from "@/lib/api/website";

export function useWebsitePages() {
  const { companyId } = useAuth();
  return useQuery({
    queryKey: ["website", "pages", companyId],
    queryFn: () => getWebsitePages(companyId!),
    enabled: !!companyId,
  });
}

export function useWebsitePage(id: string | undefined) {
  return useQuery({
    queryKey: ["website", "page", id],
    queryFn: () => getWebsitePage(id!),
    enabled: !!id,
  });
}

export function useWebsiteStats() {
  const { companyId } = useAuth();
  return useQuery({
    queryKey: ["website", "stats", companyId],
    queryFn: () => getWebsiteStats(companyId!),
    enabled: !!companyId,
  });
}

export function useWebsiteLeads() {
  const { companyId } = useAuth();
  return useQuery({
    queryKey: ["website", "leads", companyId],
    queryFn: () => getWebsiteLeads(companyId!),
    enabled: !!companyId,
  });
}

export function useCreateWebsitePage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createWebsitePage,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["website"] });
    },
  });
}

export function useUpdateWebsitePage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Parameters<typeof updateWebsitePage>[1] }) => updateWebsitePage(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["website"] });
    },
  });
}

export function useDeleteWebsitePage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteWebsitePage(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["website"] });
    },
  });
}
