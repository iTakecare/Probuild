"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Calendar,
  BarChart3,
  ExternalLink,
  Trash2,
  Loader2,
} from "lucide-react";
import { clsx } from "clsx";
import {
  startOfWeek,
  endOfWeek,
  addWeeks,
  subWeeks,
  addDays,
  format,
  parseISO,
  isSameDay,
  getHours,
  getMinutes,
  differenceInMinutes,
  isToday,
  differenceInCalendarDays,
} from "date-fns";
import { fr } from "date-fns/locale";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { useEvents } from "@/lib/hooks/useEvents";
import { useAuth } from "@/lib/hooks/useAuth";
import { useProjects, useUpdateProject } from "@/lib/hooks/useChantiers";
import { useProjectLots, useUpdateLot } from "@/lib/hooks/useLots";
import { useDeleteEvent } from "@/lib/hooks/useEvents";
import { createClient } from "@/lib/supabase/client";
import LoadingSkeleton from "@/components/ui/LoadingSkeleton";
import Modal from "@/components/ui/Modal";
import EventForm from "@/components/planning/EventForm";

const hours = Array.from({ length: 12 }, (_, i) => i + 7);

const eventColors: Record<string, string> = {
  event: "bg-blue-500/20 border-blue-500/30 text-blue-300",
  meeting: "bg-green-500/20 border-green-500/30 text-green-300",
  delivery: "bg-purple-500/20 border-purple-500/30 text-purple-300",
  inspection: "bg-orange-500/20 border-orange-500/30 text-orange-300",
  task: "bg-cyan-500/20 border-cyan-500/30 text-cyan-300",
  deadline: "bg-red-500/20 border-red-500/30 text-red-300",
  other: "bg-red-500/20 border-red-500/30 text-red-300",
};

