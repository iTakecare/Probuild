/**
 * Entreprise courante : les entreprises de l'utilisateur, celle qu'il a choisie, son rôle interne et ses droits.
 * Les droits calculés ici ne servent qu'à l'affichage ; la base (RLS) reste seule juge.
 */
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { run } from "@/lib/db";
import { useAuth } from "@/app/auth";
import type { Membership, Organization, OrgRole, Profile } from "@/domain/types";
import { STAFF_ROLES } from "@/domain/types";

const LS_ORG = "buildflow.orgId";

export interface OrgAccess {
  membership: Membership;
  org: Organization;
}

interface OrgState {
  loading: boolean;
  profile: Profile | null;
  /** Toutes les appartenances actives de l'utilisateur */
  accesses: OrgAccess[];
  /** Entreprise courante (null : aucun accès interne) */
  org: Organization | null;
  role: OrgRole | null;
  setOrgId: (id: string) => void;
  /** Personnel de bureau : lit les tables métier */
  isStaff: boolean;
  isAdmin: boolean;
  /** Écrit dans les chantiers (administrateur, conducteur, chef de chantier) */
  canEdit: boolean;
  /** Prix des sous-traitants, consultations, bons de commande */
  canSeeCosts: boolean;
  canEditCosts: boolean;
  /** Factures et paiements */
  canSeeInvoicing: boolean;
}

const Ctx = createContext<OrgState | null>(null);

export function OrgProvider({ children }: { children: ReactNode }) {
  const { userId } = useAuth();
  const [orgId, setOrgIdState] = useState<string | null>(() => {
    try {
      return localStorage.getItem(LS_ORG);
    } catch {
      return null;
    }
  });

  const { data, isLoading } = useQuery({
    queryKey: ["me", userId],
    enabled: !!userId,
    queryFn: async () => {
      const [profile, memberships] = await Promise.all([
        run<Profile | null>(supabase.from("profiles").select("*").eq("id", userId!).maybeSingle()),
        run<(Membership & { org: Organization })[]>(supabase.from("memberships").select("*, org:organizations(*)").eq("user_id", userId!).eq("active", true)),
      ]);
      return { profile, accesses: memberships.filter((m) => m.org).map(({ org, ...membership }) => ({ org, membership: membership as Membership })) };
    },
  });

  const accesses = useMemo(() => (data?.accesses ?? []).slice().sort((a, b) => a.org.name.localeCompare(b.org.name)), [data]);
  // Par défaut : la première entreprise où l'on est du personnel de bureau, sinon la première tout court.
  const current = accesses.find((a) => a.org.id === orgId) ?? accesses.find((a) => STAFF_ROLES.includes(a.membership.role)) ?? accesses[0] ?? null;

  useEffect(() => {
    if (current && current.org.id !== orgId) setOrgIdState(current.org.id);
  }, [current, orgId]);

  const value = useMemo<OrgState>(() => {
    const role = current?.membership.role ?? null;
    return {
      loading: !!userId && isLoading,
      profile: data?.profile ?? null,
      accesses,
      org: current?.org ?? null,
      role,
      setOrgId: (id) => {
        setOrgIdState(id);
        try {
          localStorage.setItem(LS_ORG, id);
        } catch {
          /* ignore */
        }
      },
      isStaff: !!role && STAFF_ROLES.includes(role),
      isAdmin: role === "admin",
      canEdit: role === "admin" || role === "works_manager" || role === "site_manager",
      canSeeCosts: role === "admin" || role === "works_manager" || role === "accountant",
      canEditCosts: role === "admin" || role === "works_manager",
      canSeeInvoicing: role === "admin" || role === "accountant",
    };
  }, [userId, isLoading, data, accesses, current]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useOrg = () => {
  const o = useContext(Ctx);
  if (!o) throw new Error("useOrg must be used within OrgProvider");
  return o;
};

/** Entreprise courante, quand la page est rendue sous AppRoot (qui garantit qu'elle existe). */
export const useCurrentOrg = () => {
  const { org } = useOrg();
  if (!org) throw new Error("Aucune entreprise courante");
  return org;
};
