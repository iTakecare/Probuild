"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  MapPin,
  Calendar,
  Euro,
  Users,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Loader2,
  Building2,
  ClipboardList,
  Image,
  FileText,
  BarChart3,
} from "lucide-react";
import { clsx } from "clsx";
import { useProject, useProjectTasks } from "@/lib/hooks/useChantiers";
import { formatCurrency, formatDate } from "@/lib/utils/format";

const priorityColors: Record<string, string> = {
  haute: "text-red-400 bg-red-500/10",
  moyenne: "text-orange-400 bg-orange-500/10",
  basse: "text-green-400 bg-green-500/10",
};

const statusConfig: Record<string, { label: string; class: string }> = {
  planification: { label: "Planification", class: "badge-purple" },
  en_cours: { label: "En cours", class: "badge-blue" },
  pause: { label: "En pause", class: "badge-orange" },
  termine: { label: "Termin\u00E9", class: "badge-green" },
  annule: { label: "Annul\u00E9", class: "badge-red" },
};

const taskStatusConfig: Record<string, { label: string; class: string }> = {
  todo: { label: "\u00C0 faire", class: "badge-blue" },
  in_progress: { label: "En cours", class: "badge-orange" },
  review: { label: "Validation", class: "badge-purple" },
  done: { label: "Fait", class: "badge-green" },
};

const tabs = [
  { id: "overview", label: "Vue d'ensemble", icon: Building2 },
  { id: "tasks", label: "T\u00E2ches", icon: ClipboardList },
  { id: "documents", label: "Documents", icon: FileText },
];

interface ProjectDetailProps {
  projectId: string;
}

