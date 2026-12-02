/**
 * Requêtes du module Devis (React Query). Lots et postes sont la structure vivante du chantier : les autres modules
 * les lisent par useLots / useItems du socle, dont on invalide ici les clés après chaque écriture.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { run } from "@/lib/db";
import type { Item, Lot, PriceRegion } from "@/domain/types";
import type { ImportRow, LibraryItem, Quote, QuoteImport, QuoteSnapshot } from "./types";

/** Écart entre deux positions : laisse la place d'insérer sans tout renuméroter. */
export const STEP = 1000;

function useInvalidateStructure(projectId: string, orgId: string) {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ["lots", projectId] });
    qc.invalidateQueries({ queryKey: ["items", projectId] });
    qc.invalidateQueries({ queryKey: ["project_totals", orgId] });
  };
}

// ----- Lots -----
export function useSaveLot(projectId: string, orgId: string) {
  const done = useInvalidateStructure(projectId, orgId);
  return useMutation({
    mutationFn: ({ id, ...values }: Partial<Lot>) =>
      id ? run<Lot>(supabase.from("lots").update(values).eq("id", id).select().single()) : run<Lot>(supabase.from("lots").insert({ ...values, project_id: projectId }).select().single()),
    onSuccess: done,
  });
}
export function useDeleteLot(projectId: string, orgId: string) {
  const done = useInvalidateStructure(projectId, orgId);
  return useMutation({ mutationFn: (id: string) => run(supabase.from("lots").delete().eq("id", id)), onSuccess: done });
}

// ----- Postes et sous-postes -----
export type ItemInput = Partial<Omit<Item, "id" | "org_id" | "project_id">> & { lot_id: string; label: string };

export function useAddItems(projectId: string, orgId: string) {
  const done = useInvalidateStructure(projectId, orgId);
  return useMutation({
    mutationFn: (rows: ItemInput[]) => run<Item[]>(supabase.from("items").insert(rows.map((r) => ({ ...r, project_id: projectId }))).select()),
    onSuccess: done,
  });
}
export function useUpdateItem(projectId: string, orgId: string) {
  const qc = useQueryClient();
  const done = useInvalidateStructure(projectId, orgId);
  return useMutation({
    mutationFn: ({ id, ...values }: Partial<Item> & { id: string }) => run<Item>(supabase.from("items").update(values).eq("id", id).select().single()),
    // La ligne change tout de suite à l'écran ; la base confirme ensuite (ou l'ancienne valeur revient avec l'erreur).
    onMutate: async (patch) => {
      await qc.cancelQueries({ queryKey: ["items", projectId] });
      const previous = qc.getQueryData<Item[]>(["items", projectId]);
      if (previous) qc.setQueryData<Item[]>(["items", projectId], previous.map((i) => (i.id === patch.id ? { ...i, ...patch } : i)));
      return { previous };
    },
    onError: (_e, _p, ctx) => {
      if (ctx?.previous) qc.setQueryData(["items", projectId], ctx.previous);
    },
    onSettled: done,
  });
}

/** Position d'une ligne insérée entre deux voisines ; null quand il n'y a plus de place (il faut alors renuméroter). */
export function positionBetween(prev: number | undefined, next: number | undefined): number | null {
  if (prev === undefined && next === undefined) return STEP;
  if (next === undefined) return prev! + STEP;
  if (prev === undefined) return next - STEP;
  return next - prev >= 2 ? prev + Math.floor((next - prev) / 2) : null;
}
export function useDeleteItem(projectId: string, orgId: string) {
  const done = useInvalidateStructure(projectId, orgId);
  return useMutation({ mutationFn: (id: string) => run(supabase.from("items").delete().eq("id", id)), onSuccess: done });
}
/** Réécrit les positions d'une suite de lignes (lots ou postes) dans l'ordre donné. */
export function useReorder(table: "lots" | "items", projectId: string, orgId: string) {
  const done = useInvalidateStructure(projectId, orgId);
  return useMutation({
    mutationFn: async (ids: string[]) => {
      await Promise.all(ids.map((id, i) => run(supabase.from(table).update({ position: (i + 1) * STEP }).eq("id", id))));
    },
    onSuccess: done,
  });
}

// ----- Bibliothèque -----
export const useLibrary = (orgId: string) =>
  useQuery({ queryKey: ["library_items", orgId], queryFn: () => run<LibraryItem[]>(supabase.from("library_items").select("*").eq("org_id", orgId).order("code").order("label")) });