export default function PlanningPage() {
  const { companyId } = useAuth();
  const supabase = createClient();
  const queryClient = useQueryClient();
  const updateProject = useUpdateProject();
  const [currentWeekStart, setCurrentWeekStart] = useState(() =>
    startOfWeek(new Date(), { weekStartsOn: 1 })
  );
  const [activeView, setActiveView] = useState<"calendar" | "gantt">("calendar");
  const [projectId, setProjectId] = useState("");
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingEvent, setEditingEvent] = useState<any | null>(null);
  const deleteEvent = useDeleteEvent();

  const { data: projectsData, isLoading: loadingProjects } = useProjects({ limit: 200 });
  const projects = projectsData?.data || [];
  const selectedProject = useMemo(
    () => projects.find((p: any) => p.id === projectId) || null,
    [projects, projectId]
  );

  const planningMode = useMemo<"manual" | "chained">(() => {
    const settings = selectedProject?.settings;
    if (settings && typeof settings === "object" && !Array.isArray(settings)) {
      const mode = (settings as any)?.planning?.mode;
      if (mode === "chained") return "chained";
    }
    return "manual";
  }, [selectedProject]);

  const setProjectPlanningMode = async (mode: "manual" | "chained") => {
    if (!projectId) return;
    const raw = selectedProject?.settings;
    const base =
      raw && typeof raw === "object" && !Array.isArray(raw) ? ({ ...(raw as any) } as any) : {};
    const planning =
      base.planning && typeof base.planning === "object" && !Array.isArray(base.planning)
        ? { ...(base.planning as any) }
        : {};

    const settings = { ...base, planning: { ...planning, mode } };

    try {
      await updateProject.mutateAsync({ id: projectId, data: { settings } as any });
      toast.success(mode === "chained" ? "Mode chaîné activé" : "Mode manuel activé");
    } catch (e: any) {
      toast.error(e?.message || "Erreur mise à jour planning");
    }
  };

  const weekEnd = endOfWeek(currentWeekStart, { weekStartsOn: 1 });

  const filters = {
    start_date: currentWeekStart.toISOString(),
    end_date: weekEnd.toISOString(),
    project_id: projectId || undefined,
  };

  const { data: events = [], isLoading } = useEvents(filters);

  const startDateStr = format(currentWeekStart, "yyyy-MM-dd");
  const endDateStr = format(weekEnd, "yyyy-MM-dd");

  const { data: tasksInWeek = [], isLoading: loadingTasks } = useQuery({
    queryKey: ["planning", "tasks", companyId, projectId, startDateStr, endDateStr],
    queryFn: async () => {
      if (!companyId) return [];
      let q = supabase
        .from("tasks")
        .select("id, title, due_date, status, priority, project_id, project:projects(name)")
        .eq("company_id", companyId)
        .not("due_date", "is", null)
        .gte("due_date", startDateStr)
        .lte("due_date", endDateStr)
        .order("due_date", { ascending: true });
      if (projectId) q = q.eq("project_id", projectId);
      const { data, error } = await q;
      if (error) throw error;
      return data || [];
    },
    enabled: !!companyId && activeView === "calendar",
  });

  const mergedEvents = useMemo(() => {
    const base = (events as any[]).map((e) => ({ ...e, __kind: "event" }));
    const taskAsEvents = (tasksInWeek as any[])
      .filter((t) => t.due_date)
      .map((t) => {
        const start_time = new Date(`${t.due_date}T16:00:00`).toISOString();
        const end_time = new Date(`${t.due_date}T17:00:00`).toISOString();
        return {
          id: `task-${t.id}`,
          __kind: "task",
          task_id: t.id,
          project_id: t.project_id,
          title: `Échéance: ${t.title}`,
          type: "deadline",
          start_time,
          end_time,
          all_day: false,
          project: t.project || null,
          _task: t,
        };
      });
    return base.concat(taskAsEvents);
  }, [events, tasksInWeek]);

  const weekDays = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const date = new Date(currentWeekStart);
      date.setDate(date.getDate() + i);
      return date;
    });
  }, [currentWeekStart]);

  const goToPreviousWeek = () => setCurrentWeekStart(subWeeks(currentWeekStart, 1));
  const goToNextWeek = () => setCurrentWeekStart(addWeeks(currentWeekStart, 1));
  const goToToday = () => setCurrentWeekStart(startOfWeek(new Date(), { weekStartsOn: 1 }));

  const getEventsForDay = (date: Date) => {
    return (mergedEvents as any[]).filter((event: any) => {
      const eventDate = parseISO(event.start_time);
      return isSameDay(eventDate, date);
    });
  };

  const getEventPosition = (event: any) => {
    const start = parseISO(event.start_time);
    const end = event.end_time ? parseISO(event.end_time) : new Date(start.getTime() + 60 * 60 * 1000);
    if (event.all_day) {
      return { top: 0, height: 48 * 12 };
    }
    const startHour = getHours(start) + getMinutes(start) / 60;
    const durationMinutes = differenceInMinutes(end, start);
    const topOffset = (startHour - 7) * 48;
    const height = Math.max((durationMinutes / 60) * 48, 24);
    return { top: topOffset, height };
  };

  const weekLabel = `Semaine du ${format(currentWeekStart, "d MMMM yyyy", { locale: fr })}`;

  // Gantt
  const { data: ganttLots = [], isLoading: loadingLots } = useProjectLots(projectId || undefined);
  const updateLot = useUpdateLot(projectId || undefined);
  const [editingLot, setEditingLot] = useState<any | null>(null);
  const [lotForm, setLotForm] = useState({
    start_date: "",
    end_date: "",
    status: "pending",
    progress: 0,
  });

  const ganttRange = useMemo(() => {
    const lots = (ganttLots as any[]).filter((l) => l.start_date || l.end_date);
    if (lots.length === 0) {
      const start = new Date();
      const end = new Date(start.getTime() + 30 * 24 * 60 * 60 * 1000);
      return { start, end, totalDays: 31 };
    }
    const starts = lots
      .map((l) => (l.start_date ? parseISO(l.start_date) : l.end_date ? parseISO(l.end_date) : null))
      .filter(Boolean) as Date[];
    const ends = lots
      .map((l) => (l.end_date ? parseISO(l.end_date) : l.start_date ? parseISO(l.start_date) : null))
      .filter(Boolean) as Date[];
    const start = new Date(Math.min(...starts.map((d) => d.getTime())));
    const end = new Date(Math.max(...ends.map((d) => d.getTime())));
    const totalDays = Math.max(1, differenceInCalendarDays(end, start) + 1);
    return { start, end, totalDays };
  }, [ganttLots]);

  const openEditLot = (lot: any) => {
    setEditingLot(lot);
    setLotForm({
      start_date: lot.start_date || "",
      end_date: lot.end_date || "",
      status: lot.status || "pending",
      progress: Number(lot.progress || 0),
    });
  };

  const [recalcPending, setRecalcPending] = useState(false);

  const recalcChained = async () => {
    if (!projectId) return;
    const lots = (ganttLots as any[])
      .slice()
      .sort((a, b) => Number(a.order_index || 0) - Number(b.order_index || 0));
    if (lots.length === 0) return;

    const baseStartStr =
      lots[0]?.start_date || (selectedProject as any)?.start_date || format(new Date(), "yyyy-MM-dd");

    let cursor = parseISO(baseStartStr);

    setRecalcPending(true);
    try {
      for (const lot of lots) {
        let durationDays = 5;
        if (lot.start_date && lot.end_date) {
          durationDays = differenceInCalendarDays(parseISO(lot.end_date), parseISO(lot.start_date)) + 1;
        } else if (lot.start_date || lot.end_date) {
          durationDays = 1;
        }
        durationDays = Math.max(1, durationDays);

        const start = cursor;
        const end = addDays(start, durationDays - 1);
        const startStr = format(start, "yyyy-MM-dd");
        const endStr = format(end, "yyyy-MM-dd");

        const { error } = await supabase
          .from("project_phases")
          .update({ start_date: startStr, end_date: endStr })
          .eq("id", lot.id);
        if (error) throw error;

        cursor = addDays(end, 1);
      }

      toast.success("Planning chaîné recalculé");
      queryClient.invalidateQueries({ queryKey: ["lots", "project", projectId] });
    } catch (e: any) {
      toast.error(e?.message || "Erreur recalcul planning");
    } finally {
      setRecalcPending(false);
    }
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Controls */}
      <div className="glass-card p-6">
        <div className="flex flex-col lg:flex-row lg:items-end gap-4 justify-between">
          <div className="flex-1">
            <p className="text-xs text-slate-500">Vue</p>
            <div className="mt-2 flex items-center gap-1 p-1 bg-dashboard-card border border-dashboard-border rounded-xl w-fit">
              <button
                onClick={() => setActiveView("calendar")}
                className={clsx(
                  "flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium transition-all",
                  activeView === "calendar"
                    ? "bg-accent-blue text-on-accent"
                    : "text-slate-400 hover:text-white hover:bg-dashboard-cardHover"
                )}
              >
                <Calendar className="w-4 h-4" /> Semaine
              </button>
              <button
                onClick={() => setActiveView("gantt")}
                className={clsx(
                  "flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium transition-all",
                  activeView === "gantt"
                    ? "bg-accent-blue text-on-accent"
                    : "text-slate-400 hover:text-white hover:bg-dashboard-cardHover"
                )}
              >
                <BarChart3 className="w-4 h-4" /> Gantt (lots)
              </button>
            </div>
          </div>

          <div className="flex-1">
            <label className="block text-xs font-medium text-slate-400 mb-1.5">Chantier</label>
            {loadingProjects ? (
              <div className="h-10 rounded-xl bg-dashboard-card border border-dashboard-border animate-pulse" />
            ) : (
              <select
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                className="input-field w-full"
              >
                <option value="">Tous les chantiers</option>
                {projects.map((p: any) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="flex items-center gap-2 justify-end">
            {activeView === "calendar" && (
              <>
                <div className="flex items-center gap-2">
                  <button
                    onClick={goToPreviousWeek}
                    className="p-2 rounded-xl bg-dashboard-card border border-dashboard-border hover:bg-dashboard-cardHover transition-all"
                    title="Semaine précédente"
                  >
                    <ChevronLeft className="w-4 h-4 text-slate-400" />
                  </button>
                  <h3 className="text-lg font-semibold text-white px-2">{weekLabel}</h3>
                  <button
                    onClick={goToNextWeek}
                    className="p-2 rounded-xl bg-dashboard-card border border-dashboard-border hover:bg-dashboard-cardHover transition-all"
                    title="Semaine suivante"
                  >
                    <ChevronRight className="w-4 h-4 text-slate-400" />
                  </button>
                </div>
                <button onClick={goToToday} className="btn-secondary text-xs">
                  Aujourd&apos;hui
                </button>
                <button className="btn-primary" onClick={() => setShowCreateModal(true)}>
                  <Plus className="w-4 h-4" />
                  Nouvel événement
                </button>
              </>
            )}
          </div>
        </div>

        {activeView === "calendar" && (
          <p className="text-[11px] text-slate-600 mt-3">
            Les tâches avec échéance (module Chantier) apparaissent automatiquement en rouge.
          </p>
        )}
      </div>

      {/* Calendar Grid */}
      {activeView === "calendar" ? (
        isLoading || loadingTasks ? (
          <LoadingSkeleton variant="table" count={10} />
        ) : (
          <div className="glass-card overflow-hidden">
            {/* Day Headers */}
            <div className="grid grid-cols-[80px_repeat(7,1fr)] border-b border-dashboard-border">
              <div className="p-3" />
              {weekDays.map((date, i) => (
                <div
                  key={i}
                  className={clsx(
                    "p-3 text-center border-l border-dashboard-border",
                    isToday(date) && "bg-accent-blue/5"
                  )}
                >
                  <p className="text-xs font-medium text-slate-500">
                    {format(date, "EEE", { locale: fr })}
                  </p>
                  <p
                    className={clsx(
                      "text-lg font-bold mt-0.5",
                      isToday(date) ? "text-accent-blue" : "text-white"
                    )}
                  >
                    {format(date, "d")}
                  </p>
                </div>
              ))}
            </div>

            {/* Time Grid */}
            <div className="grid grid-cols-[80px_repeat(7,1fr)] relative">
              {hours.map((hour) => (
                <React.Fragment key={hour}>
                  <div className="p-3 border-b border-dashboard-border/50 text-right pr-4">
                    <span className="text-[10px] text-slate-600 font-medium">{hour}:00</span>
                  </div>
                  {weekDays.map((date, di) => (
                    <div
                      key={`${hour}-${di}`}
                      className="relative border-l border-b border-dashboard-border/50 min-h-[48px] hover:bg-dashboard-card/30 transition-colors"
                    >
                      {hour === 7 &&
                        getEventsForDay(date).map((event: any) => {
                          const pos = getEventPosition(event);
                          const color = eventColors[event.type] || eventColors.other;
                          return (
                            <div
                              key={event.id}
                              className={clsx(
                                "absolute inset-x-1 rounded-lg border p-2 cursor-pointer z-10 hover:brightness-110 transition-all overflow-hidden",
                                color
                              )}
                              style={{
                                top: `${pos.top}px`,
                                height: `${pos.height}px`,
                              }}
                              onClick={() => {
                                if (String(event.id).startsWith("task-")) {
                                  const pid = event.project_id || event._task?.project_id;
                                  if (pid) window.open(`/chantiers/${pid}`, "_blank");
                                  else toast("Tâche sans chantier");
                                  return;
                                }
                                setEditingEvent(event);
                              }}
                              title={event.__kind === "task" ? "Ouvrir le chantier" : "Modifier l'événement"}
                            >
                              <p className="text-[11px] font-semibold truncate">{event.title}</p>
                              <p className="text-[9px] opacity-70 truncate">{event.project?.name || ""}</p>
                              {pos.height > 36 && (
                                <p className="text-[9px] opacity-50 mt-0.5">
                                  {format(parseISO(event.start_time), "HH:mm")} -{" "}
                                  {event.end_time ? format(parseISO(event.end_time), "HH:mm") : ""}
                                </p>
                              )}
                            </div>
                          );
                        })}
                    </div>
                  ))}
                </React.Fragment>
              ))}
            </div>
          </div>
        )
      ) : (
        <div className="glass-card p-6">
          {!projectId ? (
            <div className="text-center py-12 text-slate-500">
              <p className="text-sm">Sélectionnez un chantier pour afficher le Gantt.</p>
            </div>
          ) : loadingLots ? (
            <LoadingSkeleton variant="table" count={8} />
          ) : (ganttLots as any[]).length === 0 ? (
            <div className="text-center py-12 text-slate-500">
              <p className="text-sm">Aucun lot pour ce chantier.</p>
              <p className="text-xs mt-1">Créez des lots dans le module Lots.</p>
              <Link className="btn-primary text-sm mt-4 inline-flex" href="/lots">
                Ouvrir Lots <ExternalLink className="w-4 h-4" />
              </Link>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs text-slate-500">
                <div className="flex items-center gap-3 flex-wrap">
                  <span>Mode</span>
                  <div className="flex items-center gap-1 p-1 bg-dashboard-card border border-dashboard-border rounded-xl w-fit">
                    <button
                      type="button"
                      className={clsx(
                        "px-3 py-1.5 rounded-lg text-[11px] font-semibold transition-all",
                        planningMode === "manual"
                          ? "bg-accent-blue text-on-accent"
                          : "text-slate-400 hover:text-white hover:bg-dashboard-cardHover"
                      )}
                      onClick={() => void setProjectPlanningMode("manual")}
                      disabled={updateProject.isPending}
                    >
                      Dates libres
                    </button>
                    <button
                      type="button"
                      className={clsx(
                        "px-3 py-1.5 rounded-lg text-[11px] font-semibold transition-all",
                        planningMode === "chained"
                          ? "bg-accent-blue text-on-accent"
                          : "text-slate-400 hover:text-white hover:bg-dashboard-cardHover"
                      )}
                      onClick={() => void setProjectPlanningMode("chained")}
                      disabled={updateProject.isPending}
                    >
                      Chaîné
                    </button>
                  </div>

                  {planningMode === "chained" && (
                    <button
                      type="button"
                      className="btn-secondary text-xs"
                      onClick={() => void recalcChained()}
                      disabled={recalcPending}
                      title="Recalculer les dates selon l'ordre des lots"
                    >
                      {recalcPending ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                      Recalculer
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  <span>
                    Période:{" "}
                    <span className="text-slate-300 font-semibold">
                      {format(ganttRange.start, "dd/MM/yyyy")} → {format(ganttRange.end, "dd/MM/yyyy")}
                    </span>
                  </span>
                  <span>{ganttRange.totalDays} jours</span>
                </div>
              </div>

              {planningMode === "chained" ? (
                <p className="text-[11px] text-slate-600">
                  Mode chaîné: les lots s&apos;enchaînent selon leur ordre. Cliquez sur “Recalculer” après modification
                  d&apos;une durée/dates.
                </p>
              ) : null}

              <div className="overflow-hidden rounded-xl border border-dashboard-border">
                <div className="grid grid-cols-[260px_160px_1fr_90px] bg-dashboard-card border-b border-dashboard-border">
                  <div className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Lot</div>
                  <div className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Dates</div>
                  <div className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Timeline</div>
                  <div className="px-4 py-3" />
                </div>
                {(ganttLots as any[]).map((lot: any) => {
                  const hasDates = !!(lot.start_date || lot.end_date);
                  const start = lot.start_date ? parseISO(lot.start_date) : lot.end_date ? parseISO(lot.end_date) : null;
                  const end = lot.end_date ? parseISO(lot.end_date) : lot.start_date ? parseISO(lot.start_date) : null;
                  const left = start ? (differenceInCalendarDays(start, ganttRange.start) / ganttRange.totalDays) * 100 : 0;
                  const width = start && end
                    ? ((differenceInCalendarDays(end, start) + 1) / ganttRange.totalDays) * 100
                    : 0;
                  const progress = Math.max(0, Math.min(100, Number(lot.progress || 0)));
                  const overdue = lot.end_date && lot.end_date < format(new Date(), "yyyy-MM-dd") && lot.status !== "completed";
                  return (
                    <div key={lot.id} className="grid grid-cols-[260px_160px_1fr_90px] border-b border-dashboard-border last:border-b-0">
                      <div className="px-4 py-3">
                        <p className="text-sm font-semibold text-white truncate">{lot.name}</p>
                        <p className="text-[11px] text-slate-600">
                          {lot.status} • {progress}%
                          {overdue ? " • en retard" : ""}
                        </p>
                      </div>
                      <div className="px-4 py-3">
                        <p className="text-xs text-slate-400">
                          {lot.start_date ? format(parseISO(lot.start_date), "dd/MM") : "—"} {"→"}{" "}
                          {lot.end_date ? format(parseISO(lot.end_date), "dd/MM") : "—"}
                        </p>
                      </div>
                      <div className="px-4 py-3">
                        <div className={clsx("relative h-8 rounded-xl border overflow-hidden", overdue ? "border-red-500/20" : "border-dashboard-border")}>
                          <div className="absolute inset-0 bg-dashboard-bg" />
                          {hasDates ? (
                            <div
                              className={clsx(
                                "absolute top-0 bottom-0 rounded-xl border",
                                overdue ? "bg-red-500/10 border-red-500/20" : "bg-accent-blue/10 border-accent-blue/20"
                              )}
                              style={{ left: `${Math.max(0, left)}%`, width: `${Math.max(1, width)}%` }}
                              title={lot.name}
                            >
                              <div className="absolute inset-y-0 left-0 bg-accent-blue/30" style={{ width: `${progress}%` }} />
                            </div>
                          ) : (
                            <div className="absolute inset-0 flex items-center justify-center text-[11px] text-slate-600">
                              Sans dates
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="px-4 py-3 flex items-center justify-end">
                        <button className="btn-secondary text-xs" onClick={() => openEditLot(lot)}>
                          Modifier
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Create Event Modal */}
      <Modal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        title="Nouvel événement"
        subtitle="Ajouter un événement au planning"
        size="lg"
      >
        <EventForm
          onSuccess={() => setShowCreateModal(false)}
          onCancel={() => setShowCreateModal(false)}
        />
      </Modal>

      {/* Edit Event Modal */}
      <Modal
        isOpen={!!editingEvent}
        onClose={() => setEditingEvent(null)}
        title="Modifier l'événement"
        subtitle={editingEvent?.title || ""}
        size="lg"
      >
        {editingEvent ? (
          <div className="space-y-4">
            <div className="flex justify-end">
              <button
                className="btn-secondary text-sm"
                onClick={async () => {
                  if (!editingEvent?.id) return;
                  if (!confirm("Supprimer cet événement ?")) return;
                  try {
                    await deleteEvent.mutateAsync(editingEvent.id);
                    toast.success("Événement supprimé");
                    setEditingEvent(null);
                  } catch (e: any) {
                    toast.error(e?.message || "Erreur suppression");
                  }
                }}
                disabled={deleteEvent.isPending}
              >
                {deleteEvent.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                Supprimer
              </button>
            </div>
            <EventForm
              eventId={editingEvent.id}
              initialData={editingEvent}
              onSuccess={() => setEditingEvent(null)}
              onCancel={() => setEditingEvent(null)}
            />
          </div>
        ) : null}
      </Modal>

      {/* Edit Lot Modal */}
      <Modal
        isOpen={!!editingLot}
        onClose={() => setEditingLot(null)}
        title="Modifier le lot"
        subtitle={editingLot?.name || ""}
        size="md"
      >
        {editingLot ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1.5">Début</label>
                <input
                  type="date"
                  className="input-field w-full"
                  value={lotForm.start_date}
                  onChange={(e) => setLotForm((p) => ({ ...p, start_date: e.target.value }))}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1.5">Fin</label>
                <input
                  type="date"
                  className="input-field w-full"
                  value={lotForm.end_date}
                  onChange={(e) => setLotForm((p) => ({ ...p, end_date: e.target.value }))}
                  min={lotForm.start_date || undefined}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1.5">Statut</label>
                <select
                  className="input-field w-full"
                  value={lotForm.status}
                  onChange={(e) => setLotForm((p) => ({ ...p, status: e.target.value }))}
                >
                  <option value="pending">À faire</option>
                  <option value="in_progress">En cours</option>
                  <option value="completed">Terminé</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1.5">Progression (%)</label>
                <input
                  type="number"
                  className="input-field w-full"
                  min={0}
                  max={100}
                  step={1}
                  value={lotForm.progress}
                  onChange={(e) => setLotForm((p) => ({ ...p, progress: Number(e.target.value) || 0 }))}
                />
              </div>
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button className="btn-secondary" onClick={() => setEditingLot(null)} disabled={updateLot.isPending}>
                Annuler
              </button>
              <button
                className="btn-primary"
                disabled={updateLot.isPending}
                onClick={async () => {
                  try {
                    await updateLot.mutateAsync({
                      id: editingLot.id,
                      data: {
                        start_date: lotForm.start_date || null,
                        end_date: lotForm.end_date || null,
                        status: lotForm.status,
                        progress: Math.max(0, Math.min(100, Number(lotForm.progress) || 0)),
                      },
                    });
                    toast.success("Lot mis à jour");
                    setEditingLot(null);
                  } catch (e: any) {
                    toast.error(e?.message || "Erreur");
                  }
                }}
              >
                {updateLot.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                Enregistrer
              </button>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
