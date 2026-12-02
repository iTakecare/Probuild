"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  FileText,
  Building2,
  HardHat,
  CheckCircle2,
  FolderOpen,
  Ruler,
  Layers,
  FileSearch,
  TrendingUp,
  ClipboardCheck,
  Brain,
  Globe,
  Shield,
  BarChart3,
  Settings,
  HelpCircle,
  ChevronLeft,
  ChevronRight,
  LogOut,
  Search,
  Workflow,
  Palette,
  FileSignature,
  Bell,
  ClipboardList,
  BadgeCheck,
  MessageSquare,
} from "lucide-react";
import { clsx } from "clsx";
import { useAuth } from "@/lib/hooks/useAuth";

// Roles: admin = tout, conducteur = chantier terrain, comptable = finance, commercial = vente, ouvrier = basique
const ALL_ROLES = ["admin", "conducteur", "comptable", "commercial", "ouvrier"];

interface NavItem {
  id: string;
  label: string;
  icon: React.ElementType;
  href: string;
  badge?: number;
  section?: string;
  roles?: string[]; // si undefined = tout le monde (admin only by default via ALL_ROLES)
}

const navItems: NavItem[] = [
  // PRINCIPAL
  { id: "dashboard", label: "Tableau de bord", icon: LayoutDashboard, href: "/", section: "PRINCIPAL", roles: ALL_ROLES },
  { id: "crm", label: "CRM", icon: Users, href: "/crm", section: "PRINCIPAL", roles: ["admin", "commercial", "comptable"] },
  { id: "devis", label: "Devis & Factures", icon: FileText, href: "/devis", section: "PRINCIPAL", roles: ["admin", "commercial", "comptable"] },
  { id: "messages", label: "Messages", icon: MessageSquare, href: "/messages", section: "PRINCIPAL", roles: ["admin", "conducteur", "commercial"] },
  // CHANTIER
  { id: "chantiers", label: "Chantiers", icon: Building2, href: "/chantiers", section: "CHANTIER", roles: ["admin", "conducteur", "commercial", "ouvrier"] },
  { id: "metre", label: "Métré IA", icon: Ruler, href: "/metre", section: "CHANTIER", roles: ["admin", "conducteur"] },
  { id: "lots", label: "Lots", icon: Layers, href: "/lots", section: "CHANTIER", roles: ["admin", "conducteur"] },
  { id: "sous-traitants", label: "Sous-traitants", icon: Users, href: "/sous-traitants", section: "CHANTIER", roles: ["admin", "conducteur"] },
  { id: "analyse-devis", label: "Analyse devis", icon: FileSearch, href: "/analyse-devis", section: "CHANTIER", roles: ["admin", "commercial"] },
  { id: "book-choix", label: "Book des Choix", icon: Palette, href: "/book-choix", section: "CHANTIER", roles: ["admin", "conducteur", "commercial"] },
  { id: "avenants", label: "Avenants", icon: FileSignature, href: "/avenants", section: "CHANTIER", roles: ["admin", "conducteur", "comptable"] },
  { id: "conducteur", label: "Conducteur", icon: ClipboardList, href: "/conducteur", section: "CHANTIER", roles: ["admin", "conducteur", "ouvrier"] },
  { id: "conformite", label: "Conformité", icon: BadgeCheck, href: "/conformite", section: "CHANTIER", roles: ["admin", "conducteur"] },
  { id: "marge", label: "Marge", icon: TrendingUp, href: "/marge", section: "CHANTIER", roles: ["admin", "comptable"] },
  { id: "planning", label: "Planning", icon: HardHat, href: "/planning", section: "CHANTIER", roles: ["admin", "conducteur", "ouvrier"] },
  { id: "documents", label: "Documents", icon: FolderOpen, href: "/documents", section: "CHANTIER", roles: ["admin", "conducteur", "ouvrier"] },
  { id: "reception", label: "Réception", icon: ClipboardCheck, href: "/reception", section: "CHANTIER", roles: ["admin", "conducteur"] },
  { id: "diu", label: "DIU", icon: FileText, href: "/diu", section: "CHANTIER", roles: ["admin", "conducteur"] },
  // OUTILS
  { id: "ia", label: "Assistant IA", icon: Brain, href: "/ia", section: "OUTILS", roles: ["admin"] },
  { id: "site", label: "Site Internet", icon: Globe, href: "/site", section: "OUTILS", roles: ["admin"] },
  { id: "portail", label: "Portail Client", icon: Shield, href: "/portail", section: "OUTILS", roles: ["admin"] },
  { id: "portail-st", label: "Portail Sous-traitant", icon: HardHat, href: "/portail-sous-traitant", section: "OUTILS", roles: ["admin"] },
  { id: "portail-arch", label: "Portail Architecte", icon: CheckCircle2, href: "/portail-architecte", section: "OUTILS", roles: ["admin"] },
  { id: "rapports", label: "Rapports", icon: BarChart3, href: "/rapports", section: "OUTILS", roles: ["admin", "comptable"] },
];

const bottomItems: NavItem[] = [
  { id: "settings", label: "Paramètres", icon: Settings, href: "/parametres" },
  { id: "help", label: "Aide", icon: HelpCircle, href: "/aide" },
];

