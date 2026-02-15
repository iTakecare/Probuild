"use client";

import React from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from "recharts";
import { useProjects } from "@/lib/hooks/useChantiers";
import { Loader2 } from "lucide-react";

const statusConfig: Record<string, { label: string; color: string }> = {
  en_cours: { label: "En cours", color: "#3b82f6" },
  planification: { label: "Planifié", color: "#8b5cf6" },
  pause: { label: "En pause", color: "#f59e0b" },
  termine: { label: "Terminé", color: "#22c55e" },
  annule: { label: "Annulé", color: "#ef4444" },
};

const CustomTooltip = ({ active, payload }: any) => {
  if (active && payload && payload.length) {
    return (
      <div className="bg-dashboard-card border border-dashboard-border rounded-xl p-3 shadow-xl">
        <div className="flex items-center gap-2 text-xs">
          <div
            className="w-2 h-2 rounded-full"
            style={{ backgroundColor: payload[0].payload.color }}
          />
          <span className="text-slate-400">{payload[0].payload.name}:</span>
          <span className="font-semibold text-white">{payload[0].value} chantier{payload[0].value > 1 ? "s" : ""}</span>
        </div>
      </div>
    );
  }
  return null;
};

export default function ProjectsChart() {
  const { data: projectsData, isLoading } = useProjects();

  // Agréger les projets par status
  const projects = (projectsData as any)?.data || projectsData || [];
  const statusCounts: Record<string, number> = {};

  (Array.isArray(projects) ? projects : []).forEach((p: any) => {
    const status = p.status || "planification";
    statusCounts[status] = (statusCounts[status] || 0) + 1;
  });

  const chartData = Object.entries(statusConfig)
    .filter(([key]) => statusCounts[key] && statusCounts[key] > 0)
    .map(([key, config]) => ({
      name: config.label,
      value: statusCounts[key] || 0,
      color: config.color,
    }));

  // Si pas de données, montrer les catégories avec 0
  const displayData = chartData.length > 0
    ? chartData
    : Object.entries(statusConfig).slice(0, 4).map(([, config]) => ({
        name: config.label,
        value: 0,
        color: config.color,
      }));

  const totalProjects = Object.values(statusCounts).reduce((a, b) => a + b, 0);

  return (
    <div className="glass-card p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h3 className="text-sm font-semibold text-white">Chantiers par statut</h3>
          <p className="text-xs text-slate-500 mt-0.5">Vue d&apos;ensemble des projets</p>
        </div>
        <span className="badge-blue">{totalProjects} total</span>
      </div>

      <div className="h-[280px]">
        {isLoading ? (
          <div className="flex items-center justify-center h-full">
            <Loader2 className="w-6 h-6 text-slate-500 animate-spin" />
          </div>
        ) : totalProjects === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-slate-500">
            <p className="text-sm">Aucun chantier</p>
            <p className="text-xs mt-1">Créez votre premier chantier pour voir les statistiques</p>
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={displayData} margin={{ top: 5, right: 5, left: -20, bottom: 0 }}>
              <CartesianGrid
                strokeDasharray="3 3"
                stroke="#1e2235"
                vertical={false}
              />
              <XAxis
                dataKey="name"
                axisLine={false}
                tickLine={false}
                tick={{ fill: "#64748b", fontSize: 10 }}
              />
              <YAxis
                axisLine={false}
                tickLine={false}
                tick={{ fill: "#64748b", fontSize: 11 }}
                allowDecimals={false}
              />
              <Tooltip content={<CustomTooltip />} />
              <Bar dataKey="value" radius={[8, 8, 0, 0]} barSize={40}>
                {displayData.map((entry, index) => (
                  <Cell key={index} fill={entry.color} fillOpacity={0.8} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}