export function useSaveLibraryItem(orgId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...values }: Partial<LibraryItem>) =>
      id
        ? run<LibraryItem>(supabase.from("library_items").update(values).eq("id", id).select().single())
        : run<LibraryItem>(supabase.from("library_items").insert({ ...values, org_id: orgId }).select().single()),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["library_items", orgId] }),
  });
}
export function useAddLibraryItems(orgId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (rows: Partial<LibraryItem>[]) => run<LibraryItem[]>(supabase.from("library_items").insert(rows.map((r) => ({ ...r, org_id: orgId }))).select()),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["library_items", orgId] }),
  });
}
export function useDeleteLibraryItem(orgId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => run(supabase.from("library_items").delete().eq("id", id)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["library_items", orgId] }),
  });
}

// ----- Classes de prix : ajout, renommage, suppression (le coefficient se règle aussi dans Paramètres) -----
export function usePriceClassAdmin(table: "price_regions" | "price_work_types", orgId: string) {
  const qc = useQueryClient();
  const onSuccess = () => qc.invalidateQueries({ queryKey: [table, orgId] });
  const save = useMutation({
    mutationFn: ({ id, ...values }: Partial<PriceRegion>) => (id ? run(supabase.from(table).update(values).eq("id", id)) : run(supabase.from(table).insert({ ...values, org_id: orgId }))),
    onSuccess,
  });
  const remove = useMutation({ mutationFn: (id: string) => run(supabase.from(table).delete().eq("id", id)), onSuccess });
  return { save, remove };
}

// ----- Devis et versions -----
export const useQuotes = (projectId: string) =>
  useQuery({ queryKey: ["quotes", projectId], queryFn: () => run<Quote[]>(supabase.from("quotes").select("*").eq("project_id", projectId).order("version", { ascending: false })) });

export interface QuoteDraft {
  id?: string;
  number: string;
  version: number;
  title: string;
  presentation: Quote["presentation"];
  nomenclature: Quote["nomenclature"];
  intro: string;
  conditions: string;
  valid_until: string | null;
  snapshot: QuoteSnapshot;
}
export function useSaveQuote(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...q }: QuoteDraft) => {
      const values = { ...q, total_excl: q.snapshot.total_excl, total_vat: q.snapshot.total_vat, total_incl: q.snapshot.total_incl };
      return id
        ? run<Quote>(supabase.from("quotes").update(values).eq("id", id).select().single())
        : run<Quote>(supabase.from("quotes").insert({ ...values, project_id: projectId, status: "draft" }).select().single());
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["quotes", projectId] }),
  });
}
export function useQuoteStatus(projectId: string, orgId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (p: { id: string; status: "sent" | "accepted" | "refused"; name?: string; reason?: string }) =>
      run<Quote>(supabase.rpc("devis_set_quote_status", { p_quote: p.id, p_status: p.status, p_name: p.name ?? "", p_reason: p.reason ?? "" })),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["quotes", projectId] });
      qc.invalidateQueries({ queryKey: ["project", projectId] });
      qc.invalidateQueries({ queryKey: ["projects", orgId] });
    },
  });
}
export function useDeleteQuote(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => run(supabase.from("quotes").delete().eq("id", id).eq("status", "draft")),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["quotes", projectId] }),
  });
}

// ----- Import d'un métré -----
export const useQuoteImports = (projectId: string) =>
  useQuery({ queryKey: ["quote_imports", projectId], queryFn: () => run<QuoteImport[]>(supabase.from("quote_imports").select("*").eq("project_id", projectId).order("created_at", { ascending: false })) });

export function useSaveImport(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (p: { file_name: string; rows: ImportRow[]; status: QuoteImport["status"]; document_id?: string | null }) =>
      run<QuoteImport>(
        supabase
          .from("quote_imports")
          .insert({ ...p, project_id: projectId, validated_at: p.status === "validated" ? new Date().toISOString() : null })
          .select()
          .single(),
      ),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["quote_imports", projectId] }),
  });
}
export function useUpdateImport(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...values }: { id: string; status: QuoteImport["status"]; rows?: ImportRow[] }) =>
      run<QuoteImport>(
        supabase
          .from("quote_imports")
          .update({ ...values, validated_at: values.status === "validated" ? new Date().toISOString() : null })
          .eq("id", id)
          .select()
          .single(),
      ),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["quote_imports", projectId] }),
  });
}
