"use client";

import React, { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/lib/hooks/useAuth";
import { useProjectTasks } from "@/lib/hooks/useChantiers";
import { useCreateTask, useUpdateTask, useDeleteTask } from "@/lib/hooks/useTasks";
import { clsx } from "clsx";
import { Plus, Calendar, Trash2, Pencil, Loader2 } from "lucide-react";
import Modal from "@/components/ui/Modal";
import { formatDate } from "@/lib/utils/format";

type Phase = { id: string; name: string } | null;

type TaskStatus = "todo" | "in_progress" | "review" | "done";
type TaskPriority = "haute" | "moyenne" | "basse";

const columns: Array<{ id: TaskStatus; label: string; badge: string }> = [
  { id: "todo", label: "À faire", badge: "badge-blue" },
  { id: "in_progress", label: "En cours", badge: "badge-orange" },
  { id: "review", label: "Validation", badge: "badge-purple" },
  { id: "done", label: "Fait", badge: "badge-green" },
];

const priorityDot: Record<TaskPriority, string> = {
  haute: "bg-red-500",
  moyenne: "bg-orange-500",
  basse: "bg-green-500",
};

function nextOrderIndex(tasks: any[], status: TaskStatus) {
  const list = tasks.filter((t) => t.status === status);
  const max = list.reduce((m, t) => Math.max(m, Number(t.order_index || 0)), 0);
  return list.length === 0 ? 0 : max + 1;
}

export default function TaskBoard({
  projectId,
  phases,
}: {
  projectId: string;
  phases: Phase[] | undefined;
}) {
  const { companyId } = useAuth();
  const { data: tasks = [], isLoading } = useProjectTasks(projectId);
  const createTask = useCreateTask(projectId);
  const updateTask = useUpdateTask(projectId);
  const deleteTask = useDeleteTask(projectId);

  const supabase = createClient();
  const { data: members = [] } = useQuery({
    queryKey: ["team-members", companyId],
    queryFn: async () => {
      if (!companyId) return [];
      const { data, error } = await supabase
        .from("user_profiles")
        .select("id, first_name, last_name")
        .eq("company_id", companyId)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return data || [];
    },
    enabled: !!companyId,
  });

  const byStatus = useMemo(() => {
    const all = (tasks as any[]).slice().sort((a, b) => Number(a.order_index || 0) - Number(b.order_index || 0));
    const map = new Map<TaskStatus, any[]>();
    columns.forEach((c) => map.set(c.id, []));
    all.forEach((t) => {
      const s = (t.status || "todo") as TaskStatus;
      if (!map.has(s)) map.set(s, []);
      map.get(s)!.push(t);
    });
    return map;
  }, [tasks]);

  const [dragId, setDragId] = useState<string | null>(null);

  const [editing, setEditing] = useState<any | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({
    id: "" as string | null,
    title: "",
    description: "",
    status: "todo" as TaskStatus,
    priority: "moyenne" as TaskPriority,
    due_date: "",
    phase_id: "",
    assigned_to: "",
  });

  const openCreate = (status: TaskStatus) => {
    setEditing(null);
    setForm({
      id: null,
      title: "",
      description: "",
      status,
      priority: "moyenne",
      due_date: "",
      phase_id: "",
      assigned_to: "",
    });
    setShowModal(true);
  };

  const openEdit = (task: any) => {
    setEditing(task);
    setForm({
      id: task.id,
      title: task.title || "",
      description: task.description || "",
      status: (task.status || "todo") as TaskStatus,
      priority: (task.priority || "moyenne") as TaskPriority,
      due_date: task.due_date || "",
      phase_id: task.phase_id || "",
      assigned_to: task.assigned_to || "",
    });
    setShowModal(true);
  };

  const onSave = async () => {
    if (!form.title.trim()) return;

    if (form.id) {
      await updateTask.mutateAsync({
        id: form.id,
        data: {
          title: form.title.trim(),
          description: form.description || null,
          status: form.status,
          priority: form.priority,
          due_date: form.due_date || null,
          phase_id: form.phase_id || null,
          assigned_to: form.assigned_to || null,
        },
      });
      setShowModal(false);
      return;
    }

    await createTask.mutateAsync({
      project_id: projectId,
      phase_id: form.phase_id || null,
      assigned_to: form.assigned_to || null,
      title: form.title.trim(),
      description: form.description || null,
      status: form.status,
      priority: form.priority,
      due_date: form.due_date || null,
      order_index: nextOrderIndex(tasks as any[], form.status),
      tags: [],
    } as any);
    setShowModal(false);
  };

  const onDelete = async (id: string) => {
    if (!confirm("Supprimer cette tâche ?")) return;
    await deleteTask.mutateAsync(id);
    setShowModal(false);
  };

  const busy = createTask.isPending || updateTask.isPending || deleteTask.isPending;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm font-semibold text-white">TaskBoard</p>
          <p className="text-xs text-slate-500 mt-0.5">
            Glissez-déposez pour changer le statut. Les échéances alimentent le Dashboard.
          </p>
        </div>
      </div>

      {isLoading ? (
        <div className="glass-card p-10 text-center text-slate-500">
          <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2" />
          <p className="text-sm">Chargement des tâches...</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
          {columns.map((col) => {
            const list = byStatus.get(col.id) || [];
            return (
              <div
                key={col.id}
                className="glass-card p-4 min-h-[360px]"
                onDragOver={(e) => e.preventDefault()}
                onDrop={async (e) => {
                  e.preventDefault();
                  const id = e.dataTransfer.getData("text/task-id") || dragId;
                  if (!id) return;
                  const t = (tasks as any[]).find((x) => x.id === id);
                  if (!t) return;
                  if (t.status === col.id) return;
                  await updateTask.mutateAsync({
                    id,
                    data: {
                      status: col.id,
                      order_index: nextOrderIndex(tasks as any[], col.id),
                    } as any,
                  });
                  setDragId(null);
                }}
              >
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <span className={col.badge}>{col.label}</span>
                    <span className="text-[10px] text-slate-600">{list.length}</span>
                  </div>
                  <button
                    className="p-1.5 rounded-lg hover:bg-dashboard-card text-slate-400 hover:text-white transition-colors"
                    onClick={() => openCreate(col.id)}
                    title="Ajouter une tâche"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>

                <div className="space-y-2">
                  {list.length === 0 ? (
                    <div className="text-xs text-slate-600 border border-dashed border-dashboard-border rounded-xl p-4 text-center">
                      Déposez une tâche ici
                    </div>
                  ) : (
                    list.map((t: any) => {
                      const prio = (t.priority || "moyenne") as TaskPriority;
                      const member = (members as any[]).find((m: any) => m.id === t.assigned_to) || null;
                      const phase = (phases || []).find((p: any) => p?.id === t.phase_id) || null;
                      return (
                        <div
                          key={t.id}
                          draggable
                          onDragStart={(e) => {
                            setDragId(t.id);
                            e.dataTransfer.setData("text/task-id", t.id);
                            e.dataTransfer.effectAllowed = "move";
                          }}
                          onDoubleClick={() => openEdit(t)}
                          className={clsx(
                            "p-3 rounded-xl bg-dashboard-card border border-dashboard-border hover:bg-dashboard-cardHover transition-colors cursor-grab active:cursor-grabbing"
                          )}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className={clsx("w-2 h-2 rounded-full", priorityDot[prio])} />
                                <p className="text-sm font-semibold text-white truncate">{t.title}</p>
                              </div>
                              {phase && (
                                <p className="text-[11px] text-slate-600 mt-1 truncate">
                                  Lot: <span className="text-slate-400">{(phase as any).name}</span>
                                </p>
                              )}
                            </div>
                            <button
                              className="p-1 rounded-lg hover:bg-dashboard-bg text-slate-400 hover:text-white"
                              onClick={() => openEdit(t)}
                              title="Modifier"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <div className="mt-2 flex items-center justify-between text-[10px] text-slate-600">
                            <span>
                              {member ? `${member.first_name || ""} ${member.last_name || ""}`.trim() : "Non assignée"}
                            </span>
                            {t.due_date && (
                              <span className="flex items-center gap-1 text-slate-500">
                                <Calendar className="w-3 h-3" />
                                {formatDate(t.due_date)}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title={editing ? "Modifier la tâche" : "Nouvelle tâche"}
        size="lg"
      >
        <div className="p-6 space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="lg:col-span-2">
              <label className="text-xs font-medium text-slate-400 mb-1.5 block">Titre *</label>
              <input
                className="input-field w-full"
                value={form.title}
                onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="Ex: Relancer sous-traitant plomberie"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-400 mb-1.5 block">Statut</label>
              <select
                className="input-field w-full"
                value={form.status}
                onChange={(e) => setForm((p) => ({ ...p, status: e.target.value as TaskStatus }))}
              >
                {columns.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-medium text-slate-400 mb-1.5 block">Priorité</label>
              <select
                className="input-field w-full"
                value={form.priority}
                onChange={(e) => setForm((p) => ({ ...p, priority: e.target.value as TaskPriority }))}
              >
                <option value="haute">Haute</option>
                <option value="moyenne">Moyenne</option>
                <option value="basse">Basse</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-medium text-slate-400 mb-1.5 block">Échéance</label>
              <input
                type="date"
                className="input-field w-full"
                value={form.due_date}
                onChange={(e) => setForm((p) => ({ ...p, due_date: e.target.value }))}
              />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-400 mb-1.5 block">Lot (optionnel)</label>
              <select
                className="input-field w-full"
                value={form.phase_id}
                onChange={(e) => setForm((p) => ({ ...p, phase_id: e.target.value }))}
              >
                <option value="">Aucun</option>
                {(phases || [])
                  .filter(Boolean)
                  .map((ph: any) => (
                    <option key={ph.id} value={ph.id}>
                      {ph.name}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-medium text-slate-400 mb-1.5 block">Assignée à</label>
              <select
                className="input-field w-full"
                value={form.assigned_to}
                onChange={(e) => setForm((p) => ({ ...p, assigned_to: e.target.value }))}
              >
                <option value="">Non assignée</option>
                {(members as any[]).map((m: any) => (
                  <option key={m.id} value={m.id}>
                    {`${m.first_name || ""} ${m.last_name || ""}`.trim() || m.id}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="text-xs font-medium text-slate-400 mb-1.5 block">Description (optionnel)</label>
            <textarea
              className="input-field w-full resize-none"
              rows={4}
              value={form.description}
              onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
              placeholder="Détails, contraintes, pièces jointes..."
            />
          </div>

          <div className="flex items-center justify-between gap-3 pt-2">
            {editing ? (
              <button className="btn-secondary text-sm text-red-300 border-red-500/20 hover:border-red-500/40" onClick={() => void onDelete(editing.id)} disabled={busy}>
                <Trash2 className="w-4 h-4" />
                Supprimer
              </button>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-3">
              <button className="btn-secondary text-sm" onClick={() => setShowModal(false)} disabled={busy}>
                Annuler
              </button>
              <button className="btn-primary text-sm" onClick={() => void onSave()} disabled={busy || !form.title.trim()}>
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                Enregistrer
              </button>
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
}

