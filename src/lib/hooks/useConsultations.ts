import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "./useAuth";
import {
  getConsultations,
  getConsultation,
  createConsultation,
  updateConsultation,
  deleteConsultation,
  sendConsultationInvitations,
  type ConsultationFilters,
} from "@/lib/api/consultations";

export function useConsultations(filters: ConsultationFilters = {}) {
  const { companyId } = useAuth();
  return useQuery({
    queryKey: ["subcontractor", "consultations", "list", companyId, filters],
    queryFn: () => getConsultations(companyId!, filters),
    enabled: !!companyId,
  });
}

export function useConsultation(id: string | undefined) {
  return useQuery({
    queryKey: ["subcontractor", "consultations", "detail", id],
    queryFn: () => getConsultation(id!),
    enabled: !!id,
  });
}

export function useCreateConsultation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createConsultation,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["subcontractor", "consultations"] });
    },
  });
}

export function useUpdateConsultation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Record<string, unknown> }) => updateConsultation(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["subcontractor", "consultations"] });
    },
  });
}

export function useDeleteConsultation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteConsultation(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["subcontractor", "consultations"] });
    },
  });
}

export function useSendConsultationInvitations() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (consultationId: string) => sendConsultationInvitations(consultationId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["subcontractor", "consultations"] });
    },
  });
}

