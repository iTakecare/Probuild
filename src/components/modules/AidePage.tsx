"use client";

import React from "react";
import Link from "next/link";
import {
  LayoutDashboard,
  Building2,
  Ruler,
  Layers,
  Users,
  FileSearch,
  TrendingUp,
  Calendar,
  FileText,
  Shield,
  ClipboardCheck,
} from "lucide-react";
import { clsx } from "clsx";

type ModuleCard = {
  title: string;
  role: string;
  href?: string;
  icon: React.ElementType;
  connections: string[];
  does: string[];
  status?: "en_place" | "a_completer";
};

const modules: ModuleCard[] = [
  {
    title: "Dashboard global",
    role: "Centre de pilotage strategique (KPI, retards, marge, projets a risque).",
    href: "/",
    icon: LayoutDashboard,
    connections: ["Finances", "Planning", "Validations architecte", "Alertes sous-traitants"],
    does: ["Recalcule la marge globale", "Met en avant les actions urgentes", "Acces rapide aux projets"],
    status: "en_place",
  },
  {
    title: "Gestion des chantiers",
    role: "Creation et structuration d'un projet (budget, intervenants, cloture).",
    href: "/chantiers",
    icon: Building2,
    connections: ["Lots", "Metre IA", "Planning", "Sous-traitants"],
    does: ["Genere l'architecture de base", "Cree une base financiere initiale", "Active les modules lies"],
    status: "en_place",
  },
  {
    title: "Metre IA",
    role: "Analyse des plans et calcul des quantites (m2, m3, ml).",
    href: "/metre",
    icon: Ruler,
    connections: ["Lots", "Sous-traitants", "Estimations financieres"],
    does: ["Calcule des quantites", "Arrondis automatiques", "Detection d'incoherences"],
    status: "a_completer",
  },
  {
    title: "Structure des lots",
    role: "Organisation par corps de metier et taches.",
    href: "/lots",
    icon: Layers,
    connections: ["Metre IA", "Planning", "Sous-traitants", "Marge"],
    does: ["Structure le chantier", "Base de consultation", "Base budgetaire"],
    status: "a_completer",
  },
  {
    title: "Consultation sous-traitants",
    role: "Envoi des dossiers aux entreprises et suivi des reponses.",
    href: "/sous-traitants",
    icon: Users,
    connections: ["Plans", "Fiches techniques", "Cahier des charges", "Portail sous-traitant"],
    does: ["Genere un dossier", "Lien securise", "Trace reponses"],
    status: "a_completer",
  },
  {
    title: "Analyse automatique des devis",
    role: "Comparaison intelligente des offres sous-traitants.",
    href: "/analyse-devis",
    icon: FileSearch,
    connections: ["Marge", "Budget chantier", "Planning lot"],
    does: ["Classe les offres", "Calcule l'impact financier", "Aide a choisir le gagnant"],
    status: "a_completer",
  },
  {
    title: "Simulation marge & rentabilite",
    role: "Pilotage de la rentabilite (par lot et globale).",
    href: "/marge",
    icon: TrendingUp,
    connections: ["Devis", "Budget client", "Avenants"],
    does: ["Marge par lot", "Marge globale", "Simulations"],
    status: "a_completer",
  },
  {
    title: "Planning chantier",
    role: "Organisation du temps (Gantt, dependances, alertes).",
    href: "/planning",
    icon: Calendar,
    connections: ["Lots", "Sous-traitants", "Dashboard retards"],
    does: ["Ajustements", "Alertes retards"],
    status: "en_place",
  },
  {
    title: "Portail client",
    role: "Transparence client (budget, avenants, echeances, questions).",
    href: "/portail",
    icon: Shield,
    connections: ["Finances", "Planning", "Avenants"],
    does: ["Affiche solde restant", "Affiche echeances"],
    status: "a_completer",
  },
  {
    title: "Reception",
    role: "Cloture (PV, reserves, signature).",
    href: "/reception",
    icon: ClipboardCheck,
    connections: ["Statut chantier", "DIU"],
    does: ["PV de reception", "Reserves"],
    status: "a_completer",
  },
  {
    title: "DIU automatique",
    role: "Compilation finale (plans, fiches techniques, attestations).",
    href: "/diu",
    icon: FileText,
    connections: ["Plans", "Fiches techniques", "Attestations"],
    does: ["Dossier complet", "Export PDF"],
    status: "a_completer",
  },
];

const flow = [
  "Dashboard",
  "Chantier",
  "Metre IA",
  "Lots",
  "Sous-traitants",
  "Devis",
  "Marge",
  "Planning",
  "Facturation",
  "Reception",
  "DIU",
];

export default function AidePage() {
  return (
    <div className="space-y-6 animate-fadeIn">
      <div className="glass-card p-6">
        <h2 className="text-lg font-semibold text-white">Architecture globale BuildFlow</h2>
          <p className="text-sm text-slate-400 mt-2 max-w-3xl">
            BuildFlow est pense comme un ecosysteme connecte: chaque module lit les donnees des autres,
            met a jour les indicateurs automatiquement et alimente la suite du flux. Objectif: aucune
            donnee n&apos;est saisie deux fois.
          </p>

        <div className="mt-4 flex flex-wrap gap-2">
          {flow.map((step, idx) => (
            <div
              key={step}
              className={clsx(
                "px-3 py-1.5 rounded-full border text-xs font-semibold",
                "bg-dashboard-card border-dashboard-border text-slate-300"
              )}
              title={`Etape ${idx + 1}`}
            >
              {step}
            </div>
          ))}
        </div>

        <div className="mt-4 text-xs text-slate-500">
          Details complets: <span className="font-mono">/Users/itakecare/Documents/Probuild/ARCHITECTURE.md</span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {modules.map((m) => (
          <div key={m.title} className="glass-card p-6">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-dashboard-card border border-dashboard-border flex items-center justify-center">
                <m.icon className="w-5 h-5 text-accent-blue" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-semibold text-white truncate">{m.title}</h3>
                  <span
                    className={clsx(
                      "text-[10px] font-bold px-2 py-0.5 rounded-full",
                      m.status === "en_place"
                        ? "bg-green-500/10 text-green-400"
                        : "bg-orange-500/10 text-orange-400"
                    )}
                  >
                    {m.status === "en_place" ? "EN PLACE" : "A COMPLETER"}
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-1">{m.role}</p>

                <div className="mt-3">
                  <p className="text-[10px] font-semibold text-slate-600 uppercase tracking-wider">
                    Connexions
                  </p>
                  <div className="mt-1 flex flex-wrap gap-2">
                    {m.connections.map((c) => (
                      <span
                        key={c}
                        className="text-[11px] px-2 py-1 rounded-lg bg-dashboard-card border border-dashboard-border text-slate-300"
                      >
                        {c}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="mt-3">
                  <p className="text-[10px] font-semibold text-slate-600 uppercase tracking-wider">
                    Ce que ca fait
                  </p>
                  <ul className="mt-1 space-y-1">
                    {m.does.map((d) => (
                      <li key={d} className="text-xs text-slate-500">
                        - {d}
                      </li>
                    ))}
                  </ul>
                </div>

                {m.href && (
                  <div className="mt-4">
                    <Link href={m.href} className="btn-secondary text-xs">
                      Ouvrir le module
                    </Link>
                  </div>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
