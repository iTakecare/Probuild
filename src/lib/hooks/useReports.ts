import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "./useAuth";
import { getReports, getReport, createReport, deleteReport, getFinancialStats, getMonthlyRevenue } from "@/lib/api/reports";

export function useReports(filters: { type?: string; project_id?: string } = {}) {
  const { companyId } = useAuth();
  return useQuery({
    queryKey: ["reports", companyId, filters],
    queryFn: () => getReports(companyId!, filters),
    enabled: !!companyId,
  });
}

export function useReport(id: string | undefined) {
  return useQuery({
    queryKey: ["reports", "detail", id],
    queryFn: () => getReport(id!),
    enabled: !!id,
  });
}

export function useFinancialStats() {
  const { companyId } = useAuth();
  return useQuery({
    queryKey: ["reports", "financial", companyId],
    queryFn: () => getFinancialStats(companyId!),
    enabled: !!companyId,
  });
}

export function useMonthlyRevenue(year?: number) {
  const { companyId } = useAuth();
  return useQuery({
    queryKey: ["reports", "monthly", companyId, year],
    queryFn: () => getMonthlyRevenue(companyId!, year),
    enabled: !!companyId,
  });
}

export function useCreateReport() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createReport,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["reports"] });
    },
  });
}

export function useDeleteReport() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteReport(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["reports"] });
    },
  });
}
