"use client";

import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useAuthStore } from "@/lib/stores/authStore";
import { getInitials } from "@/lib/utils/format";

export function useAuth() {
  const supabase = createClient();
  const router = useRouter();
  const { user, profile, company, isLoading } = useAuthStore();

  const signOut = async () => {
    await supabase.auth.signOut();
    useAuthStore.getState().reset();
    router.push("/login");
  };

  const fullName = profile
    ? `${profile.first_name} ${profile.last_name}`
    : "";

  const initials = profile
    ? getInitials(profile.first_name, profile.last_name)
    : "";

  const roleLabel = profile?.role
    ? {
        admin: "Administrateur",
        conducteur: "Conducteur de travaux",
        ouvrier: "Ouvrier",
        comptable: "Comptable",
        commercial: "Commercial",
      }[profile.role] || profile.role
    : "";

  return {
    user,
    profile,
    company,
    isLoading,
    signOut,
    fullName,
    initials,
    roleLabel,
    isAdmin: profile?.role === "admin",
    companyId: profile?.company_id || null,
  };
}
