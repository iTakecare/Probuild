"use client";

import React, { useEffect } from "react";
import { useRouter, usePathname } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useAuthStore } from "@/lib/stores/authStore";
import type { UserProfile, Company } from "@/lib/types";
import { applyThemePreference, getStoredThemePreference, normalizeThemePreference, setStoredThemePreference } from "@/lib/theme";

export default function AuthProvider({ children }: { children: React.ReactNode }) {
  const supabase = createClient();
  const router = useRouter();
  const pathname = usePathname();
  const { setUser, setProfile, setCompany, setLoading, reset } = useAuthStore();

  useEffect(() => {
    const initAuth = async () => {
      setLoading(true);
      try {
        const { data: { user } } = await supabase.auth.getUser();

        if (user) {
          setUser(user);

          // Fetch profile
          const { data: profile } = await supabase
            .from("user_profiles")
            .select("*")
            .eq("id", user.id)
            .single();

          if (profile) {
            setProfile(profile as UserProfile);

            // Apply theme from profile settings if user has no local preference yet.
            try {
              const stored = getStoredThemePreference();
              if (!stored) {
                const pref = normalizeThemePreference((profile as any).settings?.theme);
                if (pref) {
                  setStoredThemePreference(pref);
                  applyThemePreference(pref);
                }
              }
            } catch {
              // ignore
            }

            // Fetch company
            if (profile.company_id) {
              const { data: company } = await supabase
                .from("companies")
                .select("*")
                .eq("id", profile.company_id)
                .single();

              if (company) {
                setCompany(company as Company);
              }
            }
          }
        }
      } catch (error) {
        console.error("Auth init error:", error);
      } finally {
        setLoading(false);
      }
    };

    initAuth();

    // Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        if (event === "SIGNED_OUT") {
          reset();
          router.push("/login");
        } else if (event === "SIGNED_IN" && session?.user) {
          setUser(session.user);
          // Re-fetch profile on sign in
          const { data: profile } = await supabase
            .from("user_profiles")
            .select("*")
            .eq("id", session.user.id)
            .single();

          if (profile) {
            setProfile(profile as UserProfile);

            // Same behavior after sign-in.
            try {
              const stored = getStoredThemePreference();
              if (!stored) {
                const pref = normalizeThemePreference((profile as any).settings?.theme);
                if (pref) {
                  setStoredThemePreference(pref);
                  applyThemePreference(pref);
                }
              }
            } catch {
              // ignore
            }

            if (profile.company_id) {
              const { data: company } = await supabase
                .from("companies")
                .select("*")
                .eq("id", profile.company_id)
                .single();
              if (company) setCompany(company as Company);
            }
          }
        }
      }
    );

    return () => {
      subscription.unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <>{children}</>;
}
