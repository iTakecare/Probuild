import { useQuery } from "@tanstack/react-query";
import { useAuth } from "./useAuth";
import { getDashboardInsights } from "@/lib/api/dashboard";

export function useDashboardInsights() {
  const { companyId } = useAuth();
  return useQuery({
    queryKey: ["dashboard", "insights", companyId],
    queryFn: () => getDashboardInsights(companyId!),
    enabled: !!companyId,
  });
}

