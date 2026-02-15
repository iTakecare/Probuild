"use client";

import React from "react";
import {
  FileText,
  Camera,
  Users,
  Building2,
  Brain,
  ClipboardList,
} from "lucide-react";
import { clsx } from "clsx";
import { useRouter } from "next/navigation";

interface QuickAction {
  id: string;
  label: string;
  icon: React.ElementType;
  color: string;
  bgColor: string;
  href: string;
}

const actions: QuickAction[] = [
  {
    id: "new-devis",
    label: "Nouveau devis",
    icon: FileText,
    color: "text-blue-400",
    bgColor: "bg-blue-500/10 hover:bg-blue-500/20 border-blue-500/10",
    href: "/devis/nouveau",
  },
  {
    id: "new-client",
    label: "Nouveau client",
    icon: Users,
    color: "text-green-400",
    bgColor: "bg-green-500/10 hover:bg-green-500/20 border-green-500/10",
    href: "/crm",
  },
  {
    id: "new-chantier",
    label: "Nouveau chantier",
    icon: Building2,
    color: "text-purple-400",
    bgColor: "bg-purple-500/10 hover:bg-purple-500/20 border-purple-500/10",
    href: "/chantiers/nouveau",
  },
  {
    id: "documents",
    label: "Documents",
    icon: Camera,
    color: "text-orange-400",
    bgColor: "bg-orange-500/10 hover:bg-orange-500/20 border-orange-500/10",
    href: "/documents",
  },
  {
    id: "ask-ia",
    label: "Demander à l'IA",
    icon: Brain,
    color: "text-cyan-400",
    bgColor: "bg-cyan-500/10 hover:bg-cyan-500/20 border-cyan-500/10",
    href: "/ia",
  },
  {
    id: "rapport",
    label: "Rapports",
    icon: ClipboardList,
    color: "text-pink-400",
    bgColor: "bg-pink-500/10 hover:bg-pink-500/20 border-pink-500/10",
    href: "/rapports",
  },
];

export default function QuickActions() {
  const router = useRouter();

  return (
    <div className="glass-card p-6">
      <div className="flex items-center justify-between mb-5">
        <div>
          <h3 className="text-sm font-semibold text-white">Actions rapides</h3>
          <p className="text-xs text-slate-500 mt-0.5">Accès direct aux fonctions principales</p>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3">
        {actions.map((action) => (
          <button
            key={action.id}
            onClick={() => router.push(action.href)}
            className={clsx(
              "flex flex-col items-center gap-2.5 p-4 rounded-xl border transition-all duration-200 group",
              action.bgColor
            )}
          >
            <action.icon className={clsx("w-6 h-6", action.color)} />
            <span className="text-xs font-medium text-slate-300 group-hover:text-white transition-colors text-center">
              {action.label}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
