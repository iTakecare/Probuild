"use client";

import React, { useMemo, useState } from "react";
import { Plus, Layers, Loader2, Pencil, Trash2 } from "lucide-react";
import toast from "react-hot-toast";
import { clsx } from "clsx";
import { useProjects } from "@/lib/hooks/useChantiers";
import { useProjectLots, useCreateLot, useUpdateLot, useDeleteLot } from "@/lib/hooks/useLots";
import { formatCurrency, formatDate } from "@/lib/utils/format";
import Modal from "@/components/ui/Modal";
import LoadingSkeleton from "@/components/ui/LoadingSkeleton";

type LotFormState = {
  id?: string;
  name: string;
  description: string;
  status: "pending" | "in_progress" | "completed";
  start_date: string;
  end_date: string;
  progress: number;
  budget: number;
  spent: number;
};

const statusLabel: Record<string, { label: string; class: string }> = {
  pending: { label: "A venir", class: "badge-purple" },
  in_progress: { label: "En cours", class: "badge-blue" },
  completed: { label: "Termine", class: "badge-green" },
};

function marginPercent(budget: number, spent: number) {
  if (!budget || budget <= 0) return 0;
  return ((budget - spent) / budget) * 100;
}

export default function LotsPage() {
  const { data: projectsData, isLoading: loadingProjects } = useProjects({ limit: 200 });
  const [projectId, setProjectId] = useState("");
  const { data: lots = [], isLoading: loadingLots } = useProjectLots(projectId || undefined);
  const createLot = useCreateLot();
  const updateLot = useUpdateLot(projectId || undefined);
  const deleteLot = useDeleteLot(projectId || undefined);

  const projects = projectsData?.data || [];
  const selectedProject = useMemo(
    () => projects.find((p: any) => p.id === projectId) || null,
    [projects, projectId]
  );

  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState<LotFormState>({
    name: "",
    description: "",
    status: "pending",
    start_date: "",
    end_date: "",
    progress: 0,
    budget: 0,
    spent: 0,
  });

  const openCreate = () => {
    if (!projectId) {
      toast.error("Sélectionnez un chantier");
      return;
    }
    setForm({
      name: "",
      description: "",
      status: "pending",
      start_date: "",
      end_date: "",
      progress: 0,
      budget: 0,
      spent: 0,
    });
    setShowModal(true);
  };

  const openEdit = (lot: any) => {
    setForm({
      id: lot.id,
      name: lot.name || "",
      description: lot.description || "",
      status: (lot.status || "pending") as any,
      start_date: lot.start_date || "",
      end_date: lot.end_date || "",
      progress: Number(lot.progress || 0),
      budget: Number(lot.budget || 0),
      spent: Number(lot.spent || 0),
    });
    setShowModal(true);
  };

  const onSave = async () => {
    if (!projectId) return;
    if (!form.name.trim()) {
      toast.error("Nom du lot requis");
      return;
    }

    try {
      if (form.id) {
        await updateLot.mutateAsync({
          id: form.id,
          data: {
            name: form.name.trim(),
            description: form.description || null,
            status: form.status,
            start_date: form.start_date || null,
            end_date: form.end_date || null,
            progress: form.progress,
            budget: form.budget,
            spent: form.spent,
          },
        });
        toast.success("Lot mis a jour");
      } else {
        await createLot.mutateAsync({
          project_id: projectId,
          name: form.name.trim(),
          description: form.description || null,
          status: form.status,
          start_date: form.start_date || null,
          end_date: form.end_date || null,
          progress: form.progress,
          budget: form.budget,
          spent: form.spent,
          order_index: lots.length,
        });
        toast.success("Lot cree");
      }

      setShowModal(false);
    } catch (e: any) {
      toast.error(e?.message || "Erreur lors de l'enregistrement");
    }
  };

  const onDelete = async (lotId: string) => {
    if (!confirm("Supprimer ce lot ?")) return;
    try {
      await deleteLot.mutateAsync(lotId);
      toast.success("Lot supprime");
    } catch (e: any) {
      toast.error(e?.message || "Erreur lors de la suppression");
    }
  };

  const busy = createLot.isPending || updateLot.isPending || deleteLot.isPending;

  return (
    <div className="space-y-6 animate-fadeIn">
      <div className="glass-card p-6">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-xl bg-accent-blue/10 flex items-center justify-center">
            <Layers className="w-5 h-5 text-accent-blue" />
          </div>
          <div className="flex-1">
            <h2 className="text-sm font-semibold text-white">Base de structuration</h2>
            <p className="text-xs text-slate-400 mt-1 max-w-3xl">
              Les lots structurent le chantier par corps de metier. Ils servent de base au planning, a la consultation
              des sous-traitants et au pilotage de la marge.
            </p>
          </div>
        </div>
      </div>

      <div className="glass-card p-6">
        <div className="flex items-end gap-4">
          <div className="flex-1">
            <label className="block text-xs font-medium text-slate-400 mb-1.5">Chantier</label>
            {loadingProjects ? (
              <div className="h-10 rounded-xl bg-dashboard-card border border-dashboard-border animate-pulse" />
            ) : (
              <select value={projectId} onChange={(e) => setProjectId(e.target.value)} className="input-field w-full">
                <option value="">Selectionner un chantier...</option>
                {projects.map((p: any) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <button className="btn-primary text-sm" onClick={openCreate} disabled={!projectId || busy}>
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            Nouveau lot
          </button>
        </div>

        {selectedProject && (
          <p className="text-xs text-slate-500 mt-3">
            Projet: <span className="text-slate-300 font-medium">{selectedProject.name}</span>
          </p>
        )}
      </div>

      {loadingLots ? (
        <LoadingSkeleton variant="table" count={6} />
      ) : !projectId ? (
        <div className="glass-card p-10 text-center text-slate-500">
          <p className="text-sm">Selectionnez un chantier pour afficher ses lots.</p>
        </div>
      ) : (lots as any[]).length === 0 ? (
        <div className="glass-card p-10 text-center text-slate-500">
          <p className="text-sm">Aucun lot pour ce chantier</p>
          <p className="text-xs mt-1">Creez les corps de metier (gros oeuvre, toiture, ...).</p>
        </div>
      ) : (
        <div className="glass-card overflow-hidden">
          <table className="w-full">
            <thead>
              <tr className="border-b border-dashboard-border">
                <th className="text-left px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Lot</th>
                <th className="text-left px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Statut</th>
                <th className="text-left px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Periode</th>
                <th className="text-left px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Budget</th>
                <th className="text-left px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Marge</th>
                <th className="px-6 py-4"></th>
              </tr>
            </thead>
            <tbody>
              {(lots as any[]).map((lot: any) => {
                const cfg = statusLabel[lot.status] || { label: lot.status, class: "badge-blue" };
                const mp = marginPercent(Number(lot.budget || 0), Number(lot.spent || 0));
                return (
                  <tr key={lot.id} className="table-row group">
                    <td className="px-6 py-4">
                      <p className="text-sm font-medium text-white">{lot.name}</p>
                      {lot.description && <p className="text-xs text-slate-600 mt-0.5">{lot.description}</p>}
                      <div className="mt-2">
                        <div className="flex items-center justify-between text-[10px] text-slate-600">
                          <span>Progression</span>
                          <span className="text-slate-300 font-semibold">{lot.progress || 0}%</span>
                        </div>
                        <div className="w-full h-2 bg-dashboard-bg rounded-full overflow-hidden mt-1">
                          <div className="h-full bg-accent-blue" style={{ width: `${lot.progress || 0}%` }} />
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <span className={cfg.class}>{cfg.label}</span>
                    </td>
                    <td className="px-6 py-4">
                      <p className="text-xs text-slate-500">
                        {lot.start_date ? formatDate(lot.start_date) : "—"}{" "}
                        {lot.end_date ? `→ ${formatDate(lot.end_date)}` : ""}
                      </p>
                    </td>
                    <td className="px-6 py-4">
                      <p className="text-xs text-slate-300 font-semibold">{formatCurrency(lot.budget || 0)}</p>
                      <p className="text-[11px] text-slate-600">
                        depense: <span className="text-slate-400">{formatCurrency(lot.spent || 0)}</span>
                      </p>
                    </td>
                    <td className="px-6 py-4">
                      <span
                        className={clsx(
                          "text-xs font-bold",
                          mp >= 20 ? "text-green-400" : mp >= 0 ? "text-orange-400" : "text-red-400"
                        )}
                      >
                        {Number.isFinite(mp) ? `${mp.toFixed(1)}%` : "—"}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button
                          className="p-1.5 rounded-lg hover:bg-dashboard-card text-slate-400 hover:text-white"
                          title="Modifier"
                          onClick={() => openEdit(lot)}
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          className="p-1.5 rounded-lg hover:bg-dashboard-card text-slate-400 hover:text-red-400"
                          title="Supprimer"
                          onClick={() => onDelete(lot.id)}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title={form.id ? "Modifier un lot" : "Nouveau lot"}
        subtitle={selectedProject ? selectedProject.name : undefined}
        size="lg"
      >
        <div className="p-6 space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2">
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Nom *</label>
              <input
                className="input-field w-full"
                value={form.name}
                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                placeholder="Ex: Gros oeuvre"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Statut</label>
              <select
                className="input-field w-full"
                value={form.status}
                onChange={(e) => setForm((p) => ({ ...p, status: e.target.value as any }))}
              >
                <option value="pending">A venir</option>
                <option value="in_progress">En cours</option>
                <option value="completed">Termine</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Progression (%)</label>
              <input
                type="number"
                className="input-field w-full"
                value={form.progress}
                onChange={(e) => setForm((p) => ({ ...p, progress: Number(e.target.value) }))}
                min={0}
                max={100}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Debut</label>
              <input
                type="date"
                className="input-field w-full"
                value={form.start_date}
                onChange={(e) => setForm((p) => ({ ...p, start_date: e.target.value }))}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Fin</label>
              <input
                type="date"
                className="input-field w-full"
                value={form.end_date}
                onChange={(e) => setForm((p) => ({ ...p, end_date: e.target.value }))}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Budget (vente)</label>
              <input
                type="number"
                className="input-field w-full"
                value={form.budget}
                onChange={(e) => setForm((p) => ({ ...p, budget: Number(e.target.value) }))}
                min={0}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Depense (cout)</label>
              <input
                type="number"
                className="input-field w-full"
                value={form.spent}
                onChange={(e) => setForm((p) => ({ ...p, spent: Number(e.target.value) }))}
                min={0}
              />
            </div>

            <div className="col-span-2">
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Description</label>
              <textarea
                className="input-field w-full resize-none"
                rows={3}
                value={form.description}
                onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                placeholder="Contexte, points d'attention, etendue..."
              />
            </div>
          </div>

          <div className="flex justify-end gap-3">
            <button className="btn-secondary" onClick={() => setShowModal(false)}>
              Annuler
            </button>
            <button className="btn-primary" onClick={() => void onSave()} disabled={busy}>
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              Enregistrer
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

