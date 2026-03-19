"use client";

import React, { useMemo, useState } from "react";
import { Calendar, Layers, Pencil, Loader2, ArrowUpRight, Ruler } from "lucide-react";
import { clsx } from "clsx";
import toast from "react-hot-toast";
import { useProjectLots, useUpdateLot } from "@/lib/hooks/useLots";
import { formatCurrency, formatDate } from "@/lib/utils/format";
import Modal from "@/components/ui/Modal";
import LoadingSkeleton from "@/components/ui/LoadingSkeleton";
import Link from "next/link";

const statusCfg: Record<string, { label: string; class: string }> = {
  pending: { label: "A venir", class: "badge-purple" },
  in_progress: { label: "En cours", class: "badge-blue" },
  completed: { label: "Termine", class: "badge-green" },
};

export default function PhaseTimeline({ projectId }: { projectId: string }) {
  const { data: lots = [], isLoading } = useProjectLots(projectId);
  const updateLot = useUpdateLot(projectId);

  const [editing, setEditing] = useState<any | null>(null);
  const [form, setForm] = useState({
    name: "",
    status: "pending",
    start_date: "",
    end_date: "",
    progress: 0,
    budget: 0,
    spent: 0,
  });

  const openEdit = (lot: any) => {
    setEditing(lot);
    setForm({
      name: lot.name || "",
      status: lot.status || "pending",
      start_date: lot.start_date || "",
      end_date: lot.end_date || "",
      progress: Number(lot.progress || 0),
      budget: Number(lot.budget || 0),
      spent: Number(lot.spent || 0),
    });
  };

  const onSave = async () => {
    if (!editing) return;
    try {
      await updateLot.mutateAsync({
        id: editing.id,
        data: {
          name: form.name.trim(),
          status: form.status,
          start_date: form.start_date || null,
          end_date: form.end_date || null,
          progress: Math.max(0, Math.min(100, Number(form.progress) || 0)),
          budget: Number(form.budget) || 0,
          spent: Number(form.spent) || 0,
        },
      });
      toast.success("Lot mis a jour");
      setEditing(null);
    } catch (e: any) {
      toast.error(e?.message || "Erreur mise a jour");
    }
  };

  const totalBudget = useMemo(
    () => (lots as any[]).reduce((sum: number, l: any) => sum + Number(l.budget || 0), 0),
    [lots]
  );
  const totalSpent = useMemo(
    () => (lots as any[]).reduce((sum: number, l: any) => sum + Number(l.spent || 0), 0),
    [lots]
  );

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-white">Phases / Lots (Timeline)</p>
          <p className="text-xs text-slate-500 mt-0.5">
            Base de structuration: budget, depense, dates, progression.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link className="btn-secondary text-xs" href="/lots">
            Ouvrir le module Lots <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="glass-card p-4">
          <p className="text-xs text-slate-500">Budget lots</p>
          <p className="text-xl font-bold text-white mt-1">{formatCurrency(totalBudget)}</p>
        </div>
        <div className="glass-card p-4">
          <p className="text-xs text-slate-500">Depense lots</p>
          <p className="text-xl font-bold text-white mt-1">{formatCurrency(totalSpent)}</p>
        </div>
        <div className="glass-card p-4">
          <p className="text-xs text-slate-500">Marge brute (budget - depense)</p>
          <p className={clsx("text-xl font-bold mt-1", totalBudget - totalSpent >= 0 ? "text-green-400" : "text-red-400")}>
            {formatCurrency(totalBudget - totalSpent)}
          </p>
        </div>
      </div>

      {isLoading ? (
        <LoadingSkeleton variant="table" count={6} />
      ) : (lots as any[]).length === 0 ? (
        <div className="glass-card p-10 text-center text-slate-500">
          <Layers className="w-10 h-10 mx-auto mb-3 opacity-40" />
          <p className="text-sm">Aucun lot sur ce chantier</p>
          <p className="text-xs mt-1">Créez les lots pour activer planning, consultation et marge.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {(lots as any[]).map((l: any) => {
            const cfg = statusCfg[l.status] || { label: l.status, class: "badge-blue" };
            const metreMeasures = Array.isArray(l?.metre?.measures) ? l.metre.measures.length : 0;
            return (
              <div key={l.id} className="glass-card p-5">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className={cfg.class}>{cfg.label}</span>
                      <p className="text-sm font-semibold text-white truncate">{l.name}</p>
                      {metreMeasures > 0 && (
                        <span className="badge bg-slate-500/10 text-slate-300 flex items-center gap-1">
                          <Ruler className="w-3 h-3" />
                          {metreMeasures} mesure{metreMeasures > 1 ? "s" : ""}
                        </span>
                      )}
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-slate-500">
                      <span className="flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5" />
                        {l.start_date ? formatDate(l.start_date) : "—"} {l.end_date ? `→ ${formatDate(l.end_date)}` : ""}
                      </span>
                      <span>
                        Budget: <span className="text-slate-300 font-semibold">{formatCurrency(Number(l.budget || 0))}</span>
                      </span>
                      <span>
                        Depense: <span className="text-slate-300 font-semibold">{formatCurrency(Number(l.spent || 0))}</span>
                      </span>
                    </div>
                  </div>

                  <button
                    className="p-2 rounded-xl bg-dashboard-card border border-dashboard-border hover:bg-dashboard-cardHover text-slate-400 hover:text-white transition-colors"
                    onClick={() => openEdit(l)}
                    title="Modifier"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                </div>

                <div className="mt-4">
                  <div className="flex items-center justify-between text-[10px] text-slate-600 mb-1">
                    <span>Progression</span>
                    <span className="text-slate-300 font-semibold">{Number(l.progress || 0)}%</span>
                  </div>
                  <div className="w-full h-2 bg-dashboard-bg rounded-full overflow-hidden">
                    <div className="h-full bg-accent-blue" style={{ width: `${Number(l.progress || 0)}%` }} />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal isOpen={!!editing} onClose={() => setEditing(null)} title="Modifier le lot" size="lg">
        <div className="p-6 space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="lg:col-span-2">
              <label className="text-xs font-medium text-slate-400 mb-1.5 block">Nom</label>
              <input className="input-field w-full" value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-400 mb-1.5 block">Statut</label>
              <select className="input-field w-full" value={form.status} onChange={(e) => setForm((p) => ({ ...p, status: e.target.value }))}>
                <option value="pending">A venir</option>
                <option value="in_progress">En cours</option>
                <option value="completed">Termine</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-medium text-slate-400 mb-1.5 block">Progression (%)</label>
              <input
                type="number"
                min={0}
                max={100}
                step={1}
                className="input-field w-full"
                value={form.progress}
                onChange={(e) => setForm((p) => ({ ...p, progress: Number(e.target.value) }))}
              />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-400 mb-1.5 block">Début</label>
              <input type="date" className="input-field w-full" value={form.start_date} onChange={(e) => setForm((p) => ({ ...p, start_date: e.target.value }))} />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-400 mb-1.5 block">Fin</label>
              <input type="date" className="input-field w-full" value={form.end_date} onChange={(e) => setForm((p) => ({ ...p, end_date: e.target.value }))} />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-400 mb-1.5 block">Budget</label>
              <input type="number" min={0} step={0.01} className="input-field w-full" value={form.budget} onChange={(e) => setForm((p) => ({ ...p, budget: Number(e.target.value) }))} />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-400 mb-1.5 block">Dépense</label>
              <input type="number" min={0} step={0.01} className="input-field w-full" value={form.spent} onChange={(e) => setForm((p) => ({ ...p, spent: Number(e.target.value) }))} />
              <p className="text-[11px] text-slate-600 mt-1">
                Astuce: la sélection d&apos;une offre sous-traitant peut mettre à jour ce champ automatiquement.
              </p>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button className="btn-secondary text-sm" onClick={() => setEditing(null)} disabled={updateLot.isPending}>
              Annuler
            </button>
            <button className="btn-primary text-sm" onClick={() => void onSave()} disabled={updateLot.isPending || !form.name.trim()}>
              {updateLot.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              Enregistrer
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

