/** Requêtes du module Portail et échanges (React Query). Clés de cache : [table ou vue, chantier]. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { run } from "@/lib/db";
import type { FinishChoice, FinishOption, MeetingMinutes, Message, Notification, ValidationRequest, ValidationResponse } from "./types";

/** Table ou vue d'un chantier, triée. Les intervenants extérieurs ne lisent que les vues portal_*. */
export function useProjectRows<T>(source: string, projectId: string, order = "created_at", ascending = true, enabled = true) {
  return useQuery({ queryKey: [source, projectId], enabled: enabled && !!projectId, queryFn: () => run<T[]>(supabase.from(source).select("*").eq("project_id", projectId).order(order, { ascending })) });
}

function useRowMutation<V>(keys: string[], projectId: string, fn: (v: V) => Promise<unknown>) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: () => Promise.all(keys.map((k) => qc.invalidateQueries({ queryKey: [k, projectId] }))) });
}

/** Enregistre (insertion sans id, mise à jour sinon) une ligne d'une table du chantier. */
export function useSaveRow<T extends { id?: string }>(table: string, projectId: string, alsoInvalidate: string[] = []) {
  return useRowMutation<Partial<T>>([table, ...alsoInvalidate], projectId, ({ id, ...rest }) => {
    const values = rest as Record<string, unknown>;
    return id ? run<T>(supabase.from(table).update(values).eq("id", id).select().single()) : run<T>(supabase.from(table).insert({ ...values, project_id: projectId }).select().single());
  });
}
export function useDeleteRow(table: string, projectId: string, alsoInvalidate: string[] = []) {
  return useRowMutation<string>([table, ...alsoInvalidate], projectId, (id) => run(supabase.from(table).delete().eq("id", id).select("id")));
}

// ----- Messages -----
export const useMessages = (projectId: string) =>
  useQuery({ queryKey: ["messages", projectId], refetchInterval: 30_000, queryFn: () => run<Message[]>(supabase.from("messages").select("*").eq("project_id", projectId).order("created_at")) });

export function useSendMessage(projectId: string, userId: string | null) {
  return useRowMutation<{ thread: string; member_id?: string | null; lot_id?: string | null; body: string }>(["messages"], projectId, (v) =>
    run<Message>(supabase.from("messages").insert({ project_id: projectId, thread: v.thread, member_id: v.member_id ?? null, lot_id: v.lot_id ?? null, body: v.body, author_id: userId }).select().single()),
  );
}

// ----- Validations -----
export const useValidationRequests = (projectId: string) => useProjectRows<ValidationRequest>("validation_requests", projectId, "created_at", false);
export const useValidationResponses = (projectId: string) => useProjectRows<ValidationResponse>("validation_responses", projectId, "responded_at");
export function useValidationLink(projectId: string) {
  return useRowMutation<{ request: string; member: string }>([], projectId, (v) => run<string>(supabase.rpc("create_validation_link", { p_request: v.request, p_member: v.member })));
}
export function useRespondValidation(projectId: string) {
  return useRowMutation<{ request: string; decision: "approved" | "refused"; option?: string | null; reason?: string }>(["portal_validation_requests", "portal_validation_responses"], projectId, (v) =>
    run(supabase.rpc("respond_validation", { p_request: v.request, p_decision: v.decision, p_option: v.option ?? null, p_reason: v.reason ?? "" })),
  );
}

// ----- PV de réunion -----
export const useMinutes = (projectId: string) => useProjectRows<MeetingMinutes>("meeting_minutes", projectId, "number", false);

// ----- Choix des finitions -----
export const useFinishChoices = (projectId: string) => useProjectRows<FinishChoice>("finish_choices", projectId, "position");
export const useFinishOptions = (projectId: string) => useProjectRows<FinishOption>("finish_options", projectId, "position");
export function useChooseOption(projectId: string) {
  return useRowMutation<{ choice: string; option: string }>(["portal_finish_choices"], projectId, (v) => run(supabase.rpc("choose_finish_option", { p_choice: v.choice, p_option: v.option })));
}

// ----- Notifications de la personne connectée -----
export const useNotifications = (userId: string | null, projectId?: string) =>
  useQuery({
    queryKey: ["notifications", userId, projectId ?? "all"],
    enabled: !!userId,
    refetchInterval: 60_000,
    queryFn: () => {
      let q = supabase.from("notifications").select("*").eq("user_id", userId!).order("created_at", { ascending: false }).limit(50);
      if (projectId) q = q.eq("project_id", projectId);
      return run<Notification[]>(q);
    },
  });
export function useMarkNotificationsRead(userId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (ids: string[]) => run(supabase.from("notifications").update({ read_at: new Date().toISOString() }).in("id", ids).select("id")),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["notifications", userId] }),
  });
}
