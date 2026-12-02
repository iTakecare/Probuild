"use client";

import React from "react";
import Link from "next/link";
import {
  Euro,
  Building2,
  FileText,
  TrendingUp,
  Clock,
  AlertTriangle,
} from "lucide-react";
import StatCard from "./StatCard";
import RevenueChart from "./RevenueChart";
import ProjectsChart from "./ProjectsChart";
import RecentActivity from "./RecentActivity";
import UpcomingTasks from "./UpcomingTasks";
import QuickActions from "./QuickActions";
import AlertesCritiques from "./AlertesCritiques";
import { useAuth } from "@/lib/hooks/useAuth";
import { useFinancialStats } from "@/lib/hooks/useReports";
import { useDevisStats } from "@/lib/hooks/useDevis";
import { useDashboardInsights } from "@/lib/hooks/useDashboard";
import { clsx } from "clsx";

export default function DashboardPage() {
  const { fullName, profile } = useAuth();
  const userRole = profile?.role || "admin";
  const { data: financialStats, isLoading: loadingFinancial } = useFinancialStats();
  const { data: devisStats, isLoading: loadingDevis } = useDevisStats();
  const { data: insights, isLoading: loadingInsights } = useDashboardInsights();

  const isLoading = loadingFinancial || loadingDevis || loadingInsights;

  // Calculs stats
  const ca = financialStats?.totalCA || 0;
  const devisEnCours = devisStats
    ? devisStats.total - devisStats.accepte - devisStats.refuse
    : 0;
  const chantiersActifs = financialStats?.activeProjects || 0;
  const margeGlobale = financialStats?.margin || 0;
  const projetsARisque = insights?.projectsAtRisk?.length || 0;
  const retards = insights?.overdueTasks?.length || 0;
  const validationsEnAttente = insights?.architectPendingCount || 0;
  const consultationsEnRetard = insights?.subcontractorOverdueCount || 0;

  // Formatage CA
  const formatCA = (amount: number) => {
    if (amount >= 1000000) return `${(amount / 1000000).toFixed(1).replace('.', ',')} M€`;
    if (amount >= 1000) return `${Math.round(amount / 1000)} K€`;
    return `${Math.round(amount)} €`;
  };

  const urgentCount = insights?.urgentCount || 0;

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Welcome Banner */}
      <div className="glass-card p-6 bg-gradient-to-r from-accent-blue/5 via-accent-purple/5 to-transparent">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold text-white">
              Bonjour, {fullName || "Utilisateur"}
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              Voici un résumé de votre activité.
              {urgentCount > 0 && (
                <>
                  {" "}Vous avez{" "}
                  <span className="text-accent-blue font-semibold">
                    {urgentCount} action{urgentCount > 1 ? "s" : ""} urgente{urgentCount > 1 ? "s" : ""}
                  </span>
                </>
              )}
              {chantiersActifs > 0 && (
                <>
                  {" "}et{" "}
                  <span className="text-accent-orange font-semibold">
                    {chantiersActifs} chantier{chantiersActifs > 1 ? "s" : ""} actif{chantiersActifs > 1 ? "s" : ""}
                  </span>
                  .
                </>
              )}
            </p>
            {(validationsEnAttente > 0 || consultationsEnRetard > 0) && (
              <div className="mt-2 flex flex-wrap gap-2">
                {validationsEnAttente > 0 && (
                  <Link
                    href="/portail-architecte"
                    className="text-xs font-semibold px-3 py-1 rounded-full bg-orange-500/10 text-orange-300 border border-orange-500/10 hover:border-orange-500/30 transition-colors"
                  >
                    {validationsEnAttente} validation{validationsEnAttente > 1 ? "s" : ""} architecte en attente
                  </Link>
                )}
                {consultationsEnRetard > 0 && (
                  <Link
                    href="/sous-traitants"
                    className="text-xs font-semibold px-3 py-1 rounded-full bg-red-500/10 text-red-300 border border-red-500/10 hover:border-red-500/30 transition-colors"
                  >
                    {consultationsEnRetard} consultation{consultationsEnRetard > 1 ? "s" : ""} sous-traitant en retard
                  </Link>
                )}
              </div>
            )}
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500">
              {new Date().toLocaleDateString("fr-FR", {
                weekday: "long",
                year: "numeric",
                month: "long",
                day: "numeric",
              })}
            </span>
          </div>
        </div>
      </div>

      {/* Stats Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="glass-card p-6 animate-pulse">
              <div className="h-11 w-11 bg-slate-700/50 rounded-xl mb-4" />
              <div className="h-8 w-24 bg-slate-700/50 rounded mb-2" />
              <div className="h-4 w-20 bg-slate-700/30 rounded" />
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6 gap-4">
          <StatCard
            title="Chiffre d'affaires"
            value={formatCA(ca)}
            change={ca > 0 ? `${formatCA(financialStats?.totalPaid || 0)} encaissé` : "—"}
            changeType={ca > 0 ? "up" : "neutral"}
            icon={Euro}
            color="blue"
            subtitle="total facturé"
          />
          <StatCard
            title="Marge globale"
            value={`${margeGlobale.toFixed(1)}%`}
            change={ca > 0 ? `Coût: ${formatCA(financialStats?.totalActualCost || 0)}` : "—"}
            changeType={margeGlobale >= 20 ? "up" : margeGlobale >= 0 ? "neutral" : "down"}
            icon={TrendingUp}
            color="green"
            subtitle="moyenne"
          />
          <StatCard
            title="Chantiers actifs"
            value={String(chantiersActifs)}
            change={`${financialStats?.terminatedProjects || 0} terminé${(financialStats?.terminatedProjects || 0) > 1 ? "s" : ""}`}
            changeType={chantiersActifs > 0 ? "up" : "neutral"}
            icon={Building2}
            color="green"
          />
          <StatCard
            title="Devis en cours"
            value={String(devisEnCours)}
            change={`${devisStats?.total || 0} total`}
            changeType={devisEnCours > 0 ? "up" : "neutral"}
            icon={FileText}
            color="purple"
            subtitle={`${devisStats?.accepte || 0} accepté${(devisStats?.accepte || 0) > 1 ? "s" : ""}`}
          />
          <StatCard
            title="Projets à risque"
            value={String(projetsARisque)}
            change={projetsARisque > 0 ? "à surveiller" : "RAS"}
            changeType={projetsARisque > 0 ? "down" : "up"}
            icon={AlertTriangle}
            color="orange"
            subtitle="retards / marge"
          />
          <StatCard
            title="Retards"
            value={String(retards)}
            change={retards > 0 ? "tâches en retard" : "Aucun retard"}
            changeType={retards > 0 ? "down" : "up"}
            icon={Clock}
            color="red"
          />
        </div>
      )}

      {/* Alertes Critiques */}
      <AlertesCritiques />

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <RevenueChart />
        <ProjectsChart />
      </div>

      {/* Risk Projects */}
      <div className="glass-card p-6">
        <div className="flex items-center justify-between mb-5">
          <div>
            <h3 className="text-sm font-semibold text-white">Projets à risque</h3>
            <p className="text-xs text-slate-500 mt-0.5">Retards, dépassements et marges faibles</p>
          </div>
          <Link
            href="/chantiers"
            className="text-xs text-accent-blue hover:text-blue-400 font-medium transition-colors"
          >
            Voir tous les chantiers
          </Link>
        </div>

        {!insights || insights.projectsAtRisk.length === 0 ? (
          <div className="text-center py-8 text-slate-500">
            <p className="text-sm">Aucun projet à risque détecté</p>
            <p className="text-xs mt-1">Les alertes apparaîtront ici automatiquement.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {insights.projectsAtRisk.map((p) => (
              <Link
                key={p.id}
                href={`/chantiers/${p.id}`}
                className="p-4 rounded-xl bg-dashboard-card border border-dashboard-border hover:bg-dashboard-cardHover transition-colors"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white truncate">{p.name}</p>
                    <p className="text-xs text-slate-600 mt-1 truncate">
                      {(p.riskReasons || []).join(" • ")}
                    </p>
                  </div>
                  <span
                    className={clsx(
                      "text-[10px] font-bold px-2 py-0.5 rounded-full",
                      p.progress >= 80
                        ? "bg-green-500/10 text-green-400"
                        : p.progress >= 50
                        ? "bg-blue-500/10 text-blue-400"
                        : "bg-orange-500/10 text-orange-400"
                    )}
                  >
                    {p.progress}%
                  </span>
                </div>
                <div className="mt-3 flex items-center justify-between text-[11px] text-slate-600">
                  <span>Budget: <span className="text-slate-400">{formatCA(p.budget || 0)}</span></span>
                  <span>Dépensé: <span className="text-slate-400">{formatCA(p.spent || 0)}</span></span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>

      {/* Bottom Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <UpcomingTasks />
        </div>
        <QuickActions />
      </div>

      {/* Activity */}
      <RecentActivity />
    </div>
  );
}
