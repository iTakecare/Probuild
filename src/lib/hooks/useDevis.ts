import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  getDevisList,
  getDevis,
  createDevis,
  updateDevis,
  deleteDevis,
  addDevisItem,
  updateDevisItem,
  deleteDevisItem,
  getDevisStats,
} from "@/lib/api/devis";
import { useAuth } from "./useAuth";
import type { DevisInsert, DevisUpdate, DevisItemInsert, DevisFilters } from "@/lib/types";

export function useDevisList(filters: DevisFilters = {}) {
  const { companyId } = useAuth();
  return useQuery({
    queryKey: ["devis", "list", companyId, filters],
    queryFn: () => getDevisList(companyId!, filters),
    enabled: !!companyId,
  });
}

export function useDevis(id: string | undefined) {
  return useQuery({
    queryKey: ["devis", "detail", id],
    queryFn: () => getDevis(id!),
    enabled: !!id,
  });
}

export function useDevisStats() {
  const { companyId } = useAuth();
  return useQuery({
    queryKey: ["devis", "stats", companyId],
    queryFn: () => getDevisStats(companyId!),
    enabled: !!companyId,
  });
}

export function useCreateDevis() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: DevisInsert) => createDevis(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["devis"] });
    },
  });
}

export function useUpdateDevis() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: DevisUpdate }) => updateDevis(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["devis"] });
    },
  });
}

export function useDeleteDevis() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteDevis(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["devis"] });
    },
  });
}

export function useAddDevisItem() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: DevisItemInsert) => addDevisItem(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["devis"] });
    },
  });
}

export function useUpdateDevisItem() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<DevisItemInsert> }) =>
      updateDevisItem(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["devis"] });
    },
  });
}

export function useDeleteDevisItem() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteDevisItem(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["devis"] });
    },
  });
}
