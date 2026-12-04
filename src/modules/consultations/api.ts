/**
 * Requêtes du module Consultations (React Query). Clés de cache : [table, portée…].
 * Les prix des sous-traitants ne se lisent qu'avec le droit can_see_costs (RLS) : un compte sans ce droit reçoit des listes vides.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { run } from "@/lib/db";
import type { Clause, DocumentRequirement, InterfaceTask, PartnerDocument, PurchaseOrder, PurchaseOrderItem, Tender, TenderInvitation, TenderItem, TenderOffer, TenderOfferItem, TenderQuestion, TokenTender } from "./types";

// ----- Appels d'offres -----
export const useProjectTenders = (projectId: string) =>
  useQuery({ queryKey: ["tenders", projectId], queryFn: () => run<Tender[]>(supabase.from("tenders").select("*").eq("project_id", projectId).order("created_at", { ascending: false })) });

export const useOrgTenders = (orgId: string) =>
  useQuery({ queryKey: ["tenders", "org", orgId], queryFn: () => run<Tender[]>(supabase.from("tenders").select("*").eq("org_id", orgId).order("created_at", { ascending: false }).limit(300)) });

export const useTender = (tenderId: string | undefined) =>
  useQuery({ queryKey: ["tender", tenderId], enabled: !!tenderId, queryFn: () => run<Tender | null>(supabase.from("tenders").select("*").eq("id", tenderId!).maybeSingle()) });

export const useTenderItems = (tenderId: string) =>
  useQuery({ queryKey: ["tender_items", tenderId], queryFn: () => run<TenderItem[]>(supabase.from("tender_items").select("*").eq("tender_id", tenderId).order("position")) });

export const useTenderInvitations = (tenderId: string) =>
  useQuery({ queryKey: ["tender_invitations", tenderId], queryFn: () => run<TenderInvitation[]>(supabase.from("tender_invitations").select("*").eq("tender_id", tenderId).order("created_at")) });

/** Invitations d'un chantier ou de toute l'entreprise, en version légère (listes : nombre de consultés, de réponses, relances dues). */
export type InvitationSummary = Pick<TenderInvitation, "id" | "tender_id" | "partner_id" | "status" | "sent_at" | "last_reminder_at">;
export const useInvitationSummaries = (scope: "project" | "org", id: string) =>
  useQuery({
    queryKey: ["tender_invitations", scope, id],
    queryFn: () => run<InvitationSummary[]>(supabase.from("tender_invitations").select("id, tender_id, partner_id, status, sent_at, last_reminder_at").eq(scope === "project" ? "project_id" : "org_id", id).limit(5000)),
  });

export const useTenderOffers = (tenderId: string) =>
  useQuery({ queryKey: ["tender_offers", tenderId], queryFn: () => run<TenderOffer[]>(supabase.from("tender_offers").select("*").eq("tender_id", tenderId).order("version")) });

export const useTenderOfferItems = (tenderId: string, offerIds: string[]) =>
  useQuery({
    queryKey: ["tender_offer_items", tenderId, offerIds.join(",")],
    enabled: offerIds.length > 0,
    queryFn: () => run<TenderOfferItem[]>(supabase.from("tender_offer_items").select("*").in("offer_id", offerIds)),
  });

export const useTenderQuestions = (tenderId: string) =>
  useQuery({ queryKey: ["tender_questions", tenderId], queryFn: () => run<TenderQuestion[]>(supabase.from("tender_questions").select("*").eq("tender_id", tenderId).order("asked_at")) });

export const useTenderClauseIds = (tenderId: string) =>
  useQuery({ queryKey: ["tender_clauses", tenderId], queryFn: async () => (await run<{ clause_id: string }[]>(supabase.from("tender_clauses").select("clause_id").eq("tender_id", tenderId))).map((x) => x.clause_id) });

