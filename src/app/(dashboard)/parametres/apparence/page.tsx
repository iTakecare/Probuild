"use client";

import React, { useEffect, useMemo, useState } from "react";
import Header from "@/components/layout/Header";
import { Monitor, Moon, Sun, Loader2 } from "lucide-react";
import { clsx } from "clsx";
import toast from "react-hot-toast";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/lib/hooks/useAuth";
import { useAuthStore } from "@/lib/stores/authStore";
import {
  applyThemePreference,
  getStoredThemePreference,
  setStoredThemePreference,
  type ThemePreference,
} from "@/lib/theme";

const options: Array<{
  id: ThemePreference;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "dark", label: "Oui", description: "Toujours en mode sombre", icon: Moon },
  { id: "light", label: "Non", description: "Toujours en mode clair", icon: Sun },
  { id: "system", label: "Système", description: "Suit les préférences de l'appareil", icon: Monitor },
];

function normalize(value: any): ThemePreference {
  if (value === "dark" || value === "light" || value === "system") return value;
  return "dark";
}

export default function ApparenceRoute() {
  const supabase = createClient();
  const { profile } = useAuth();

  const initial = useMemo<ThemePreference>(() => {
    const stored = getStoredThemePreference();
    if (stored) return stored;
    const fromProfile = (profile as any)?.settings?.theme;
    return normalize(fromProfile);
  }, [profile]);

  const [theme, setTheme] = useState<ThemePreference>(initial);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setTheme(initial);
  }, [initial]);

  const save = async (next: ThemePreference) => {
    setTheme(next);
    setStoredThemePreference(next);
    applyThemePreference(next);

    if (!profile?.id) return;

    setSaving(true);
    try {
      const prevSettings =
        profile.settings && typeof profile.settings === "object" && !Array.isArray(profile.settings)
          ? (profile.settings as any)
          : {};
      const settings = { ...prevSettings, theme: next };

      const { error } = await supabase.from("user_profiles").update({ settings }).eq("id", profile.id);
      if (error) throw error;

      // Keep auth store in sync (no refetch needed).
      useAuthStore.getState().setProfile({ ...(profile as any), settings });
      toast.success("Préférence enregistrée");
    } catch (e: any) {
      toast.error(e?.message || "Erreur lors de l'enregistrement");
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Header title="Apparence" subtitle="Thème sombre: Oui / Non / Système" />
      <div className="p-6 lg:p-8">
        <div className="space-y-6 animate-fadeIn">
          <div className="glass-card p-6">
            <h3 className="text-sm font-semibold text-white">Mode sombre</h3>
            <p className="text-xs text-slate-500 mt-1">
              Le thème s&apos;applique à toute l&apos;application (dashboard). Vous pouvez suivre le réglage de
              l&apos;appareil via <span className="font-mono">Système</span>.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-5">
              {options.map((opt) => {
                const active = theme === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    className={clsx(
                      "text-left p-5 rounded-2xl border transition-all",
                      active
                        ? "bg-accent-blue/10 border-accent-blue/30"
                        : "bg-dashboard-card border-dashboard-border hover:bg-dashboard-cardHover"
                    )}
                    onClick={() => void save(opt.id)}
                    disabled={saving}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div
                          className={clsx(
                            "w-10 h-10 rounded-xl flex items-center justify-center",
                            active ? "bg-accent-blue/15 text-accent-blue" : "bg-dashboard-bg text-slate-500"
                          )}
                        >
                          <opt.icon className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-white">{opt.label}</p>
                          <p className="text-xs text-slate-500 mt-0.5">{opt.description}</p>
                        </div>
                      </div>

                      {active && (
                        <div className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-accent-blue/15 text-accent-blue">
                          Actif
                        </div>
                      )}
                    </div>

                    {saving && active ? (
                      <div className="mt-3 text-xs text-slate-500 flex items-center gap-2">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Enregistrement...
                      </div>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

