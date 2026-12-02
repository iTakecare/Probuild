"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  MapPin,
  Calendar,
  Euro,
  Users,
  Loader2,
  Building2,
  ClipboardList,
  Image,
  FileText,
  BarChart3,
  Layers,
} from "lucide-react";
import { clsx } from "clsx";
import { useProject, useProjectTasks } from "@/lib/hooks/useChantiers";
import { formatCurrency, formatDate } from "@/lib/utils/format";
import TaskBoard from "./TaskBoard";
import PhotoGallery from "./PhotoGallery";
import PhaseTimeline from "./PhaseTimeline";
import BudgetTracker from "./BudgetTracker";
import ProjectDocuments from "./ProjectDocuments";
import TeamAssignments from "./TeamAssignments";

const statusConfig: Record<string, { label: string; class: string }> = {
  planification: { label: "Planification", class: "badge-purple" },
  en_cours: { label: "En cours", class: "badge-blue" },
  pause: { label: "En pause", class: "badge-orange" },
  termine: { label: "Terminé", class: "badge-green" },
  annule: { label: "Annulé", class: "badge-red" },
};

const tabs = [
  { id: "overview", label: "Vue d'ensemble", icon: Building2 },
  { id: "timeline", label: "Phases", icon: Layers },
  { id: "tasks", label: "Tâches", icon: ClipboardList },
  { id: "budget", label: "Budget", icon: Euro },
  { id: "team", label: "Équipe", icon: Users },
  { id: "photos", label: "Photos", icon: Image },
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
        <p className="text-slate-400">Chantier non trouvé</p>
      </div>
    );
  }

  const p = project as any;
  const statusInfo = statusConfig[p.status] || { label: p.status, class: "badge-blue" };
  const allTasks = (tasks as any[]) || [];
  const doneTasks = allTasks.filter((t: any) => t.status === "done").length;
  const totalTasks = allTasks.length;
  const taskProgress = totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0;
  const phases = Array.isArray(p.phases)
    ? [...(p.phases as any[])].sort((a: any, b: any) => Number(a.order_index || 0) - Number(b.order_index || 0))
    : [];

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
                ({formatCurrency(p.spent)} dépensé)
              </span>
            )}
          </div>
          <div className="p-4 rounded-xl bg-dashboard-card border border-dashboard-border">
            <div className="flex items-center gap-2 text-xs text-slate-500 mb-1">
              <ClipboardList className="w-3.5 h-3.5" />
              Tâches
            </div>
            <span className="text-lg font-bold text-white">
              {doneTasks}/{totalTasks}
            </span>
          </div>
          <div className="p-4 rounded-xl bg-dashboard-card border border-dashboard-border">
            <div className="flex items-center gap-2 text-xs text-slate-500 mb-1">
              <Calendar className="w-3.5 h-3.5" />
              Période
            </div>
            <span className="text-sm font-medium text-white">
              {p.start_date ? formatDate(p.start_date) : "—"}
              {p.end_date && ` → ${formatDate(p.end_date)}`}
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
                ? "bg-accent-blue text-on-accent"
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
              <InfoRow label="Priorité" value={p.priority || "—"} />
              <InfoRow label="Budget" value={formatCurrency(p.budget || 0)} />
              <InfoRow label="Dépensé" value={formatCurrency(p.spent || 0)} />
              <InfoRow label="Début" value={p.start_date ? formatDate(p.start_date) : "—"} />
              <InfoRow label="Fin prévue" value={p.end_date ? formatDate(p.end_date) : "—"} />
              <InfoRow label="Créé le" value={formatDate(p.created_at)} />
            </div>
          </div>
          <div className="glass-card p-6">
            <h3 className="text-sm font-semibold text-white mb-4">Localisation</h3>
            <div className="space-y-3">
              <InfoRow label="Adresse" value={p.address || "—"} />
              <InfoRow label="Code postal" value={p.postal_code || "—"} />
              <InfoRow label="Ville" value={p.city || "—"} />
            </div>
          </div>
        </div>
      )}

      {activeTab === "tasks" && (
        <TaskBoard projectId={projectId} phases={phases} />
      )}

      {activeTab === "timeline" && (
        <PhaseTimeline projectId={projectId} />
      )}

      {activeTab === "budget" && (
        <BudgetTracker projectId={projectId} />
      )}

      {activeTab === "photos" && (
        <PhotoGallery projectId={projectId} />
      )}

      {activeTab === "team" && (
        <TeamAssignments projectId={projectId} />
      )}

      {activeTab === "documents" && (
        <ProjectDocuments projectId={projectId} />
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