export interface NewTender {
  tender: Pick<Tender, "project_id" | "lot_id" | "number" | "title" | "description" | "origin" | "deadline" | "reminder_every_days" | "public_qa" | "partial_allowed" | "clauses_acceptance_required" | "target_margin_pct">;
  items: Pick<TenderItem, "item_id" | "code" | "label" | "unit" | "quantity" | "description" | "position">[];
  partnerIds: string[];
  clauseIds: string[];
}

/** Crée l'appel d'offres en brouillon, avec la copie figée de ses postes, ses consultés et ses clauses. */
export function useCreateTender() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ tender, items, partnerIds, clauseIds }: NewTender) => {
      const created = await run<Tender>(supabase.from("tenders").insert(tender).select().single());
      const common = { tender_id: created.id, project_id: created.project_id, org_id: created.org_id };
      try {
        if (items.length) await run(supabase.from("tender_items").insert(items.map((i) => ({ ...i, ...common }))));
        if (partnerIds.length) await run(supabase.from("tender_invitations").insert(partnerIds.map((partner_id) => ({ partner_id, ...common }))));
        if (clauseIds.length) await run(supabase.from("tender_clauses").insert(clauseIds.map((clause_id) => ({ clause_id, ...common }))));
      } catch (e) {
        // Rien à moitié : un appel d'offres sans ses postes ne doit pas rester.
        await supabase.from("tenders").delete().eq("id", created.id);
        throw e;
      }
      return created;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["tenders"] }),
  });
}

export function useUpdateTender() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...values }: Partial<Tender> & { id: string }) => run<Tender>(supabase.from("tenders").update(values).eq("id", id).select().single()),
    onSuccess: (tender) => {
      qc.invalidateQueries({ queryKey: ["tenders"] });
      qc.invalidateQueries({ queryKey: ["tender", tender.id] });
    },
  });
}

export function useDeleteTender() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => run(supabase.from("tenders").delete().eq("id", id)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["tenders"] }),
  });
}

export function useAddInvitations(tender: Pick<Tender, "id" | "project_id" | "org_id">) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (partnerIds: string[]) =>
      run(supabase.from("tender_invitations").insert(partnerIds.map((partner_id) => ({ partner_id, tender_id: tender.id, project_id: tender.project_id, org_id: tender.org_id })))),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["tender_invitations"] }),
  });
}

export function useRemoveInvitation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => run(supabase.from("tender_invitations").delete().eq("id", id)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["tender_invitations"] }),
  });
}

/** Lien personnel d'un consulté : la base rend le jeton en clair une seule fois ; on en fait l'adresse à transmettre. */
export function useInviteLink(tenderId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ invitationId, reminder }: { invitationId: string; reminder?: { count: number } }) => {
      const token = await run<string>(supabase.rpc("tender_invite_link", { p_invitation: invitationId }));
      if (reminder) await run(supabase.from("tender_invitations").update({ last_reminder_at: new Date().toISOString(), reminder_count: reminder.count + 1 }).eq("id", invitationId));
      return `${window.location.origin}/p/${token}`;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["tender_invitations"] });
      qc.invalidateQueries({ queryKey: ["tender", tenderId] });
      qc.invalidateQueries({ queryKey: ["tenders"] });
    },
  });
}

export function useMarkNotified() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (invitationId: string) => run(supabase.from("tender_invitations").update({ not_retained_notified_at: new Date().toISOString() }).eq("id", invitationId)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["tender_invitations"] }),
  });
}

export function useAnswerQuestion(tenderId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, answer }: { id: string; answer: string }) => {
      const { data } = await supabase.auth.getUser();
      return run(supabase.from("tender_questions").update({ answer, answered_at: new Date().toISOString(), answered_by: data.user?.id ?? null }).eq("id", id));
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["tender_questions", tenderId] }),
  });
}

export function useDecideChange(tenderId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ offerId, accept }: { offerId: string; accept: boolean }) => run(supabase.rpc("tender_decide_change", { p_offer: offerId, p_accept: accept })),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["tender_offers", tenderId] });
      qc.invalidateQueries({ queryKey: ["tender_offer_items", tenderId] });
    },
  });
}

