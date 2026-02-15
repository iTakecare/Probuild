"use client";

import React, { useState } from "react";
import {
  BarChart3,
  Download,
  FileText,
  Plus,
  TrendingUp,
  Euro,
  Building2,
  CheckCircle2,
  Eye,
  Printer,
  Share,
  Loader2,
} from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import { clsx } from "clsx";
import { useReports, useFinancialStats, useMonthlyRevenue, useCreateReport } from "@/lib/hooks/useReports";
import { useAuth } from "@/lib/hooks/useAuth";
import { formatCurrency, formatCurrencyCompact, formatDate } from "@/lib/utils/format";
import LoadingSkeleton from "@/components/ui/LoadingSkeleton";
import EmptyState from "@/components/ui/EmptyState";
import Modal from "@/components/ui/Modal";

const pieData = [
  { name: "Gros œuvre", value: 35, color: "#3b82f6" },
  { name: "Toiture", value: 20, color: "#8b5cf6" },
  { name: "Menuiserie", value: 15, color: "#22c55e" },
  { name: "Électricité", value: 12, color: "#f59e0b" },
  { name: "Plomberie", value: 10, color: "#06b6d4" },
  { name: "Finitions", value: 8, color: "#ef4444" },
];

const CustomTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    return (
      <div className="bg-dashboard-card border border-dashboard-border rounded-xl p-3 shadow-xl">
        <p className="text-xs font-semibold text-white mb-2">{label}</p>
        {payload.map((entry: any, index: number) => (
          <div key={index} className="flex items-center gap-2 text-xs">
            <div className="w-2 h-2 rounded-full" style={{ backgroundColor: entry.color }} />
            <span className="text-slate-400">{entry.name}:</span>
            <span className="font-semibold text-white">{formatCurrencyCompact(entry.value)}</span>
          </div>
        ))}
      </div>
    );
  }
  return null;
};

const reportTypeBadge: Record<string, string> = {
  financier: "bg-blue-500/10 text-blue-400",
  chantier: "bg-green-500/10 text-green-400",
  technique: "bg-purple-500/10 text-purple-400",
  mensuel: "bg-orange-500/10 text-orange-400",
};

