import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  getDocuments,
  getFolders,
  createFolder,
  uploadDocument,
  deleteDocument,
  getFolderCounts,
} from "@/lib/api/documents";
import { useAuth } from "./useAuth";
import type { DocumentFilters } from "@/lib/types";

export function useDocuments(filters: DocumentFilters = {}) {
  const { companyId } = useAuth();
  return useQuery({
    queryKey: ["documents", "list", companyId, filters],
    queryFn: () => getDocuments(companyId!, filters),
    enabled: !!companyId,
  });
}

export function useFolders(parentId?: string | null) {
  const { companyId } = useAuth();
  return useQuery({
    queryKey: ["folders", companyId, parentId],
    queryFn: () => getFolders(companyId!, parentId),
    enabled: !!companyId,
  });
}

export function useFolderCounts() {
  const { companyId } = useAuth();
  return useQuery({
    queryKey: ["folders", "counts", companyId],
    queryFn: () => getFolderCounts(companyId!),
    enabled: !!companyId,
  });
}

export function useCreateFolder() {
  const queryClient = useQueryClient();
  const { companyId } = useAuth();
  return useMutation({
    mutationFn: (data: { name: string; parent_id?: string; project_id?: string }) =>
      createFolder({ ...data, company_id: companyId! }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["folders"] });
    },
  });
}

export function useUploadDocument() {
  const queryClient = useQueryClient();
  const { companyId } = useAuth();
  return useMutation({
    mutationFn: ({
      file,
      metadata,
    }: {
      file: File;
      metadata: { folder_id?: string; project_id?: string; category?: string; uploaded_by?: string };
    }) => uploadDocument(companyId!, file, metadata),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["documents"] });
      queryClient.invalidateQueries({ queryKey: ["folders", "counts"] });
    },
  });
}

export function useDeleteDocument() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, filePath }: { id: string; filePath: string }) => deleteDocument(id, filePath),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["documents"] });
      queryClient.invalidateQueries({ queryKey: ["folders", "counts"] });
    },
  });
}