export function useAward(tender: Pick<Tender, "id" | "project_id">) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (p: { offerId: string; createOrder: boolean; updateBudget: boolean; documentKinds: string[] }) =>
      run<string | null>(supabase.rpc("tender_award", { p_offer: p.offerId, p_create_order: p.createOrder, p_update_budget: p.updateBudget, p_document_kinds: p.documentKinds })),
    onSuccess: () => {
      for (const key of ["tenders", "tender_offers", "tender_invitations", "purchase_orders", "document_requirements"]) qc.invalidateQueries({ queryKey: [key] });
      qc.invalidateQueries({ queryKey: ["tender", tender.id] });
      qc.invalidateQueries({ queryKey: ["lots", tender.project_id] });
      qc.invalidateQueries({ queryKey: ["items", tender.project_id] });
      // Le sous-traitant retenu entre dans l'équipe du chantier.
      qc.invalidateQueries({ queryKey: ["project_members", tender.project_id] });
      qc.invalidateQueries({ queryKey: ["project_member_lots", tender.project_id] });
    },
  });
}

/** Annule l'attribution : la consultation est rouverte, on peut consulter d'autres entreprises et attribuer à nouveau. */
export function useUnaward(tender: Pick<Tender, "id" | "project_id">) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (reason: string) => run(supabase.rpc("tender_unaward", { p_tender: tender.id, p_reason: reason })),
    onSuccess: () => {
      for (const key of ["tenders", "tender_offers", "tender_offer_items", "tender_invitations", "purchase_orders", "document_requirements"]) qc.invalidateQueries({ queryKey: [key] });
      for (const key of ["tender", "tender_items"]) qc.invalidateQueries({ queryKey: [key, tender.id] });
      for (const key of ["lots", "items", "project_members", "project_member_lots"]) qc.invalidateQueries({ queryKey: [key, tender.project_id] });
    },
  });
}

/** Le sous-traitant retenu a été prévenu (message envoyé par BuildFlow ou par vos soins). */
export function useMarkAwardNotified() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (invitationId: string) => run(supabase.from("tender_invitations").update({ awarded_notified_at: new Date().toISOString() }).eq("id", invitationId)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["tender_invitations"] }),
  });
}

// ----- Bons de commande -----
export const useProjectOrders = (projectId: string) =>
  useQuery({ queryKey: ["purchase_orders", projectId], queryFn: () => run<PurchaseOrder[]>(supabase.from("purchase_orders").select("*").eq("project_id", projectId).order("created_at", { ascending: false })) });

export const useOrderItems = (orderId: string | null) =>
  useQuery({ queryKey: ["purchase_order_items", orderId], enabled: !!orderId, queryFn: () => run<PurchaseOrderItem[]>(supabase.from("purchase_order_items").select("*").eq("purchase_order_id", orderId!).order("position")) });

export function useUpdateOrder(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...values }: Partial<PurchaseOrder> & { id: string }) => run(supabase.from("purchase_orders").update(values).eq("id", id)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["purchase_orders", projectId] }),
  });
}

// ----- Clauses générales -----
export const useClauses = (orgId: string) =>
  useQuery({ queryKey: ["clauses", orgId], queryFn: () => run<Clause[]>(supabase.from("clauses").select("*").eq("org_id", orgId).order("position").order("title")) });

export function useSaveClause(orgId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...values }: Partial<Clause> & { id?: string }) => (id ? run(supabase.from("clauses").update(values).eq("id", id)) : run(supabase.from("clauses").insert({ ...values, org_id: orgId }))),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["clauses", orgId] }),
  });
}

export function useDeleteClause(orgId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => run(supabase.from("clauses").delete().eq("id", id)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["clauses", orgId] }),
  });
}

