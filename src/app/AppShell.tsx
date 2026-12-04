/**
 * Coquille de l'application : menu latéral (selon le rôle interne), sélecteur d'entreprise, version.
 * Les entrées des modules viennent de src/modules/registry.ts : rien à modifier ici pour en ajouter une.
 */
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { Building2, HardHat, LayoutDashboard, LogOut, Menu, Settings as SettingsIcon, Sparkles, Users, X } from "lucide-react";
import { t } from "@/i18n";
import { cn } from "@/lib/utils";
import { useAuth } from "@/app/auth";
import { useOrg } from "@/app/org";
import { STAFF_ROLES } from "@/domain/types";
import { moduleNav } from "@/modules/registry";
import { ThemeSwitch } from "@/components/ThemeSwitch";
import type { NavEntry } from "@/modules/types";

const CORE_NAV: NavEntry[] = [
  { to: "/app", labelKey: "nav.dashboard", icon: LayoutDashboard, order: 10 },
  { to: "/app/chantiers", labelKey: "nav.projects", icon: HardHat, order: 20 },
  { to: "/app/partenaires", labelKey: "nav.partners", icon: Users, order: 80 },
  { to: "/app/parametres", labelKey: "nav.settings", icon: SettingsIcon, order: 90 },
];

/** Vrai quand une version plus récente que celle qui tourne a été déployée. */
function useNewVersion() {
  const [stale, setStale] = useState(false);
  useEffect(() => {
    let stop = false;
    const check = async () => {
      try {
        const res = await fetch(`/version.json?ts=${Date.now()}`, { cache: "no-store" });
        if (!res.ok) return;
        const { version } = (await res.json()) as { version?: string };
        if (!stop && version && version !== __APP_VERSION__) setStale(true);
      } catch {
        /* hors ligne : on réessaiera */
      }
    };
    const id = window.setInterval(check, 10 * 60_000);
    const onFocus = () => void check();
    window.addEventListener("focus", onFocus);
    return () => {
      stop = true;
      window.clearInterval(id);
      window.removeEventListener("focus", onFocus);
    };
  }, []);
  return stale;
}

export function AppShell({ children }: { children: ReactNode }) {
  const { email, signOut } = useAuth();
  const { org, role, accesses, setOrgId, profile } = useOrg();
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const stale = useNewVersion();

  useEffect(() => setOpen(false), [location.pathname]);

  const nav = useMemo(
    () => [...CORE_NAV, ...moduleNav].filter((n) => !n.roles || (role && n.roles.includes(role))).sort((a, b) => a.order - b.order),
    [role],
  );
  const staffAccesses = accesses.filter((a) => STAFF_ROLES.includes(a.membership.role));

  const sidebar = (
    <div className="flex h-full flex-col">
      <Link to="/app" className="flex items-center gap-2.5 px-5 py-5">
        <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-accent text-accent-fg">
          <HardHat className="h-5 w-5" />
        </span>
        <span className="text-base font-semibold">{t("app.name")}</span>
      </Link>

      <div className="px-3 pb-3">
        <div className="eyebrow px-2 pb-1.5">{t("nav.organization")}</div>
        {staffAccesses.length > 1 ? (
          <select className="input" value={org?.id ?? ""} onChange={(e) => setOrgId(e.target.value)} aria-label={t("nav.switchOrganization")}>
            {staffAccesses.map((a) => (
              <option key={a.org.id} value={a.org.id}>
                {a.org.name}
              </option>
            ))}
          </select>
        ) : (
          <div className="flex items-center gap-2 rounded-xl bg-surface-2 px-3 py-2 text-sm font-medium">
            <Building2 className="h-4 w-4 shrink-0 text-muted" />
            <span className="truncate">{org?.name}</span>
          </div>
        )}
      </div>

      <nav className="flex-1 space-y-0.5 overflow-y-auto px-3">
        {nav.map((n) => (
          <NavLink
            key={n.to}
            to={n.to}
            end={n.to === "/app"}
            className={({ isActive }) =>
              cn("flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors", isActive ? "bg-accent/10 text-accent" : "text-muted hover:bg-surface-2 hover:text-fg")
            }
          >
            <n.icon className="h-4 w-4 shrink-0" />
            {t(n.labelKey)}
          </NavLink>
        ))}
      </nav>

      <div className="border-t border-line/70 p-3">
        <NavLink to="/app/nouveautes" className="flex items-center gap-3 rounded-xl px-3 py-2 text-sm text-muted hover:bg-surface-2 hover:text-fg">
          <Sparkles className="h-4 w-4" />
          <span className="flex-1">{t("nav.news")}</span>
          <span className="num text-xs text-faint">v{__APP_VERSION__}</span>
        </NavLink>
        <div className="px-3 py-1.5">
          <ThemeSwitch compact />
        </div>
        <div className="mt-1 flex items-center gap-2 px-3 py-2">
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-medium">{profile?.full_name || email}</div>
            <div className="truncate text-xs text-muted">{role ? t(`roles.org.${role}`) : ""}</div>
          </div>
          <button type="button" className="btn-ghost h-8 w-8 px-0" onClick={() => void signOut()} aria-label={t("nav.signOut")} title={t("nav.signOut")}>
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-bg text-fg">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-line/70 bg-surface lg:block">{sidebar}</aside>

      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-line/70 bg-surface px-4 py-3 lg:hidden">
        <Link to="/app" className="flex items-center gap-2 font-semibold">
          <HardHat className="h-5 w-5 text-accent" />
          {t("app.name")}
        </Link>
        <button type="button" className="btn-ghost h-9 w-9 px-0" onClick={() => setOpen(true)} aria-label={t("nav.menu")}>
          <Menu className="h-5 w-5" />
        </button>
      </header>
      {open && (
        <div className="fixed inset-0 z-40 bg-black/40 lg:hidden" onClick={() => setOpen(false)}>
          <aside className="relative h-full w-72 max-w-[85vw] bg-surface" onClick={(e) => e.stopPropagation()}>
            <button type="button" className="btn-ghost absolute right-3 top-4 h-9 w-9 px-0" onClick={() => setOpen(false)} aria-label={t("common.close")}>
              <X className="h-5 w-5" />
            </button>
            {sidebar}
          </aside>
        </div>
      )}

      <main className="lg:pl-64">
        {stale && (
          <div className="flex items-center justify-center gap-3 bg-accent px-4 py-2 text-sm text-accent-fg">
            {t("app.newVersion")}
            <button type="button" className="rounded-full bg-white/20 px-3 py-0.5 font-medium hover:bg-white/30" onClick={() => window.location.reload()}>
              {t("app.reload")}
            </button>
          </div>
        )}
        <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</div>
      </main>
    </div>
  );
}
