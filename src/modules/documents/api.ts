/** Requêtes du module Documents (React Query). Clés de cache : [table, chantier]. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { run, uploadFile } from "@/lib/db";
import type { DocumentRow, HandoverItem, Plan, PlanAnnotation, PlanVersion, PlanVersionView } from "./types";

// ----- Documents -----
export const useDocuments = (projectId: string) =>
  useQuery({ queryKey: ["documents", projectId], queryFn: () => run<DocumentRow[]>(supabase.from("documents").select("*").eq("project_id", projectId).order("created_at", { ascending: false })) });

export function useUploadDocuments(orgId: string, projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { files: File[]; values: Partial<DocumentRow> }) => {
      const rows: DocumentRow[] = [];
      for (const file of input.files) {
        const path = await uploadFile(orgId, projectId, input.values.category ?? "other", file);
        const title = input.files.length === 1 && input.values.title ? input.values.title : file.name.replace(/\.[^.]+$/, "");
        rows.push(await run<DocumentRow>(supabase.from("documents").insert({ ...input.values, project_id: projectId, org_id: orgId, title, file_path: path, mime_type: file.type || "", size_bytes: file.size }).select().single()));
      }
      return rows;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["documents", projectId] }),
  });
}

export function useSaveDocument(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...values }: Partial<DocumentRow> & { id: string }) => run<DocumentRow>(supabase.from("documents").update(values).eq("id", id).select().single()),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["documents", projectId] }),
  });
}

export function useDeleteDocument(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (doc: DocumentRow) => {
      await run(supabase.from("documents").delete().eq("id", doc.id).select("id"));
      // Le fichier suit la fiche ; s'il reste (droit de suppression réservé), il n'est plus référencé nulle part.
      await supabase.storage.from("chantiers").remove([doc.file_path]);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["documents", projectId] });
      qc.invalidateQueries({ queryKey: ["handover_items", projectId] });
    },
  });
}

// ----- Plans -----
export const usePlans = (projectId: string) =>
  useQuery({ queryKey: ["plans", projectId], queryFn: () => run<Plan[]>(supabase.from("plans").select("*").eq("project_id", projectId).order("title")) });
export const usePlanVersions = (projectId: string) =>
  useQuery({ queryKey: ["plan_versions", projectId], queryFn: () => run<PlanVersion[]>(supabase.from("plan_versions").select("*").eq("project_id", projectId).order("created_at", { ascending: false })) });
export const usePlanAnnotations = (projectId: string) =>
  useQuery({ queryKey: ["plan_annotations", projectId], queryFn: () => run<PlanAnnotation[]>(supabase.from("plan_annotations").select("*").eq("project_id", projectId).order("number")) });
export const usePlanViews = (projectId: string) =>
  useQuery({ queryKey: ["plan_version_views", projectId], queryFn: () => run<PlanVersionView[]>(supabase.from("plan_version_views").select("*").eq("project_id", projectId).order("first_seen_at")) });

/** Nouveau plan avec sa première version, ou nouvelle version d'un plan existant (l'ancienne passe en « remplacée »). */
export function usePublishPlanVersion(orgId: string, projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { plan?: Plan; planValues?: Partial<Plan>; file: File; index_label: string; author: string; version_date: string }) => {
      const plan = input.plan ?? (await run<Plan>(supabase.from("plans").insert({ ...input.planValues, project_id: projectId, org_id: orgId }).select().single()));
      const path = await uploadFile(orgId, projectId, "plans", input.file);
      const format = /\.pdf$/i.test(input.file.name) || input.file.type === "application/pdf" ? "pdf" : input.file.type.startsWith("image/") ? "image" : (input.file.name.split(".").pop() ?? "other").toLowerCase();
      return run<PlanVersion>(supabase.from("plan_versions").insert({ project_id: projectId, org_id: orgId, plan_id: plan.id, index_label: input.index_label, file_path: path, format, version_date: input.version_date, author: input.author, status: "current" }).select().single());
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["plans", projectId] });
      qc.invalidateQueries({ queryKey: ["plan_versions", projectId] });
    },
  });
}

export function useSavePlan(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...values }: Partial<Plan> & { id: string }) => run<Plan>(supabase.from("plans").update(values).eq("id", id).select().single()),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["plans", projectId] }),
  });
}

export function useSaveAnnotation(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...values }: Partial<PlanAnnotation>) =>
      id
        ? run<PlanAnnotation>(supabase.from("plan_annotations").update(values).eq("id", id).select().single())
        : run<PlanAnnotation>(supabase.from("plan_annotations").insert({ ...values, project_id: projectId }).select().single()),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["plan_annotations", projectId] }),
  });
}

export function useDeleteAnnotation(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => run(supabase.from("plan_annotations").delete().eq("id", id).select("id")),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["plan_annotations", projectId] }),
  });
}

/** Trace l'ouverture d'une version par la personne connectée (sans bloquer l'affichage si la trace échoue). */
export const markPlanVersionSeen = (versionId: string) => supabase.rpc("mark_plan_version_seen", { p_version: versionId }).then(() => undefined, () => undefined);

// ----- Dossier de fin de chantier -----
export const useHandoverItems = (projectId: string) =>
  useQuery({ queryKey: ["handover_items", projectId], queryFn: () => run<HandoverItem[]>(supabase.from("handover_items").select("*").eq("project_id", projectId).order("position").order("created_at")) });

export function useSaveHandoverItem(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...values }: Partial<HandoverItem>) =>
      id
        ? run<HandoverItem>(supabase.from("handover_items").update(values).eq("id", id).select().single())
        : run<HandoverItem>(supabase.from("handover_items").insert({ ...values, project_id: projectId }).select().single()),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["handover_items", projectId] }),
  });
}

export function useAddHandoverItems(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (rows: Partial<HandoverItem>[]) => run<HandoverItem[]>(supabase.from("handover_items").insert(rows.map((r) => ({ ...r, project_id: projectId }))).select()),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["handover_items", projectId] }),
  });
}

export function useDeleteHandoverItem(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => run(supabase.from("handover_items").delete().eq("id", id).select("id")),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["handover_items", projectId] }),
  });
}
