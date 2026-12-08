/**
 * Requêtes du socle (React Query). Les modules écrivent les leurs dans src/modules/<module>/api.ts
 * et peuvent réutiliser celles-ci (chantier, lots, postes, carnet, métiers, intervenants).
 * Clés de cache : [table, portée…] — invalider ["items", projectId] après une écriture, par exemple.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { removeFiles, run } from "@/lib/db";
import type { Item, Lot, Membership, Organization, Partner, PriceRegion, PriceWorkType, Profile, Project, ProjectMember, ProjectTotals, Task, Trade } from "@/domain/types";

// ----- Chantiers -----
export const useProjects = (orgId: string) =>
  useQuery({ queryKey: ["projects", orgId], queryFn: () => run<Project[]>(supabase.from("projects").select("*").eq("org_id", orgId).order("created_at", { ascending: false })) });

export const useProjectTotals = (orgId: string) =>
  useQuery({ queryKey: ["project_totals", orgId], queryFn: () => run<ProjectTotals[]>(supabase.from("project_totals").select("*").eq("org_id", orgId)) });

export const useProject = (projectId: string | undefined) =>
  useQuery({ queryKey: ["project", projectId], enabled: !!projectId, queryFn: () => run<Project | null>(supabase.from("projects").select("*").eq("id", projectId!).maybeSingle()) });

export function useSaveProject() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (p: Partial<Project> & { org_id: string }) => {
      const { id, ...values } = p;
      return id
        ? run<Project>(supabase.from("projects").update(values).eq("id", id).select().single())
        : run<Project>(supabase.from("projects").insert(values).select().single());
    },
    onSuccess: (p) => {
      qc.invalidateQueries({ queryKey: ["projects", p.org_id] });
      qc.invalidateQueries({ queryKey: ["project", p.id] });
    },
  });
}

/** Ce que la suppression d'un chantier emporte, et ce qui l'empêche (administrateur). */
export interface ProjectDeleteSummary {
  name: string;
  loge: boolean;
  blockers: Record<string, number>;
  counts: Record<string, number>;
}
export const useProjectDeleteSummary = (projectId: string) =>
  useQuery({ queryKey: ["project_delete_summary", projectId], staleTime: 0, gcTime: 0, queryFn: () => run<ProjectDeleteSummary>(supabase.rpc("project_delete_summary", { p_project: projectId })) });

/** Supprime un chantier (confirmé par son nom), puis retire ses fichiers du stockage. */
export function useDeleteProject() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ project, name }: { project: Project; name: string }) => {
      const out = await run<{ files: string[] }>(supabase.rpc("project_delete", { p_project: project.id, p_name: name }));
      // Le chantier n'existe plus : un fichier resté en stockage n'est plus atteignable, cela n'annule rien.
      await removeFiles(out.files ?? []).catch(() => undefined);
    },
    // Tableau de bord, finances, planning… : toutes les listes de l'entreprise se relisent. La fiche du chantier
    // supprimé et le résumé de sa suppression, eux, ne sont pas relus : l'écran les quitte.
    onSuccess: (_out, { project }) =>
      qc.invalidateQueries({ predicate: (q) => !((q.queryKey[0] === "project" || q.queryKey[0] === "project_delete_summary") && q.queryKey[1] === project.id) }),
  });
}

// ----- Structure : lots et postes -----
export const useLots = (projectId: string) =>
  useQuery({ queryKey: ["lots", projectId], queryFn: () => run<Lot[]>(supabase.from("lots").select("*").eq("project_id", projectId).order("position")) });

export const useItems = (projectId: string) =>
  useQuery({ queryKey: ["items", projectId], queryFn: () => run<Item[]>(supabase.from("items").select("*").eq("project_id", projectId).order("position")) });

// ----- Référentiels de l'entreprise -----
export const useTrades = (orgId: string) =>
  useQuery({ queryKey: ["trades", orgId], staleTime: 5 * 60_000, queryFn: () => run<Trade[]>(supabase.from("trades").select("*").or(`org_id.is.null,org_id.eq.${orgId}`).order("position")) });

export const usePriceRegions = (orgId: string) =>
  useQuery({ queryKey: ["price_regions", orgId], queryFn: () => run<PriceRegion[]>(supabase.from("price_regions").select("*").eq("org_id", orgId).order("position")) });

export const usePriceWorkTypes = (orgId: string) =>
  useQuery({ queryKey: ["price_work_types", orgId], queryFn: () => run<PriceWorkType[]>(supabase.from("price_work_types").select("*").eq("org_id", orgId).order("position")) });

/** Biens de Loge que l'entreprise peut lier à un chantier (recopiés par Overlane ; vide si rien n'est relié). */
export interface LogeProperty { id: string; loge_org_slug: string; loge_property_id: string; label: string; address: string; postal_code: string; city: string }
export const useLogeProperties = (orgId: string) =>
  useQuery({ queryKey: ["loge_properties", orgId], staleTime: 5 * 60_000, queryFn: () => run<LogeProperty[]>(supabase.from("loge_properties").select("id,loge_org_slug,loge_property_id,label,address,postal_code,city").eq("org_id", orgId).order("label")) });

/** Paramètre du pays en vigueur aujourd'hui (TVA, autoliquidation, facturation électronique…). */
export const useCountrySetting = <T,>(country: string, key: string) =>
  useQuery({ queryKey: ["country_setting", country, key], staleTime: 60 * 60_000, queryFn: () => run<T>(supabase.rpc("country_setting", { p_country: country, p_key: key })) });