export default function ProjectDetail({ projectId }: ProjectDetailProps) {
  const router = useRouter();
  const { data: project, isLoading } = useProject(projectId);
  const { data: tasks, isLoading: loadingTasks } = useProjectTasks(projectId);
  const [activeTab, setActiveTab] = useState("overview");

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 text-accent-blue animate-spin" />
      </div>
    );
  }

  if (!project) {
    return (
      <div className="glass-card p-8 text-center">
        <p className="text-slate-400">Chantier non trouv\u00E9</p>
      </div>
    );
  }

  const p = project as any;
  const statusInfo = statusConfig[p.status] || { label: p.status, class: "badge-blue" };
  const allTasks = (tasks as any[]) || [];
  const doneTasks = allTasks.filter((t: any) => t.status === "done").length;
  const totalTasks = allTasks.length;
  const taskProgress = totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0;

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Top bar */}
      <div className="flex items-center justify-between">
        <button
          onClick={() => router.push("/chantiers")}
          className="flex items-center gap-2 text-sm text-slate-400 hover:text-white transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Retour aux chantiers
        </button>
        <span className={statusInfo.class}>{statusInfo.label}</span>
      </div>

      {/* Project header */}
      <div className="glass-card p-6">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-xl font-bold text-white">{p.name}</h2>
            {p.description && (
              <p className="text-sm text-slate-400 mt-1">{p.description}</p>
            )}
            <div className="flex items-center gap-4 mt-3">
              {(p.address || p.city) && (
                <span className="flex items-center gap-1.5 text-xs text-slate-500">
                  <MapPin className="w-3.5 h-3.5" />
                  {[p.address, p.postal_code, p.city].filter(Boolean).join(", ")}
                </span>
              )}
              {p.client && (
                <span className="flex items-center gap-1.5 text-xs text-slate-500">
                  <Users className="w-3.5 h-3.5" />
                  {(p.client as any).first_name} {(p.client as any).last_name}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Stats row */}
        <div className="grid grid-cols-4 gap-4 mt-6">
          <div className="p-4 rounded-xl bg-dashboard-card border border-dashboard-border">
            <div className="flex items-center gap-2 text-xs text-slate-500 mb-1">
              <BarChart3 className="w-3.5 h-3.5" />
              Progression
            </div>
            <div className="flex items-center gap-3">
              <span className="text-lg font-bold text-white">{p.progress || taskProgress}%</span>
              <div className="flex-1 h-2 bg-dashboard-border rounded-full overflow-hidden">
                <div
                  className="h-full bg-accent-blue rounded-full transition-all"
                  style={{ width: `${p.progress || taskProgress}%` }}
                />
              </div>
            </div>
          </div>
          <div className="p-4 rounded-xl bg-dashboard-card border border-dashboard-border">
            <div className="flex items-center gap-2 text-xs text-slate-500 mb-1">
              <Euro className="w-3.5 h-3.5" />
              Budget
            </div>
            <span className="text-lg font-bold text-white">
              {formatCurrency(p.budget || 0)}
            </span>
            {p.spent > 0 && (
              <span className="text-xs text-slate-500 ml-2">
                ({formatCurrency(p.spent)} d\u00E9pens\u00E9)
              </span>
            )}
          </div>
          <div className="p-4 rounded-xl bg-dashboard-card border border-dashboard-border">
            <div className="flex items-center gap-2 text-xs text-slate-500 mb-1">
              <ClipboardList className="w-3.5 h-3.5" />
              T\u00E2ches
            </div>
            <span className="text-lg font-bold text-white">
              {doneTasks}/{totalTasks}
            </span>
          </div>
          <div className="p-4 rounded-xl bg-dashboard-card border border-dashboard-border">
            <div className="flex items-center gap-2 text-xs text-slate-500 mb-1">
              <Calendar className="w-3.5 h-3.5" />
              P\u00E9riode
            </div>
            <span className="text-sm font-medium text-white">
              {p.start_date ? formatDate(p.start_date) : "\u2014"}
              {p.end_date && ` \u2192 ${formatDate(p.end_date)}`}
            </span>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 p-1 bg-dashboard-card border border-dashboard-border rounded-xl w-fit">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={clsx(
              "flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium transition-all",
              activeTab === tab.id
                ? "bg-accent-blue text-white"
                : "text-slate-400 hover:text-white hover:bg-dashboard-cardHover"
            )}
          >
            <tab.icon className="w-3.5 h-3.5" />
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab content */}
      {activeTab === "overview" && (
        <div className="grid grid-cols-2 gap-6">
          <div className="glass-card p-6">
            <h3 className="text-sm font-semibold text-white mb-4">Informations</h3>
            <div className="space-y-3">
              <InfoRow label="Statut" value={statusInfo.label} />
              <InfoRow label="Priorit\u00E9" value={p.priority || "\u2014"} />
              <InfoRow label="Budget" value={formatCurrency(p.budget || 0)} />
              <InfoRow label="D\u00E9pens\u00E9" value={formatCurrency(p.spent || 0)} />
              <InfoRow label="D\u00E9but" value={p.start_date ? formatDate(p.start_date) : "\u2014"} />
              <InfoRow label="Fin pr\u00E9vue" value={p.end_date ? formatDate(p.end_date) : "\u2014"} />
              <InfoRow label="Cr\u00E9\u00E9 le" value={formatDate(p.created_at)} />
            </div>
          </div>
          <div className="glass-card p-6">
            <h3 className="text-sm font-semibold text-white mb-4">Localisation</h3>
            <div className="space-y-3">
              <InfoRow label="Adresse" value={p.address || "\u2014"} />
              <InfoRow label="Code postal" value={p.postal_code || "\u2014"} />
              <InfoRow label="Ville" value={p.city || "\u2014"} />
            </div>
          </div>
        </div>
      )}

      {activeTab === "tasks" && (
        <div className="glass-card p-6">
          <h3 className="text-sm font-semibold text-white mb-4">
            T\u00E2ches ({totalTasks})
          </h3>
          {loadingTasks ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="w-5 h-5 text-slate-500 animate-spin" />
            </div>
          ) : allTasks.length === 0 ? (
            <div className="text-center py-8 text-slate-500">
              <p className="text-sm">Aucune t\u00E2che pour ce chantier</p>
            </div>
          ) : (
            <div className="space-y-2">
              {allTasks.map((task: any) => {
                const taskStatus = taskStatusConfig[task.status] || {
                  label: task.status,
                  class: "badge-blue",
                };
                return (
                  <div
                    key={task.id}
                    className="flex items-center gap-3 p-3 rounded-xl hover:bg-dashboard-card/50 transition-colors"
                  >
                    <div
                      className={clsx(
                        "w-1.5 h-8 rounded-full flex-shrink-0",
                        task.priority === "haute"
                          ? "bg-red-500"
                          : task.priority === "moyenne"
                          ? "bg-orange-500"
                          : "bg-green-500"
                      )}
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-white truncate">
                        {task.title}
                      </p>
                      {task.description && (
                        <p className="text-xs text-slate-500 truncate">
                          {task.description}
                        </p>
                      )}
                    </div>
                    <span className={taskStatus.class}>{taskStatus.label}</span>
                    {task.due_date && (
                      <span className="text-[10px] text-slate-500 flex items-center gap-1">
                        <Calendar className="w-3 h-3" />
                        {formatDate(task.due_date)}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activeTab === "documents" && (
        <div className="glass-card p-6">
          <h3 className="text-sm font-semibold text-white mb-4">Documents</h3>
          <div className="text-center py-8 text-slate-500">
            <FileText className="w-8 h-8 mx-auto mb-2 opacity-30" />
            <p className="text-sm">Les documents li\u00E9s \u00E0 ce chantier apparaitront ici</p>
          </div>
        </div>
      )}
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between">
      <span className="text-xs text-slate-500">{label}</span>
      <span className="text-xs font-medium text-white">{value}</span>
    </div>
  );
}
