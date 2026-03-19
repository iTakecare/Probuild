import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "./useAuth";
import {
  getSubcontractorInvitations,
  updateSubcontractorInvitation,
  type SubcontractorInvitationFilters,
} from "@/lib/api/subcontractorInvitations";

export function useSubcontractorInvitations(filters: SubcontractorInvitationFilters = {}) {
  const { companyId } = useAuth();
  return useQuery({
    queryKey: ["subcontractor", "invitations", "list", companyId, filters],
    queryFn: () => getSubcontractorInvitations(companyId!, filters),
    enabled: !!companyId,
  });
}

export function useUpdateSubcontractorInvitation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: any }) => updateSubcontractorInvitation(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["subcontractor", "invitations"] });
      queryClient.invalidateQueries({ queryKey: ["subcontractor", "consultations"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });
}

