"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  getClients,
  getClient,
  createClientApi,
  updateClientApi,
  deleteClient,
  getPipelineCounts,
  updatePipelineStage,
  getClientInteractions,
  addInteraction,
} from "@/lib/api/clients";
import { useAuth } from "./useAuth";
import type { ClientFilters, ClientInsert, ClientUpdate } from "@/lib/types";
import toast from "react-hot-toast";

export function useClients(filters: ClientFilters = {}) {
  const { companyId } = useAuth();

  return useQuery({
    queryKey: ["clients", companyId, filters],
    queryFn: () => getClients(companyId!, filters),
    enabled: !!companyId,
  });
}

export function useClient(id: string) {
  return useQuery({
    queryKey: ["client", id],
    queryFn: () => getClient(id),
    enabled: !!id,
  });
}

export function usePipelineCounts() {
  const { companyId } = useAuth();

  return useQuery({
    queryKey: ["pipeline-counts", companyId],
    queryFn: () => getPipelineCounts(companyId!),
    enabled: !!companyId,
  });
}

export function useCreateClient() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: ClientInsert) => createClientApi(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["clients"] });
      queryClient.invalidateQueries({ queryKey: ["pipeline-counts"] });
      toast.success("Client créé avec succès");
    },
    onError: () => {
      toast.error("Erreur lors de la création du client");
    },
  });
}

export function useUpdateClient() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: ClientUpdate }) => updateClientApi(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["clients"] });
      queryClient.invalidateQueries({ queryKey: ["client"] });
      queryClient.invalidateQueries({ queryKey: ["pipeline-counts"] });
      toast.success("Client mis à jour");
    },
    onError: () => {
      toast.error("Erreur lors de la mise à jour");
    },
  });
}

export function useDeleteClient() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => deleteClient(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["clients"] });
      queryClient.invalidateQueries({ queryKey: ["pipeline-counts"] });
      toast.success("Client désactivé");
    },
    onError: () => {
      toast.error("Erreur lors de la suppression");
    },
  });
}

export function useUpdatePipeline() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, stage }: { id: string; stage: string }) => updatePipelineStage(id, stage),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["clients"] });
      queryClient.invalidateQueries({ queryKey: ["pipeline-counts"] });
    },
  });
}

export function useClientInteractions(clientId: string) {
  return useQuery({
    queryKey: ["client-interactions", clientId],
    queryFn: () => getClientInteractions(clientId),
    enabled: !!clientId,
  });
}

export function useAddInteraction() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: addInteraction,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["client-interactions"] });
      toast.success("Interaction ajoutée");
    },
    onError: () => {
      toast.error("Erreur lors de l'ajout");
    },
  });
}
