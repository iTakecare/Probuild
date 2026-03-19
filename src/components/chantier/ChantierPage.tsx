"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Building2,
  Plus,
  MapPin,
  Calendar,
  Users,
  Camera,
  Clock,
  AlertTriangle,
  CheckCircle2,
  Layers,
} from "lucide-react";
import { clsx } from "clsx";
import { useProjects } from "@/lib/hooks/useChantiers";
import { useAuth } from "@/lib/hooks/useAuth";
import { formatCurrency, formatDate } from "@/lib/utils/format";
import { PROJECT_STATUS_CONFIG } from "@/lib/utils/constants";
import SearchInput from "@/components/ui/SearchInput";
import LoadingSkeleton from "@/components/ui/LoadingSkeleton";
import EmptyState from "@/components/ui/EmptyState";
import Pagination from "@/components/ui/Pagination";

const statusIcons: Record<string, React.ElementType> = {
  en_cours: Clock,
  planifie: Calendar,
  en_attente: AlertTriangle,
  termine: CheckCircle2,
  en_retard: AlertTriangle,
};

const progressColor = (progress: number) => {
  if (progress >= 80) return "bg-green-500";
  if (progress >= 50) return "bg-blue-500";
  if (progress >= 25) return "bg-orange-500";
  return "bg-red-500";
};

export default function ChantierPage() {
  const router = useRouter();
  const { companyId } = useAuth();
  const [search, setSearch] = useState("");
  const [view, setView] = useState<"cards" | "list">("cards");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);

  const { data: projectsData, isLoading } = useProjects({
    search: search || undefined,
    status: statusFilter || undefined,
    page,
    limit: 12,
  });

  const projects = projectsData?.data || [];
  const totalPages = projectsData?.totalPages || 1;
  const totalCount = projectsData?.count || 0;

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Controls */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <SearchInput
            value={search}
            onChange={(val) => { setSearch(val); setPage(1); }}
            placeholder="Rechercher un chantier..."
            className="w-72"
          />
          <select
            value={statusFilter}
            onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
            className="input-field text-xs py-2 w-40"
          >
            <option value="">Tous les statuts</option>
            <option value="en_cours">En cours</option>
            <option value="planifie">Planifié</option>
            <option value="en_attente">En attente</option>
            <option value="termine">Terminé</option>
            <option value="en_retard">En retard</option>
          </select>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex bg-dashboard-card border border-dashboard-border rounded-xl overflow-hidden">
            <button
              className={clsx(
                "px-3 py-2 text-xs font-medium transition-all",
                view === "cards" ? "bg-accent-blue text-on-accent" : "text-slate-400 hover:text-white"
              )}
              onClick={() => setView("cards")}
            >
              Cartes
            </button>
            <button
              className={clsx(
                "px-3 py-2 text-xs font-medium transition-all",
                view === "list" ? "bg-accent-blue text-on-accent" : "text-slate-400 hover:text-white"
              )}
              onClick={() => setView("list")}
            >
              Liste
            </button>
          </div>
          <button className="btn-primary" onClick={() => router.push("/chantiers/nouveau")}>
            <Plus className="w-4 h-4" />
            Nouveau chantier
          </button>
        </div>
      </div>

      {/* Content */}
      {isLoading ? (
        <LoadingSkeleton variant="card" count={6} />
      ) : projects.length === 0 ? (
        <EmptyState
          icon={Building2}
          title="Aucun chantier"
          description={search ? "Aucun chantier ne correspond à votre recherche." : "Créez votre premier chantier pour commencer."}
          action={
            !search
              ? { label: "Nouveau chantier", onClick: () => router.push("/chantiers/nouveau"), icon: Plus }
              : undefined
          }
        />
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {projects.map((project: any) => {
              const config = (PROJECT_STATUS_CONFIG as Record<string, { label: string; class: string; color: string }>)[project.status] || { label: project.status, class: "badge-blue", color: "#3b82f6" };
              const StatusIcon = statusIcons[project.status] || Clock;
              const badgeClass = config.class;
              const progress = project.progress || 0;

              return (
                <div
                  key={project.id}
                  className="glass-card-hover p-5 cursor-pointer group"
                  onClick={() => router.push(`/chantiers/${project.id}`)}
                >
                  {/* Header */}
                  <div className="flex items-start justify-between mb-4">
                    <div className="flex-1 min-w-0">
                      <h3 className="text-sm font-semibold text-white group-hover:text-accent-blue transition-colors truncate">
                        {project.name}
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {project.client
                          ? `${project.client.first_name} ${project.client.last_name}`
                          : "—"}
                      </p>
                    </div>
                    <span className={clsx(badgeClass, "flex items-center gap-1 flex-shrink-0 ml-2")}>
                      <StatusIcon className="w-3 h-3" />
                      {config.label}
                    </span>
                  </div>

                  {/* Progress */}
                  <div className="mb-4">
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-xs text-slate-500">Progression</span>
                      <span className="text-xs font-bold text-white">{progress}%</span>
                    </div>
                    <div className="w-full h-2 bg-dashboard-bg rounded-full overflow-hidden">
                      <div
                        className={clsx(
                          "h-full rounded-full transition-all duration-500",
                          progressColor(progress)
                        )}
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                  </div>

                  {/* Info Grid */}
                  <div className="grid grid-cols-2 gap-3 mb-4">
                    <div className="flex items-center gap-2">
                      <MapPin className="w-3.5 h-3.5 text-slate-500" />
                      <span className="text-xs text-slate-400 truncate">{project.address || project.city || "—"}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Users className="w-3.5 h-3.5 text-slate-500" />
                      <span className="text-xs text-slate-400">{project.team_size || 0} personnes</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Camera className="w-3.5 h-3.5 text-slate-500" />
                      <span className="text-xs text-slate-400">{project.photo_count || 0} photos</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Layers className="w-3.5 h-3.5 text-slate-500" />
                      <span className="text-xs text-slate-400">
                        {project.tasks_done || 0}/{project.tasks_total || 0} tâches
                      </span>
                    </div>
                  </div>

                  {/* Budget */}
                  <div className="flex items-center justify-between pt-3 border-t border-dashboard-border">
                    <div>
                      <p className="text-[10px] text-slate-600">Budget</p>
                      <p className="text-xs font-semibold text-white">
                        {formatCurrency(project.budget || 0)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-600">Dépensé</p>
                      <p className="text-xs font-semibold text-accent-blue">
                        {formatCurrency(project.spent || 0)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <Calendar className="w-3 h-3 text-slate-600" />
                      <span className="text-[10px] text-slate-500">
                        {project.start_date ? formatDate(project.start_date) : "—"}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {totalPages > 1 && (
            <Pagination
              page={page}
              totalPages={totalPages}
              totalCount={totalCount}
              onPageChange={setPage}
            />
          )}
        </>
      )}
    </div>
  );
}