export default function RapportsPage() {
  const { companyId } = useAuth();
  const { data: financialStats } = useFinancialStats();
  const { data: monthlyData = [] } = useMonthlyRevenue();
  const { data: reports = [], isLoading } = useReports();
  const createReport = useCreateReport();

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [reportTitle, setReportTitle] = useState("");
  const [reportType, setReportType] = useState("financier");

  const handleCreate = () => {
    if (!reportTitle.trim() || !companyId) return;
    createReport.mutate(
      { company_id: companyId, title: reportTitle, type: reportType, status: "generated" },
      {
        onSuccess: () => {
          setReportTitle("");
          setShowCreateModal(false);
        },
      }
    );
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Quick Stats */}
      <div className="grid grid-cols-4 gap-4">
        <div className="glass-card p-5">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-blue-500/10 flex items-center justify-center">
              <Euro className="w-5 h-5 text-blue-400" />
            </div>
            <div>
              <p className="text-xl font-bold text-white">
                {formatCurrencyCompact(financialStats?.totalCA ?? 0)}
              </p>
              <p className="text-xs text-slate-500">CA total facturé</p>
            </div>
          </div>
        </div>
        <div className="glass-card p-5">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-green-500/10 flex items-center justify-center">
              <TrendingUp className="w-5 h-5 text-green-400" />
            </div>
            <div>
              <p className="text-xl font-bold text-white">
                {(financialStats?.margin ?? 0).toFixed(1)}%
              </p>
              <p className="text-xs text-slate-500">Marge moyenne</p>
            </div>
          </div>
        </div>
        <div className="glass-card p-5">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-purple-500/10 flex items-center justify-center">
              <Building2 className="w-5 h-5 text-purple-400" />
            </div>
            <div>
              <p className="text-xl font-bold text-white">{financialStats?.terminatedProjects ?? 0}</p>
              <p className="text-xs text-slate-500">Chantiers terminés</p>
            </div>
          </div>
        </div>
        <div className="glass-card p-5">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-orange-500/10 flex items-center justify-center">
              <FileText className="w-5 h-5 text-orange-400" />
            </div>
            <div>
              <p className="text-xl font-bold text-white">{(reports as any[]).length}</p>
              <p className="text-xs text-slate-500">Rapports générés</p>
            </div>
          </div>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 glass-card p-6">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h3 className="text-sm font-semibold text-white">CA & Encaissements mensuels</h3>
              <p className="text-xs text-slate-500 mt-0.5">Année {new Date().getFullYear()}</p>
            </div>
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2">
                <div className="w-2.5 h-2.5 rounded-full bg-accent-blue" />
                <span className="text-xs text-slate-400">CA</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-2.5 h-2.5 rounded-full bg-accent-green" />
                <span className="text-xs text-slate-400">Encaissé</span>
              </div>
            </div>
          </div>
          <div className="h-[250px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyData} margin={{ top: 5, right: 5, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e2235" vertical={false} />
                <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: "#64748b", fontSize: 11 }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: "#64748b", fontSize: 11 }} tickFormatter={(v) => `${(v / 1000).toFixed(0)}k`} />
                <Tooltip content={<CustomTooltip />} />
                <Bar dataKey="ca" name="CA" fill="#3b82f6" radius={[6, 6, 0, 0]} barSize={24} />
                <Bar dataKey="encaisse" name="Encaissé" fill="#22c55e" radius={[6, 6, 0, 0]} barSize={24} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass-card p-6">
          <h3 className="text-sm font-semibold text-white mb-4">Répartition par lot</h3>
          <div className="h-[200px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={pieData} cx="50%" cy="50%" innerRadius={55} outerRadius={80} paddingAngle={3} dataKey="value">
                  {pieData.map((entry, index) => (
                    <Cell key={index} fill={entry.color} />
                  ))}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="grid grid-cols-2 gap-2 mt-2">
            {pieData.map((entry) => (
              <div key={entry.name} className="flex items-center gap-2">
                <div className="w-2 h-2 rounded-full" style={{ backgroundColor: entry.color }} />
                <span className="text-[10px] text-slate-400">{entry.name}</span>
                <span className="text-[10px] text-white font-semibold ml-auto">{entry.value}%</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Recent Reports */}
      {isLoading ? (
        <LoadingSkeleton variant="table" count={5} />
      ) : (reports as any[]).length === 0 ? (
        <EmptyState
          icon={FileText}
          title="Aucun rapport"
          description="Générez votre premier rapport pour analyser les performances de votre activité."
          action={{ label: "Générer un rapport", onClick: () => setShowCreateModal(true), icon: Plus }}
        />
      ) : (
        <div className="glass-card overflow-hidden">
          <div className="flex items-center justify-between p-6 border-b border-dashboard-border">
            <h3 className="text-sm font-semibold text-white">Rapports récents</h3>
            <button className="btn-primary text-xs" onClick={() => setShowCreateModal(true)}>
              <Plus className="w-4 h-4" />
              Générer un rapport
            </button>
          </div>
          <table className="w-full">
            <thead>
              <tr className="border-b border-dashboard-border">
                <th className="text-left px-6 py-3 text-xs font-semibold text-slate-500 uppercase">Nom</th>
                <th className="text-left px-6 py-3 text-xs font-semibold text-slate-500 uppercase">Type</th>
                <th className="text-left px-6 py-3 text-xs font-semibold text-slate-500 uppercase">Date</th>
                <th className="text-left px-6 py-3 text-xs font-semibold text-slate-500 uppercase">Statut</th>
                <th className="px-6 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {(reports as any[]).map((report: any) => (
                <tr key={report.id} className="table-row group cursor-pointer">
                  <td className="px-6 py-3">
                    <span className="text-sm font-medium text-white group-hover:text-accent-blue transition-colors">
                      {report.title}
                    </span>
                  </td>
                  <td className="px-6 py-3">
                    <span className={clsx("badge", reportTypeBadge[report.type] || "bg-slate-500/10 text-slate-400")}>
                      {report.type}
                    </span>
                  </td>
                  <td className="px-6 py-3">
                    <span className="text-sm text-slate-500">{report.created_at ? formatDate(report.created_at) : "—"}</span>
                  </td>
                  <td className="px-6 py-3">
                    <span className="badge-green flex items-center gap-1 w-fit">
                      <CheckCircle2 className="w-3 h-3" />
                      {report.status || "Prêt"}
                    </span>
                  </td>
                  <td className="px-6 py-3">
                    <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button className="p-1.5 rounded-lg hover:bg-dashboard-card text-slate-400 hover:text-white">
                        <Eye className="w-4 h-4" />
                      </button>
                      <button className="p-1.5 rounded-lg hover:bg-dashboard-card text-slate-400 hover:text-white">
                        <Download className="w-4 h-4" />
                      </button>
                      <button className="p-1.5 rounded-lg hover:bg-dashboard-card text-slate-400 hover:text-white">
                        <Printer className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Create Report Modal */}
      <Modal isOpen={showCreateModal} onClose={() => setShowCreateModal(false)} title="Générer un rapport" size="md">
        <div className="p-6 space-y-4">
          <div>
            <label className="text-xs font-medium text-slate-400 mb-1.5 block">Titre du rapport</label>
            <input
              type="text"
              className="input-field"
              value={reportTitle}
              onChange={(e) => setReportTitle(e.target.value)}
              placeholder="Rapport mensuel - Janvier 2025"
            />
          </div>
          <div>
            <label className="text-xs font-medium text-slate-400 mb-1.5 block">Type</label>
            <select className="input-field" value={reportType} onChange={(e) => setReportType(e.target.value)}>
              <option value="financier">Financier</option>
              <option value="chantier">Chantier</option>
              <option value="technique">Technique</option>
              <option value="mensuel">Mensuel</option>
            </select>
          </div>
          <div className="flex justify-end gap-3">
            <button className="btn-secondary" onClick={() => setShowCreateModal(false)}>Annuler</button>
            <button
              className="btn-primary"
              onClick={handleCreate}
              disabled={!reportTitle.trim() || createReport.isPending}
            >
              {createReport.isPending ? <><Loader2 className="w-4 h-4 animate-spin" /> Génération...</> : "Générer"}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