// ----- Matrice des interfaces -----
/** Lignes du chantier (projectId) ou modèle de l'entreprise (projectId null). */
export const useInterfaceTasks = (orgId: string, projectId: string | null) =>
  useQuery({
    queryKey: ["interface_tasks", orgId, projectId ?? "model"],
    queryFn: () => {
      const q = supabase.from("interface_tasks").select("*").eq("org_id", orgId);
      return run<InterfaceTask[]>((projectId ? q.eq("project_id", projectId) : q.is("project_id", null)).order("position").order("label"));
    },
  });

export function useSaveInterfaceTasks(orgId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (rows: (Partial<InterfaceTask> & { label: string })[]) => {
      const fresh = rows.filter((r) => !r.id).map((r) => ({ ...r, org_id: orgId }));
      for (const r of rows.filter((x) => x.id)) {
        const { id, ...values } = r;
        await run(supabase.from("interface_tasks").update(values).eq("id", id!));
      }
      if (fresh.length) await run(supabase.from("interface_tasks").insert(fresh));
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["interface_tasks", orgId] }),
  });
}

export function useDeleteInterfaceTask(orgId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => run(supabase.from("interface_tasks").delete().eq("id", id)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["interface_tasks", orgId] }),
  });
}

// ----- Conformité : documents des sous-traitants -----
export const usePartnerDocuments = (orgId: string) =>
  useQuery({ queryKey: ["partner_documents", orgId], queryFn: () => run<PartnerDocument[]>(supabase.from("partner_documents").select("*").eq("org_id", orgId).order("created_at", { ascending: false })) });

export const useProjectRequirements = (projectId: string) =>
  useQuery({ queryKey: ["document_requirements", projectId], queryFn: () => run<DocumentRequirement[]>(supabase.from("document_requirements").select("*").eq("project_id", projectId).order("requested_at")) });

export const useOrgRequirements = (orgId: string) =>
  useQuery({ queryKey: ["document_requirements", "org", orgId], queryFn: () => run<DocumentRequirement[]>(supabase.from("document_requirements").select("*").eq("org_id", orgId)) });

export function useSavePartnerDocument(orgId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...values }: Partial<PartnerDocument> & { id?: string }) =>
      id ? run<PartnerDocument>(supabase.from("partner_documents").update(values).eq("id", id).select().single()) : run<PartnerDocument>(supabase.from("partner_documents").insert({ ...values, org_id: orgId }).select().single()),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["partner_documents", orgId] }),
  });
}

export function useSaveRequirement() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...values }: Partial<DocumentRequirement> & { id?: string }) =>
      id ? run(supabase.from("document_requirements").update(values).eq("id", id)) : run(supabase.from("document_requirements").upsert(values, { onConflict: "project_id,partner_id,kind", ignoreDuplicates: true })),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["document_requirements"] }),
  });
}

export function useDeleteRequirement() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => run(supabase.from("document_requirements").delete().eq("id", id)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["document_requirements"] }),
  });
}

// ----- Lien personnel du sous-traitant (sans compte) -----
export const useTokenTender = (token: string) =>
  useQuery({ queryKey: ["token_consultations", token], retry: false, queryFn: () => run<TokenTender>(supabase.rpc("token_consultations_get", { p_token: token })) });

export function useTokenAction(token: string) {
  const qc = useQueryClient();
  const done = () => qc.invalidateQueries({ queryKey: ["token_consultations", token] });
  return {
    acceptClauses: useMutation({ mutationFn: (name: string) => run(supabase.rpc("token_consultations_accept_clauses", { p_token: token, p_name: name })), onSuccess: done }),
    submit: useMutation({ mutationFn: (offer: Record<string, unknown>) => run<{ status: string; total: number }>(supabase.rpc("token_consultations_submit", { p_token: token, p_offer: offer })), onSuccess: done }),
    decline: useMutation({ mutationFn: (reason: string) => run(supabase.rpc("token_consultations_decline", { p_token: token, p_reason: reason })), onSuccess: done }),
    ask: useMutation({ mutationFn: (q: { question: string; itemId: string | null }) => run(supabase.rpc("token_consultations_ask", { p_token: token, p_question: q.question, p_tender_item: q.itemId })), onSuccess: done }),
  };
}