// ----- Carnet -----
export const usePartners = (orgId: string) =>
  useQuery({ queryKey: ["partners", orgId], queryFn: () => run<Partner[]>(supabase.from("partners").select("*").eq("org_id", orgId).order("name")) });

export const usePartnerTrades = (orgId: string) =>
  useQuery({ queryKey: ["partner_trades", orgId], queryFn: () => run<{ partner_id: string; trade_id: string }[]>(supabase.from("partner_trades").select("partner_id, trade_id").eq("org_id", orgId)) });

export function useSavePartner() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ partner, tradeIds }: { partner: Partial<Partner> & { org_id: string }; tradeIds?: string[] }) => {
      const { id, ...values } = partner;
      const saved = id
        ? await run<Partner>(supabase.from("partners").update(values).eq("id", id).select().single())
        : await run<Partner>(supabase.from("partners").insert(values).select().single());
      if (tradeIds) {
        await run(supabase.from("partner_trades").delete().eq("partner_id", saved.id));
        if (tradeIds.length) await run(supabase.from("partner_trades").insert(tradeIds.map((trade_id) => ({ partner_id: saved.id, trade_id, org_id: saved.org_id }))));
      }
      return saved;
    },
    onSuccess: (p) => {
      qc.invalidateQueries({ queryKey: ["partners", p.org_id] });
      qc.invalidateQueries({ queryKey: ["partner_trades", p.org_id] });
    },
  });
}

// ----- Intervenants d'un chantier -----
export const useProjectMembers = (projectId: string) =>
  useQuery({ queryKey: ["project_members", projectId], queryFn: () => run<ProjectMember[]>(supabase.from("project_members").select("*").eq("project_id", projectId).neq("status", "removed").order("created_at")) });

export const useProjectMemberLots = (projectId: string) =>
  useQuery({ queryKey: ["project_member_lots", projectId], queryFn: () => run<{ member_id: string; lot_id: string }[]>(supabase.from("project_member_lots").select("member_id, lot_id").eq("project_id", projectId)) });

export function useSaveProjectMember(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ member, lotIds }: { member: Partial<ProjectMember> & { project_id: string; org_id: string }; lotIds?: string[] }) => {
      const { id, ...values } = member;
      const saved = id
        ? await run<ProjectMember>(supabase.from("project_members").update(values).eq("id", id).select().single())
        : await run<ProjectMember>(supabase.from("project_members").insert(values).select().single());
      if (lotIds) {
        await run(supabase.from("project_member_lots").delete().eq("member_id", saved.id));
        if (lotIds.length) await run(supabase.from("project_member_lots").insert(lotIds.map((lot_id) => ({ member_id: saved.id, lot_id, project_id: saved.project_id, org_id: saved.org_id }))));
      }
      return saved;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["project_members", projectId] });
      qc.invalidateQueries({ queryKey: ["project_member_lots", projectId] });
    },
  });
}

export function useRemoveProjectMember(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => run(supabase.from("project_members").update({ status: "removed" }).eq("id", id)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["project_members", projectId] }),
  });
}

// ----- Utilisateurs de l'entreprise -----
export type OrgUser = Membership & { profile: Profile | null };
export const useOrgUsers = (orgId: string) =>
  useQuery({
    queryKey: ["org_users", orgId],
    queryFn: async () => {
      const memberships = await run<Membership[]>(supabase.from("memberships").select("*").eq("org_id", orgId).neq("role", "overlane"));
      const profiles = memberships.length ? await run<Profile[]>(supabase.from("profiles").select("*").in("id", memberships.map((m) => m.user_id))) : [];
      return memberships.map((m) => ({ ...m, profile: profiles.find((p) => p.id === m.user_id) ?? null })) as OrgUser[];
    },
  });

export function useSaveMembership(orgId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...values }: Partial<Membership> & { id: string }) => run(supabase.from("memberships").update(values).eq("id", id)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["org_users", orgId] }),
  });
}

export function useSaveOrganization() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...values }: Partial<Organization> & { id: string }) => run<Organization>(supabase.from("organizations").update(values).eq("id", id).select().single()),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["me"] }),
  });
}

// ----- Tâches en attente -----
export const useOpenTasks = (orgId: string) =>
  useQuery({ queryKey: ["tasks", orgId, "open"], queryFn: () => run<Task[]>(supabase.from("tasks").select("*").eq("org_id", orgId).eq("status", "open").order("due_date", { ascending: true, nullsFirst: false }).limit(50)) });

export function useCloseTask(orgId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => run(supabase.from("tasks").update({ status: "done", done_at: new Date().toISOString() }).eq("id", id)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["tasks", orgId] }),
  });
}

// ----- Journal d'audit d'un chantier -----
export interface AuditEntry {
  id: number;
  actor_id: string | null;
  actor_kind: string;
  action: string;
  target_type: string;
  created_at: string;
}
export const useProjectAudit = (projectId: string, limit = 12) =>
  useQuery({ queryKey: ["audit_log", projectId, limit], queryFn: () => run<AuditEntry[]>(supabase.from("audit_log").select("id, actor_id, actor_kind, action, target_type, created_at").eq("project_id", projectId).order("created_at", { ascending: false }).limit(limit)) });

// ----- Classes de prix (régions et types de chantier) -----
export function useSavePriceClass(table: "price_regions" | "price_work_types", orgId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...values }: Partial<PriceRegion> & { id?: string }) =>
      id ? run(supabase.from(table).update(values).eq("id", id)) : run(supabase.from(table).insert({ ...values, org_id: orgId })),
    onSuccess: () => qc.invalidateQueries({ queryKey: [table, orgId] }),
  });
}
