"use client";

import React, { useMemo, useState } from "react";
import { Upload, FileText, Plus, Save, Loader2, Ruler, ArrowUpRight, Download } from "lucide-react";
import toast from "react-hot-toast";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/lib/hooks/useAuth";
import { useProjects } from "@/lib/hooks/useChantiers";
import { useProjectLots } from "@/lib/hooks/useLots";
import { useDocuments, useUploadDocument } from "@/lib/hooks/useDocuments";
import { useCreateReport } from "@/lib/hooks/useReports";
import { createClient } from "@/lib/supabase/client";
import { formatDate } from "@/lib/utils/format";
import LoadingSkeleton from "@/components/ui/LoadingSkeleton";

type MeasureUnit = "m2" | "m3" | "ml";

type Measure = {
  label: string;
  unit: MeasureUnit;
  value: number;
  round_up: boolean;
  lot_id?: string;
};

function roundUp(value: number, unit: MeasureUnit) {
  // Simple rule: always round up to the next 0.1 (m2/m3/ml) to mimic chantier safety buffer.
  const step = 0.1;
  return Math.ceil(value / step) * step;
}

function downloadText(filename: string, text: string, mime: string) {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export default function MetreIAPage() {
  const { companyId, user } = useAuth();
  const queryClient = useQueryClient();
  const [projectId, setProjectId] = useState("");
  const [scale, setScale] = useState("1:50");
  const [measures, setMeasures] = useState<Measure[]>([]);

  const { data: projectsData, isLoading: loadingProjects } = useProjects({ limit: 200 });
  const { data: lots = [] } = useProjectLots(projectId || undefined);
  const uploadDocument = useUploadDocument();
  const createReport = useCreateReport();

  const { data: planDocsData, isLoading: loadingPlans } = useDocuments({
    project_id: projectId || undefined,
    category: "plan",
    page: 1,
    limit: 10,
  });

  const projects = projectsData?.data || [];
  const selectedProject = useMemo(
    () => projects.find((p: any) => p.id === projectId) || null,
    [projects, projectId]
  );

  const plans = planDocsData?.data || [];

  const addMeasure = () => {
    setMeasures((prev) => [...prev, { label: "", unit: "m2", value: 0, round_up: true, lot_id: "" }]);
  };

  const updateMeasure = (idx: number, patch: Partial<Measure>) => {
    setMeasures((prev) => prev.map((m, i) => (i === idx ? { ...m, ...patch } : m)));
  };

  const removeMeasure = (idx: number) => {
    setMeasures((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleUploadPlan = async (file: File) => {
    if (!projectId) {
      toast.error("Sélectionnez un chantier avant d'importer un plan");
      return;
    }
    try {
      await uploadDocument.mutateAsync({
        file,
        metadata: {
          project_id: projectId,
          category: "plan",
          uploaded_by: user?.id,
        },
      });
      toast.success("Plan importé");
    } catch (e: any) {
      toast.error(e?.message || "Erreur lors de l'import");
    }
  };

  const handleSaveReport = async () => {
    if (!companyId) return;
    if (!projectId) {
      toast.error("Sélectionnez un chantier");
      return;
    }

    const cleaned = measures
      .map((m) => ({
        ...m,
        label: m.label.trim(),
        value: Number(m.value) || 0,
        lot_id: m.lot_id || "",
      }))
      .filter((m) => m.label.length > 0);

    if (cleaned.length === 0) {
      toast.error("Ajoutez au moins une mesure");
      return;
    }

    const enriched = cleaned.map((m) => ({
      ...m,
      computed: m.round_up ? roundUp(m.value, m.unit) : m.value,
    }));

    const content = {
      module: "metre_ia",
      scale,
      measures: enriched,
      plans: plans.map((p: any) => ({ id: p.id, name: p.name, file_url: p.file_url })),
      generated_at: new Date().toISOString(),
    };

    try {
      await createReport.mutateAsync({
        company_id: companyId,
        project_id: projectId,
        title: `Métré - ${selectedProject?.name || "Chantier"}`,
        type: "technique",
        content,
      });
      toast.success("Métré enregistré");

      // Feed lots (project_phases.metre) for measures that are assigned to a lot.
      const byLot = new Map<string, any[]>();
      enriched.forEach((m) => {
        if (!m.lot_id) return;
        const list = byLot.get(m.lot_id) || [];
        list.push(m);
        byLot.set(m.lot_id, list);
      });

      if (byLot.size > 0) {
        const supabase = createClient();
        const generated_at = new Date().toISOString();
        const lotUpdates = Array.from(byLot.entries()).map(async ([lotId, lotMeasures]) => {
          const payload = {
            module: "metre_ia",
            scale,
            generated_at,
            plans: plans.map((p: any) => ({ id: p.id, name: p.name, file_url: p.file_url })),
            measures: lotMeasures,
          };

          const { error } = await supabase
            .from("project_phases")
            .update({ metre: payload as any })
            .eq("id", lotId);
          if (error) throw error;
        });

        try {
          await Promise.all(lotUpdates);
          queryClient.invalidateQueries({ queryKey: ["lots", "project", projectId] });
          queryClient.invalidateQueries({ queryKey: ["projects"] });
          toast.success("Lots mis à jour (métré)");
        } catch (e: any) {
          console.warn("Metre lots update failed:", e);
          toast.error("Métré enregistré, mais mise à jour des lots impossible");
        }
      }
    } catch (e: any) {
      toast.error(e?.message || "Erreur lors de l'enregistrement");
    }
  };

  const exportCsv = () => {
    if (!projectId) {
      toast.error("Sélectionnez un chantier");
      return;
    }

    const cleaned = measures
      .map((m) => ({
        ...m,
        label: m.label.trim(),
        value: Number(m.value) || 0,
        lot_id: m.lot_id || "",
      }))
      .filter((m) => m.label.length > 0);

    if (cleaned.length === 0) {
      toast.error("Aucune mesure à exporter");
      return;
    }

    const rows = cleaned.map((m) => {
      const computed = m.round_up ? roundUp(m.value, m.unit) : m.value;
      const lotName = (lots as any[]).find((l: any) => l.id === m.lot_id)?.name || "";
      return {
        label: m.label,
        unit: m.unit,
        value: m.value,
        computed,
        round_up: m.round_up ? "1" : "0",
        lot: lotName,
      };
    });

    const header = ["label", "unit", "value", "computed", "round_up", "lot"];
    const csv = [header.join(";")]
      .concat(
        rows.map((r) =>
          header
            .map((k) => String((r as any)[k] ?? "").replaceAll(";", ","))
            .join(";")
        )
      )
      .join("\n");

    const name = selectedProject?.name ? selectedProject.name.replaceAll("/", "-") : "chantier";
    downloadText(`metre-${name}-${new Date().toISOString().slice(0, 10)}.csv`, csv, "text/csv;charset=utf-8");
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Context */}
      <div className="glass-card p-6">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-xl bg-accent-blue/10 flex items-center justify-center">
            <Ruler className="w-5 h-5 text-accent-blue" />
          </div>
          <div className="flex-1">
            <h2 className="text-sm font-semibold text-white">Objectif</h2>
            <p className="text-xs text-slate-400 mt-1 max-w-3xl">
              Importer un plan, valider l&apos;echelle, produire des quantites (m2, m3, ml) et les reutiliser dans les lots,
              consultations sous-traitants et estimations financieres.
            </p>
          </div>
        </div>
      </div>

      {/* Project selector */}
      <div className="glass-card p-6">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-end">
          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-slate-400 mb-1.5">Chantier</label>
            {loadingProjects ? (
              <div className="h-10 rounded-xl bg-dashboard-card border border-dashboard-border animate-pulse" />
            ) : (
              <select value={projectId} onChange={(e) => setProjectId(e.target.value)} className="input-field w-full">
                <option value="">Sélectionner un chantier...</option>
                {projects.map((p: any) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            )}
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">Echelle (ex: 1:50)</label>
            <input value={scale} onChange={(e) => setScale(e.target.value)} className="input-field w-full" />
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between">
          <div className="text-xs text-slate-500">
            {selectedProject ? (
              <>
                Projet: <span className="text-slate-300 font-medium">{selectedProject.name}</span>
              </>
            ) : (
              "Sélectionnez un chantier pour lier les plans et le métrés."
            )}
          </div>
          <div className="flex items-center gap-3">
            <label className="btn-secondary text-xs cursor-pointer">
              <Upload className="w-4 h-4" />
              Importer plan
              <input
                type="file"
                accept="application/pdf,image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleUploadPlan(f);
                  e.currentTarget.value = "";
                }}
                disabled={uploadDocument.isPending}
              />
            </label>
            <button className="btn-secondary text-xs" onClick={exportCsv} disabled={!projectId || measures.length === 0}>
              <Download className="w-4 h-4" />
              Export CSV
            </button>
            <button className="btn-primary text-xs" onClick={handleSaveReport} disabled={createReport.isPending}>
              {createReport.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              Enregistrer
            </button>
          </div>
        </div>
      </div>

      {/* Plans */}
      <div className="glass-card p-6">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-white">Plans</h3>
            <p className="text-xs text-slate-500 mt-0.5">Plans associes au chantier (categorie: plan)</p>
          </div>
        </div>

        {loadingPlans ? (
          <LoadingSkeleton variant="table" count={3} />
        ) : plans.length === 0 ? (
          <div className="text-center py-8 text-slate-500">
            <FileText className="w-8 h-8 mx-auto mb-2 opacity-30" />
            <p className="text-sm">Aucun plan importe pour ce chantier</p>
          </div>
        ) : (
          <div className="space-y-2 mt-4">
            {plans.map((p: any) => (
              <div key={p.id} className="flex items-center justify-between p-3 rounded-xl bg-dashboard-card border border-dashboard-border">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-white truncate">{p.name}</p>
                  <p className="text-[11px] text-slate-600">
                    {p.created_at ? `Importe le ${formatDate(p.created_at)}` : ""}
                  </p>
                </div>
                {p.file_url && (
                  <a className="btn-secondary text-xs" href={p.file_url} target="_blank" rel="noreferrer">
                    Ouvrir <ArrowUpRight className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Measures */}
      <div className="glass-card p-6">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-white">Quantites</h3>
            <p className="text-xs text-slate-500 mt-0.5">Saisie rapide (en attendant l&apos;extraction automatique).</p>
          </div>
          <button className="btn-secondary text-xs" onClick={addMeasure}>
            <Plus className="w-4 h-4" />
            Ajouter
          </button>
        </div>

        {measures.length === 0 ? (
          <div className="text-center py-10 text-slate-500">
            <p className="text-sm">Aucune quantite</p>
            <p className="text-xs mt-1">Ajoutez des mesures (m2 / m3 / ml) pour alimenter les lots et la consultation.</p>
          </div>
        ) : (
          <div className="mt-4 space-y-2">
            {measures.map((m, idx) => {
              const computed = m.round_up ? roundUp(m.value, m.unit) : m.value;
              return (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center p-3 rounded-xl bg-dashboard-card border border-dashboard-border">
                  <div className="col-span-4">
                    <input
                      value={m.label}
                      onChange={(e) => updateMeasure(idx, { label: e.target.value })}
                      placeholder="Ex: Surface carrelage SDB"
                      className="input-field w-full text-xs"
                    />
                  </div>
                  <div className="col-span-3">
                    <select
                      value={m.lot_id || ""}
                      onChange={(e) => updateMeasure(idx, { lot_id: e.target.value })}
                      className="input-field w-full text-xs"
                      disabled={!projectId}
                    >
                      <option value="">Lot (optionnel)</option>
                      {(lots as any[]).map((l: any) => (
                        <option key={l.id} value={l.id}>
                          {l.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="col-span-2">
                    <select
                      value={m.unit}
                      onChange={(e) => updateMeasure(idx, { unit: e.target.value as MeasureUnit })}
                      className="input-field w-full text-xs"
                    >
                      <option value="m2">m2</option>
                      <option value="m3">m3</option>
                      <option value="ml">ml</option>
                    </select>
                  </div>
                  <div className="col-span-2">
                    <input
                      type="number"
                      value={Number.isFinite(m.value) ? m.value : 0}
                      onChange={(e) => updateMeasure(idx, { value: Number(e.target.value) })}
                      className="input-field w-full text-xs"
                      step={0.1}
                      min={0}
                    />
                  </div>
                  <div className="col-span-1 flex items-center justify-center">
                    <label className="flex items-center gap-2 text-xs text-slate-400 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={m.round_up}
                        onChange={(e) => updateMeasure(idx, { round_up: e.target.checked })}
                      />
                      <span className="hidden lg:inline">Arrondir</span>
                    </label>
                  </div>
                  <div className="col-span-12 flex items-center justify-between gap-3">
                    <p className="text-[11px] text-slate-600">
                      Valeur calculee: <span className="text-slate-300 font-semibold">{computed.toFixed(1)}</span> {m.unit}
                    </p>
                    <button className="text-xs text-slate-400 hover:text-red-400" onClick={() => removeMeasure(idx)}>
                      Suppr.
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
