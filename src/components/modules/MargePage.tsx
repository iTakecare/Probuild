"use client";

import React, { useMemo, useState } from "react";
import { TrendingUp, Loader2 } from "lucide-react";
import { clsx } from "clsx";
import { useProjects } from "@/lib/hooks/useChantiers";
import { useProjectLots } from "@/lib/hooks/useLots";
import { formatCurrency, formatCurrencyCompact } from "@/lib/utils/format";
import LoadingSkeleton from "@/components/ui/LoadingSkeleton";

function marginPercent(revenue: number, cost: number) {
  if (!revenue || revenue <= 0) return 0;
  return ((revenue - cost) / revenue) * 100;
}

export default function MargePage() {
  const { data: projectsData, isLoading: loadingProjects } = useProjects({ limit: 200 });
  const [projectId, setProjectId] = useState("");
  const { data: lots = [], isLoading: loadingLots } = useProjectLots(projectId || undefined);

  const projects = projectsData?.data || [];
  const selectedProject = useMemo(
    () => projects.find((p: any) => p.id === projectId) || null,
    [projects, projectId]
  );

  const global = useMemo(() => {
    const revenue = projects.reduce((sum: number, p: any) => sum + (Number(p.budget) || 0), 0);
    const cost = projects.reduce((sum: number, p: any) => sum + (Number(p.spent) || 0), 0);
    return {
      revenue,
      cost,
      marginAmount: revenue - cost,
      marginPct: marginPercent(revenue, cost),
    };
  }, [projects]);

  return (
    <div className="space-y-6 animate-fadeIn">
      <div className="glass-card p-6">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-xl bg-accent-blue/10 flex items-center justify-center">
            <TrendingUp className="w-5 h-5 text-accent-blue" />
          </div>
          <div className="flex-1">
            <h2 className="text-sm font-semibold text-white">Pilotage rentabilite</h2>
            <p className="text-xs text-slate-400 mt-1 max-w-3xl">
              Objectif: calculer la marge par lot et la marge globale, simuler des scenarios, et identifier les chantiers
              a risque. Cette version s&apos;appuie sur les champs budget/depense (projets et lots).
            </p>
          </div>
        </div>
      </div>

      {/* Global KPI */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="glass-card p-5">
          <p className="text-xs text-slate-500">Budget total (vente)</p>
          <p className="text-2xl font-bold text-white mt-1">{formatCurrencyCompact(global.revenue)}</p>
        </div>
        <div className="glass-card p-5">
          <p className="text-xs text-slate-500">Cout total (depense)</p>
          <p className="text-2xl font-bold text-white mt-1">{formatCurrencyCompact(global.cost)}</p>
        </div>
        <div className="glass-card p-5">
          <p className="text-xs text-slate-500">Marge brute</p>
          <p className={clsx("text-2xl font-bold mt-1", global.marginAmount >= 0 ? "text-green-400" : "text-red-400")}>
            {formatCurrencyCompact(global.marginAmount)}
          </p>
        </div>
        <div className="glass-card p-5">
          <p className="text-xs text-slate-500">Marge (%)</p>
          <p className={clsx("text-2xl font-bold mt-1", global.marginPct >= 20 ? "text-green-400" : global.marginPct >= 0 ? "text-orange-400" : "text-red-400")}>
            {global.marginPct.toFixed(1)}%
          </p>
        </div>
      </div>

      {/* Projects table */}
      {loadingProjects ? (
        <LoadingSkeleton variant="table" count={6} />
      ) : projects.length === 0 ? (
        <div className="glass-card p-10 text-center text-slate-500">
          <p className="text-sm">Aucun chantier pour calculer la marge.</p>
        </div>
      ) : (
        <div className="glass-card overflow-hidden">
          <div className="flex items-center justify-between p-6 border-b border-dashboard-border">
            <h3 className="text-sm font-semibold text-white">Marge par chantier</h3>
            <div className="w-72">
              <select value={projectId} onChange={(e) => setProjectId(e.target.value)} className="input-field w-full">
                <option value="">Details par lot...</option>
                {projects.map((p: any) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <table className="w-full">
            <thead>
              <tr className="border-b border-dashboard-border">
                <th className="text-left px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Chantier</th>
                <th className="text-left px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Budget</th>
                <th className="text-left px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Depense</th>
                <th className="text-left px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Marge</th>
                <th className="text-left px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Marge %</th>
              </tr>
            </thead>
            <tbody>
              {projects.map((p: any) => {
                const revenue = Number(p.budget || 0);
                const cost = Number(p.spent || 0);
                const mAmt = revenue - cost;
                const mPct = marginPercent(revenue, cost);
                return (
                  <tr key={p.id} className="table-row">
                    <td className="px-6 py-4">
                      <p className="text-sm font-medium text-white">{p.name}</p>
                      <p className="text-xs text-slate-600">{p.status || ""}</p>
                    </td>
                    <td className="px-6 py-4">
                      <span className="text-sm text-slate-300 font-semibold">{formatCurrency(revenue)}</span>
                    </td>
                    <td className="px-6 py-4">
                      <span className="text-sm text-slate-400">{formatCurrency(cost)}</span>
                    </td>
                    <td className="px-6 py-4">
                      <span className={clsx("text-sm font-bold", mAmt >= 0 ? "text-green-400" : "text-red-400")}>
                        {formatCurrency(mAmt)}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <span className={clsx("text-sm font-bold", mPct >= 20 ? "text-green-400" : mPct >= 0 ? "text-orange-400" : "text-red-400")}>
                        {mPct.toFixed(1)}%
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Lots detail */}
      {projectId && (
        <div className="glass-card overflow-hidden">
          <div className="flex items-center justify-between p-6 border-b border-dashboard-border">
            <div>
              <h3 className="text-sm font-semibold text-white">Marge par lot</h3>
              <p className="text-xs text-slate-500 mt-0.5">{selectedProject?.name || ""}</p>
            </div>
          </div>

          {loadingLots ? (
            <div className="p-10 text-center text-slate-500">
              <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2" />
              <p className="text-sm">Chargement...</p>
            </div>
          ) : (lots as any[]).length === 0 ? (
            <div className="p-10 text-center text-slate-500">
              <p className="text-sm">Aucun lot sur ce chantier</p>
              <p className="text-xs mt-1">Creez les lots pour piloter la marge par corps de metier.</p>
            </div>
          ) : (
            <table className="w-full">
              <thead>
                <tr className="border-b border-dashboard-border">
                  <th className="text-left px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Lot</th>
                  <th className="text-left px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Budget</th>
                  <th className="text-left px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Depense</th>
                  <th className="text-left px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Marge %</th>
                </tr>
              </thead>
              <tbody>
                {(lots as any[]).map((l: any) => {
                  const revenue = Number(l.budget || 0);
                  const cost = Number(l.spent || 0);
                  const mPct = marginPercent(revenue, cost);
                  return (
                    <tr key={l.id} className="table-row">
                      <td className="px-6 py-4">
                        <p className="text-sm font-medium text-white">{l.name}</p>
                        <p className="text-xs text-slate-600">{l.status || ""}</p>
                      </td>
                      <td className="px-6 py-4">
                        <span className="text-sm text-slate-300 font-semibold">{formatCurrency(revenue)}</span>
                      </td>
                      <td className="px-6 py-4">
                        <span className="text-sm text-slate-400">{formatCurrency(cost)}</span>
                      </td>
                      <td className="px-6 py-4">
                        <span className={clsx("text-sm font-bold", mPct >= 20 ? "text-green-400" : mPct >= 0 ? "text-orange-400" : "text-red-400")}>
                          {mPct.toFixed(1)}%
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}