export default function Sidebar() {
  const [expanded, setExpanded] = useState(true);
  const pathname = usePathname();
  const { fullName, initials, roleLabel, signOut, profile } = useAuth();
  const userRole = profile?.role || "admin";

  const isActive = (href: string) => {
    if (href === "/") return pathname === "/";
    return pathname.startsWith(href);
  };

  // Filter nav items by user role
  const filteredNavItems = navItems.filter(
    (item) => !item.roles || item.roles.includes(userRole)
  );

  const sections = ["PRINCIPAL", "CHANTIER", "OUTILS"];

  return (
    <aside
      className={clsx(
        "fixed left-0 top-0 h-full z-50 flex flex-col",
        "bg-sidebar-bg border-r border-sidebar-border",
        "transition-all duration-300 ease-in-out",
        expanded ? "w-[260px]" : "w-[72px]"
      )}
    >
      {/* Logo */}
      <div className="flex items-center gap-3 px-5 h-16 border-b border-sidebar-border flex-shrink-0">
        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-accent-blue to-accent-purple flex items-center justify-center flex-shrink-0">
          <Workflow className="w-5 h-5 text-white" />
        </div>
        {expanded && (
          <div className="overflow-hidden">
            <h1 className="text-base font-bold text-white tracking-tight">BuildFlow</h1>
            <p className="text-[10px] text-slate-500 font-medium">PLATEFORME BTP</p>
          </div>
        )}
      </div>

      {/* Search */}
      {expanded && (
        <div className="px-4 py-3">
          <div className="flex items-center gap-2 px-3 py-2 bg-sidebar-hover rounded-xl border border-sidebar-border">
            <Search className="w-4 h-4 text-slate-500" />
            <input
              type="text"
              placeholder="Rechercher..."
              className="bg-transparent text-sm text-slate-300 placeholder-slate-500 outline-none w-full"
            />
            <kbd className="text-[10px] text-slate-600 bg-sidebar-bg px-1.5 py-0.5 rounded font-mono">
              ⌘K
            </kbd>
          </div>
        </div>
      )}

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-2 space-y-1">
        {sections.map((section) => {
          const sectionItems = filteredNavItems.filter((item) => item.section === section);
          if (sectionItems.length === 0) return null;
          return (
            <div key={section} className="mb-3">
              {expanded && (
                <p className="text-[10px] font-semibold text-slate-600 uppercase tracking-wider px-3 mb-2">
                  {section}
                </p>
              )}
              {sectionItems.map((item) => (
                <Link
                  key={item.id}
                  href={item.href}
                  className={clsx(
                    "w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium",
                    "transition-all duration-200",
                    isActive(item.href)
                      ? "text-white bg-accent-blue/10 border border-accent-blue/20 shadow-lg shadow-accent-blue/5"
                      : "text-slate-400 hover:text-white hover:bg-sidebar-hover border border-transparent"
                  )}
                  title={!expanded ? item.label : undefined}
                >
                  <item.icon
                    className={clsx(
                      "w-5 h-5 flex-shrink-0",
                      isActive(item.href) ? "text-accent-blue" : "text-slate-500"
                    )}
                  />
                  {expanded && (
                    <>
                      <span className="flex-1 text-left">{item.label}</span>
                      {item.badge && (
                        <span
                          className={clsx(
                            "text-[10px] font-bold px-2 py-0.5 rounded-full",
                            isActive(item.href)
                              ? "bg-accent-blue text-on-accent"
                              : "bg-sidebar-hover text-slate-400"
                          )}
                        >
                          {item.badge}
                        </span>
                      )}
                    </>
                  )}
                </Link>
              ))}
            </div>
          );
        })}
      </nav>

      {/* Bottom Section */}
      <div className="border-t border-sidebar-border px-3 py-3 space-y-1 flex-shrink-0">
        {bottomItems.map((item) => (
          <Link
            key={item.id}
            href={item.href}
            className={clsx(
              "w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium",
              "text-slate-400 hover:text-white hover:bg-sidebar-hover transition-all duration-200",
              isActive(item.href) && "text-white bg-accent-blue/10 border border-accent-blue/20"
            )}
            title={!expanded ? item.label : undefined}
          >
            <item.icon className="w-5 h-5 text-slate-500 flex-shrink-0" />
            {expanded && <span>{item.label}</span>}
          </Link>
        ))}

        {/* User Profile */}
        {expanded && (
          <div className="flex items-center gap-3 px-3 py-2.5 mt-2 rounded-xl bg-sidebar-hover/50">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-accent-blue to-accent-purple flex items-center justify-center text-white text-xs font-bold">
              {initials || "?"}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-white truncate">{fullName || "Chargement..."}</p>
              <p className="text-[10px] text-slate-500 truncate">{roleLabel || ""}</p>
            </div>
            <button onClick={signOut} title="Déconnexion">
              <LogOut className="w-4 h-4 text-slate-500 cursor-pointer hover:text-red-400 transition-colors" />
            </button>
          </div>
        )}
      </div>

      {/* Collapse Toggle */}
      <button
        onClick={() => setExpanded(!expanded)}
        className="absolute top-20 -right-3 w-6 h-6 bg-sidebar-bg border border-sidebar-border rounded-full flex items-center justify-center text-slate-400 hover:text-white hover:bg-sidebar-hover transition-all z-50"
      >
        {expanded ? <ChevronLeft className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
      </button>
    </aside>
  );
}
