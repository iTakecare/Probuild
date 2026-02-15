"use client";

import React, { useState, useMemo } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Calendar,
} from "lucide-react";
import { clsx } from "clsx";
import {
  startOfWeek,
  endOfWeek,
  addWeeks,
  subWeeks,
  format,
  parseISO,
  isSameDay,
  getHours,
  getMinutes,
  differenceInMinutes,
  isToday,
} from "date-fns";
import { fr } from "date-fns/locale";
import { useEvents } from "@/lib/hooks/useEvents";
import { useAuth } from "@/lib/hooks/useAuth";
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
  other: "bg-red-500/20 border-red-500/30 text-red-300",
};

export default function PlanningPage() {
  const { companyId } = useAuth();
  const [currentWeekStart, setCurrentWeekStart] = useState(() =>
    startOfWeek(new Date(), { weekStartsOn: 1 })
  );
  const [showCreateModal, setShowCreateModal] = useState(false);

  const weekEnd = endOfWeek(currentWeekStart, { weekStartsOn: 1 });

  const filters = {
    start_date: currentWeekStart.toISOString(),
    end_date: weekEnd.toISOString(),
  };

  const { data: events = [], isLoading } = useEvents(filters);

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
    return (events as any[]).filter((event: any) => {
      const eventDate = parseISO(event.start_time);
      return isSameDay(eventDate, date);
    });
  };

  const getEventPosition = (event: any) => {
    const start = parseISO(event.start_time);
    const end = event.end_time ? parseISO(event.end_time) : new Date(start.getTime() + 60 * 60 * 1000);
    const startHour = getHours(start) + getMinutes(start) / 60;
    const durationMinutes = differenceInMinutes(end, start);
    const topOffset = (startHour - 7) * 48;
    const height = Math.max((durationMinutes / 60) * 48, 24);
    return { top: topOffset, height };
  };

  const weekLabel = `Semaine du ${format(currentWeekStart, "d MMMM yyyy", { locale: fr })}`;

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Controls */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <button
              onClick={goToPreviousWeek}
              className="p-2 rounded-xl bg-dashboard-card border border-dashboard-border hover:bg-dashboard-cardHover transition-all"
            >
              <ChevronLeft className="w-4 h-4 text-slate-400" />
            </button>
            <h3 className="text-lg font-semibold text-white px-2">
              {weekLabel}
            </h3>
            <button
              onClick={goToNextWeek}
              className="p-2 rounded-xl bg-dashboard-card border border-dashboard-border hover:bg-dashboard-cardHover transition-all"
            >
              <ChevronRight className="w-4 h-4 text-slate-400" />
            </button>
          </div>
          <button onClick={goToToday} className="btn-secondary text-xs">
            Aujourd&apos;hui
          </button>
        </div>
        <button className="btn-primary" onClick={() => setShowCreateModal(true)}>
          <Plus className="w-4 h-4" />
          Nouvel événement
        </button>
      </div>

      {/* Calendar Grid */}
      {isLoading ? (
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
                          >
                            <p className="text-[11px] font-semibold truncate">
                              {event.title}
                            </p>
                            <p className="text-[9px] opacity-70 truncate">
                              {event.project?.name || ""}
                            </p>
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
    </div>
  );
}
