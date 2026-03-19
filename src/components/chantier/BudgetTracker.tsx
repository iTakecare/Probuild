"use client";

import React, { useMemo } from "react";
import { Euro, TrendingUp, AlertTriangle, ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip } from "recharts";
import { useProjectLots } from "@/lib/hooks/useLots";
import { formatCurrency, formatCurrencyCompact } from "@/lib/utils/format";
import LoadingSkeleton from "@/components/ui/LoadingSkeleton";
import { clsx } from "clsx";

function marginPercent(budget: number, spent: number) {
  if (!budget || budget <= 0) return 0;
  return ((budget - spent) / budget) * 100;
}

export default function BudgetTracker({ projectId }: { projectId: string }) {
  const { data: lots = [], isLoading } = useProjectLots(projectId);

  const stats = useMemo(() => {
    const rows = (lots as any[]).map((l: any) => {
      const budget = Number(l.budget || 0);
      const spent = Number(l.spent || 0);
      return {
        id: l.id,
        name: l.name,
        budget,
        spent,
        delta: budget - spent,
        marginPct: marginPercent(budget, spent),
      };
    });

    const totalBudget = rows.reduce((sum, r) => sum + r.budget, 0);
    const totalSpent = rows.reduce((sum, r) => sum + r.spent, 0);
    const overspentLots = rows.filter((r) => r.budget > 0 && r.spent > r.budget).length;

    return { rows, totalBudget, totalSpent, overspentLots };
  }, [lots]);

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-white">Budget tracker</p>
          <p className="text-xs text-slate-500 mt-0.5">Suivi budget vs dépenses par lot</p>
        </div>
        <Link className="btn-secondary text-xs" href="/marge">
          Marge & rentabilité <ArrowUpRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="glass-card p-4">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Euro className="w-3.5 h-3.5" />
            Budget total
          </div>
          <p className="text-xl font-bold text-white mt-1">{formatCurrency(stats.totalBudget)}</p>
        </div>
        <div className="glass-card p-4">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Euro className="w-3.5 h-3.5" />
            Dépense totale
          </div>
          <p className="text-xl font-bold text-white mt-1">{formatCurrency(stats.totalSpent)}</p>
        </div>
        <div className="glass-card p-4">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            {stats.overspentLots > 0 ? <AlertTriangle className="w-3.5 h-3.5 text-orange-400" /> : <TrendingUp className="w-3.5 h-3.5 text-green-400" />}
            Lots en dépassement
          </div>
          <p className={clsx("text-xl font-bold mt-1", stats.overspentLots > 0 ? "text-orange-400" : "text-green-400")}>
            {stats.overspentLots}
          </p>
        </div>
      </div>

      {isLoading ? (
        <LoadingSkeleton variant="table" count={6} />
      ) : stats.rows.length === 0 ? (
        <div className="glass-card p-10 text-center text-slate-500">
          <p className="text-sm">Aucun lot</p>
          <p className="text-xs mt-1">Créez des lots pour suivre le budget par corps de métier.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 glass-card p-6">
            <p className="text-sm font-semibold text-white">Budget vs dépense</p>
            <p className="text-xs text-slate-500 mt-0.5">Lecture rapide par lot</p>
            <div className="h-[260px] mt-4">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.rows} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e2235" vertical={false} />
                  <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: "#64748b", fontSize: 10 }} interval={0} height={50} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fill: "#64748b", fontSize: 11 }} tickFormatter={(v) => `${(v / 1000).toFixed(0)}k`} />
                  <Tooltip
                    content={({ active, payload, label }: any) => {
                      if (!active || !payload?.length) return null;
                      const b = payload.find((p: any) => p.dataKey === "budget")?.value || 0;
                      const s = payload.find((p: any) => p.dataKey === "spent")?.value || 0;
                      return (
                        <div className="bg-dashboard-card border border-dashboard-border rounded-xl p-3 shadow-xl">
                          <p className="text-xs font-semibold text-white mb-2">{label}</p>
                          <p className="text-xs text-slate-400">Budget: <span className="text-white font-semibold">{formatCurrencyCompact(b)}</span></p>
                          <p className="text-xs text-slate-400">Dépense: <span className="text-white font-semibold">{formatCurrencyCompact(s)}</span></p>
                        </div>
                      );
                    }}
                  />
                  <Bar dataKey="budget" name="Budget" fill="#3b82f6" radius={[6, 6, 0, 0]} barSize={22} />
                  <Bar dataKey="spent" name="Dépense" fill="#ef4444" radius={[6, 6, 0, 0]} barSize={22} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="glass-card p-6">
            <p className="text-sm font-semibold text-white">Top risques</p>
            <p className="text-xs text-slate-500 mt-0.5">Dépassements et marges faibles</p>
            <div className="mt-4 space-y-2">
              {stats.rows
                .slice()
                .sort((a, b) => (a.delta === b.delta ? b.spent - a.spent : a.delta - b.delta))
                .slice(0, 6)
                .map((r) => (
                  <div key={r.id} className="p-3 rounded-xl bg-dashboard-card border border-dashboard-border">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-semibold text-white truncate">{r.name}</p>
                      <span className={clsx("text-[10px] font-bold px-2 py-0.5 rounded-full", r.delta < 0 ? "bg-red-500/10 text-red-300" : "bg-green-500/10 text-green-300")}>
                        {r.marginPct.toFixed(0)}%
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 mt-1">
                      {formatCurrencyCompact(r.spent)} / {formatCurrencyCompact(r.budget)}{" "}
                      <span className={clsx("font-semibold", r.delta < 0 ? "text-red-300" : "text-slate-300")}>
                        ({r.delta < 0 ? "-" : "+"}{formatCurrencyCompact(Math.abs(r.delta))})
                      </span>
                    </p>
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

