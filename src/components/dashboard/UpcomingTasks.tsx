"use client";

import React from "react";
import { clsx } from "clsx";
import { Calendar, MapPin, User, ChevronRight, Loader2 } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/lib/hooks/useAuth";
import { createClient } from "@/lib/supabase/client";
import { useRouter } from "next/navigation";
import { formatDistanceToNow, format, isToday, isTomorrow, isPast } from "date-fns";
import { fr } from "date-fns/locale";

const priorityColors = {
  haute: "bg-red-500",
  moyenne: "bg-orange-500",
  basse: "bg-green-500",
};

const statusLabels: Record<string, { label: string; class: string }> = {
  todo: { label: "À faire", class: "badge-blue" },
  in_progress: { label: "En cours", class: "badge-orange" },
  review: { label: "Validation", class: "badge-purple" },
};

function formatDueDate(dateStr: string): string {
  const date = new Date(dateStr);
  if (isToday(date)) return "Aujourd'hui";
  if (isTomorrow(date)) return "Demain";
  if (isPast(date)) return `En retard (${format(date, "dd/MM")})`;
  return format(date, "EEE dd MMM", { locale: fr });
}

export default function UpcomingTasks() {
  const { companyId } = useAuth();
  const router = useRouter();

  const { data: tasks, isLoading } = useQuery({
    queryKey: ["dashboard", "upcoming-tasks", companyId],
    queryFn: async () => {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("tasks")
        .select("*, project:projects(name)")
        .eq("company_id", companyId!)
        .in("status", ["todo", "in_progress", "review"])
        .order("due_date", { ascending: true, nullsFirst: false })
        .limit(5);

      if (error) throw error;
      return data || [];
    },
    enabled: !!companyId,
  });

  return (
    <div className="glass-card p-6">
      <div className="flex items-center justify-between mb-5">
        <div>
          <h3 className="text-sm font-semibold text-white">Tâches à venir</h3>
          <p className="text-xs text-slate-500 mt-0.5">Prochaines échéances</p>
        </div>
        <button
          onClick={() => router.push("/planning")}
          className="text-xs text-accent-blue hover:text-blue-400 font-medium transition-colors"
        >
          Voir le planning
        </button>
      </div>

      <div className="space-y-2">
        {isLoading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="w-5 h-5 text-slate-500 animate-spin" />
          </div>
        ) : !tasks || tasks.length === 0 ? (
          <div className="text-center py-8 text-slate-500">
            <p className="text-sm">Aucune tâche en attente</p>
            <p className="text-xs mt-1">Les tâches de vos chantiers apparaîtront ici</p>
          </div>
        ) : (
          tasks.map((task: any) => (
            <div
              key={task.id}
              onClick={() => task.project_id && router.push(`/chantiers/${task.project_id}`)}
              className="flex items-center gap-3 p-3 rounded-xl hover:bg-dashboard-card/50 transition-colors cursor-pointer group"
            >
              <div
                className={clsx(
                  "w-1.5 h-8 rounded-full flex-shrink-0",
                  priorityColors[(task.priority as keyof typeof priorityColors)] || "bg-orange-500"
                )}
              />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-white group-hover:text-accent-blue transition-colors truncate">
                  {task.title}
                </p>
                <div className="flex items-center gap-3 mt-1">
                  {task.project && (
                    <span className="flex items-center gap-1 text-[10px] text-slate-500">
                      <MapPin className="w-3 h-3" />
                      {(task.project as any).name}
                    </span>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-3 flex-shrink-0">
                {task.due_date && (
                  <span className={clsx(
                    "flex items-center gap-1 text-[10px]",
                    isPast(new Date(task.due_date)) && !isToday(new Date(task.due_date))
                      ? "text-red-400"
                      : "text-slate-500"
                  )}>
                    <Calendar className="w-3 h-3" />
                    {formatDueDate(task.due_date)}
                  </span>
                )}
                {statusLabels[task.status] && (
                  <span className={statusLabels[task.status].class}>
                    {statusLabels[task.status].label}
                  </span>
                )}
                <ChevronRight className="w-4 h-4 text-slate-600 group-hover:text-accent-blue transition-colors" />
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
