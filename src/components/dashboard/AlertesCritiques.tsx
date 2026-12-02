"use client";

import React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Clock,
  TrendingDown,
  FileText,
  Users,
  Calendar,
  ChevronRight,
  Bell,
  Shield,
} from "lucide-react";
import { clsx } from "clsx";

interface Alerte {
  id: string;
  type: "retard" | "budget" | "document" | "sous-traitant" | "delai" | "validation";
  severity: "critique" | "warning" | "info";
  title: string;
  description: string;
  project?: string;
  href: string;
  date: string;
}

const SEVERITY_CONFIG = {
  critique: {
    color: "border-red-200 bg-red-50",
    iconColor: "text-red-500",
    dot: "bg-red-500",
    badge: "bg-red-100 text-red-700",
  },
  warning: {
    color: "border-orange-200 bg-orange-50",
    iconColor: "text-orange-500",
    dot: "bg-orange-500",
    badge: "bg-orange-100 text-orange-700",
  },
  info: {
    color: "border-blue-200 bg-blue-50",
    iconColor: "text-blue-500",
    dot: "bg-blue-500",
    badge: "bg-blue-100 text-blue-700",
  },
};

const TYPE_ICONS = {
  retard: Clock,
  budget: TrendingDown,
  document: FileText,
  "sous-traitant": Users,
  delai: Calendar,
  validation: Shield,
};

// Demo alerts - will be replaced by real data
const DEMO_ALERTES: Alerte[] = [
  {
    id: "1",
    type: "retard",
    severity: "critique",
    title: "Retard gros œuvre - Villa Moderno",
    description: "Phase fondations en retard de 5 jours. Impact sur le planning global.",
    project: "Villa Moderno",
    href: "/chantiers",
    date: "2026-03-20",
  },
  {
    id: "2",
    type: "budget",
    severity: "warning",
    title: "Dépassement budget lot Électricité",
    description: "Le lot Électricité dépasse le budget prévu de 12% (+3 200 €).",
    project: "Résidence Panorama",
    href: "/marge",
    date: "2026-03-19",
  },
  {
    id: "3",
    type: "sous-traitant",
    severity: "warning",
    title: "Offre sous-traitant expirée",
    description: "L'offre de Menuiserie Martin a expiré le 15/03. Relancer ou sélectionner une alternative.",
    project: "Villa Moderno",
    href: "/sous-traitants",
    date: "2026-03-18",
  },
  {
    id: "4",
    type: "validation",
    severity: "info",
    title: "Validation architecte en attente",
    description: "2 factures en attente de visa de l'architecte depuis 7 jours.",
    href: "/portail-architecte",
    date: "2026-03-17",
  },
  {
    id: "5",
    type: "document",
    severity: "info",
    title: "Documents DIU manquants",
    description: "3 fiches techniques manquantes pour le lot Plomberie.",
    project: "Résidence Panorama",
    href: "/diu",
    date: "2026-03-16",
  },
];

export default function AlertesCritiques() {
  const alertes = DEMO_ALERTES;
  const critiques = alertes.filter((a) => a.severity === "critique").length;
  const warnings = alertes.filter((a) => a.severity === "warning").length;

  if (alertes.length === 0) return null;

  return (
    <div
      className="rounded-2xl border overflow-hidden"
      style={{
        backgroundColor: "rgb(var(--bg-secondary))",
        borderColor: "rgb(var(--border-color))",
      }}
    >
      {/* Header */}
      <div className="flex items-center justify-between px-6 py-4 border-b" style={{ borderColor: "rgb(var(--border-color))" }}>
        <div className="flex items-center gap-3">
          <div className="relative">
            <Bell className="w-5 h-5" style={{ color: "rgb(var(--text-primary))" }} />
            {critiques > 0 && (
              <span className="absolute -top-1 -right-1 w-3.5 h-3.5 bg-red-500 rounded-full text-[8px] text-white font-bold flex items-center justify-center">
                {critiques}
              </span>
            )}
          </div>
          <div>
            <h3 className="text-sm font-semibold" style={{ color: "rgb(var(--text-primary))" }}>
              Alertes & Notifications
            </h3>
            <p className="text-xs" style={{ color: "rgb(var(--text-muted))" }}>
              {critiques > 0 && (
                <span className="text-red-500 font-medium">{critiques} critique{critiques > 1 ? "s" : ""}</span>
              )}
              {critiques > 0 && warnings > 0 && " · "}
              {warnings > 0 && (
                <span className="text-orange-500 font-medium">{warnings} avertissement{warnings > 1 ? "s" : ""}</span>
              )}
            </p>
          </div>
        </div>
        <button className="text-xs font-medium text-blue-500 hover:text-blue-600 transition-colors">
          Tout marquer lu
        </button>
      </div>

      {/* Alerts List */}
      <div className="divide-y" style={{ borderColor: "rgb(var(--border-color))" }}>
        {alertes.map((alerte) => {
          const sevConf = SEVERITY_CONFIG[alerte.severity];
          const TypeIcon = TYPE_ICONS[alerte.type];

          return (
            <Link
              key={alerte.id}
              href={alerte.href}
              className="flex items-start gap-3 px-6 py-3.5 hover:bg-slate-50 transition-colors group"
            >
              <div className={clsx("w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5", sevConf.badge)}>
                <TypeIcon className="w-4 h-4" />
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <h4 className="text-sm font-medium truncate" style={{ color: "rgb(var(--text-primary))" }}>
                    {alerte.title}
                  </h4>
                  <span className={clsx("text-[10px] font-bold px-1.5 py-0.5 rounded-full flex-shrink-0", sevConf.badge)}>
                    {alerte.severity === "critique" ? "URGENT" : alerte.severity === "warning" ? "ATTENTION" : "INFO"}
                  </span>
                </div>
                <p className="text-xs mt-0.5 line-clamp-1" style={{ color: "rgb(var(--text-muted))" }}>
                  {alerte.description}
                </p>
              </div>

              <div className="flex items-center gap-2 flex-shrink-0">
                <span className="text-[10px]" style={{ color: "rgb(var(--text-muted))" }}>
                  {new Date(alerte.date).toLocaleDateString("fr-BE", { day: "numeric", month: "short" })}
                </span>
                <ChevronRight className="w-4 h-4 opacity-0 group-hover:opacity-100 transition-opacity" style={{ color: "rgb(var(--text-muted))" }} />
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
