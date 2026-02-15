import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "./useAuth";
import { getSuppliers, createSupplier, updateSupplier, deleteSupplier } from "@/lib/api/suppliers";

export function useSuppliers(filters: { search?: string; category?: string; is_active?: boolean; page?: number; limit?: number } = {}) {
  const { companyId } = useAuth();
  return useQuery({
    queryKey: ["suppliers", "list", companyId, filters],
    queryFn: () => getSuppliers(companyId!, filters),
    enabled: !!companyId,
  });
}

export function useCreateSupplier() {
  const { companyId } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: Omit<Parameters<typeof createSupplier>[0], "company_id">) =>
      createSupplier({ ...data, company_id: companyId! }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["suppliers"] });
    },
  });
}

export function useUpdateSupplier() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Record<string, unknown> }) => updateSupplier(id, data as any),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["suppliers"] });
    },
  });
}

export function useDeleteSupplier() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteSupplier(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["suppliers"] });
    },
  });
}

