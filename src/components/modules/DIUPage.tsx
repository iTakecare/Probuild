"use client";

import React, { useMemo, useState } from "react";
import { FileText, Loader2, Sparkles, ExternalLink } from "lucide-react";
import toast from "react-hot-toast";
import { clsx } from "clsx";
import { useAuth } from "@/lib/hooks/useAuth";
import { useProjects } from "@/lib/hooks/useChantiers";
import { useDocuments } from "@/lib/hooks/useDocuments";
import { useReports, useCreateReport } from "@/lib/hooks/useReports";
import { formatDate } from "@/lib/utils/format";
import LoadingSkeleton from "@/components/ui/LoadingSkeleton";

const categories = [
  { id: "plan", label: "Plans" },
  { id: "nit", label: "NIT / Conformite" },
  { id: "rapport", label: "Rapports" },
  { id: "photo", label: "Photos" },
  { id: "cahier_charges", label: "Cahier des charges" },
  { id: "contrat", label: "Contrats" },
  { id: "autre", label: "Autres" },
];

export default function DIUPage() {
  const { companyId } = useAuth();
  const { data: projectsData, isLoading: loadingProjects } = useProjects({ limit: 200 });
  const [projectId, setProjectId] = useState("");
  const [selectedCats, setSelectedCats] = useState<string[]>(["plan", "nit", "rapport", "cahier_charges"]);
  const [generated, setGenerated] = useState<string>("");
  const [generating, setGenerating] = useState(false);

  const { data: docsData, isLoading: loadingDocs } = useDocuments({
    project_id: projectId || undefined,
    page: 1,
    limit: 50,
  });

  const { data: reports = [], isLoading: loadingReports } = useReports({
    type: "conformite",
    project_id: projectId || undefined,
  });
  const createReport = useCreateReport();

  const projects = projectsData?.data || [];
  const selectedProject = useMemo(
    () => projects.find((p: any) => p.id === projectId) || null,
    [projects, projectId]
  );

  const docs = (docsData?.data || []) as any[];
  const filteredDocs = useMemo(() => {
    if (!selectedCats.length) return [];
    return docs.filter((d) => selectedCats.includes(d.category || "autre"));
  }, [docs, selectedCats]);

  const diuReports = useMemo(() => {
    return (reports as any[]).filter((r: any) => r?.content?.module === "diu");
  }, [reports]);

  const toggleCat = (catId: string) => {
    setSelectedCats((prev) => (prev.includes(catId) ? prev.filter((c) => c !== catId) : [...prev, catId]));
  };

  const generateDIU = async () => {
    if (!projectId) {
      toast.error("Sélectionnez un chantier");
      return;
    }
    setGenerating(true);
    setGenerated("");
    try {
      const context = {
        module: "diu",
        project: selectedProject
          ? {
              id: selectedProject.id,
              name: selectedProject.name,
              address: selectedProject.address,
              city: selectedProject.city,
              start_date: selectedProject.start_date,
              end_date: selectedProject.end_date,
            }
          : null,
        documents: filteredDocs.map((d) => ({
          id: d.id,
          name: d.name,
          category: d.category,
          file_url: d.file_url,
        })),
      };

      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "diu_generation",
          message:
            "Genere un DIU conforme a la reglementation belge. Structure le document, liste les pieces a joindre et les points d'attention pour les interventions ulterieures.",
          context,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erreur IA");
      setGenerated(data.content || "");
    } catch (e: any) {
      toast.error(e?.message || "Erreur lors de la generation");
    } finally {
      setGenerating(false);
    }
  };

  const saveDIU = async () => {
    if (!companyId) return;
    if (!projectId) {
      toast.error("Sélectionnez un chantier");
      return;
    }
    if (!generated.trim()) {
      toast.error("Generez le DIU avant de l'enregistrer");
      return;
    }
    try {
      const report = await createReport.mutateAsync({
        company_id: companyId,
        project_id: projectId,
        title: `DIU - ${selectedProject?.name || "Chantier"}`,
        type: "conformite",
        content: {
          module: "diu",
          text: generated,
          included_categories: selectedCats,
          included_documents: filteredDocs.map((d) => ({ id: d.id, name: d.name, category: d.category, file_url: d.file_url })),
          generated_at: new Date().toISOString(),
        },
      });
      toast.success("DIU enregistre dans les rapports");
      if ((report as any)?.id) {
        window.open(`/api/pdf/report/${(report as any).id}`, "_blank");
      }
    } catch (e: any) {
      toast.error(e?.message || "Erreur lors de l'enregistrement");
    }
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      <div className="glass-card p-6">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-xl bg-accent-blue/10 flex items-center justify-center">
            <FileText className="w-5 h-5 text-accent-blue" />
          </div>
          <div className="flex-1">
            <h2 className="text-sm font-semibold text-white">DIU (Belgique)</h2>
            <p className="text-xs text-slate-400 mt-1 max-w-3xl">
              Le DIU compile les informations utiles pour les interventions ulterieures. BuildFlow le genere a partir du
              chantier, des plans, documents et rapports, puis l&apos;exporte.
            </p>
          </div>
        </div>
      </div>

      <div className="glass-card p-6">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-end">
          <div className="lg:col-span-2">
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
          <div className="flex justify-end gap-3">
            <button className="btn-secondary text-sm" onClick={() => void generateDIU()} disabled={!projectId || generating}>
              {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              Generer
            </button>
            <button className="btn-primary text-sm" onClick={() => void saveDIU()} disabled={!projectId || createReport.isPending || !generated.trim()}>
              {createReport.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              Enregistrer
            </button>
          </div>
        </div>

        <div className="mt-4">
          <p className="text-[10px] font-semibold text-slate-600 uppercase tracking-wider">Pieces a inclure</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {categories.map((c) => (
              <button
                key={c.id}
                onClick={() => toggleCat(c.id)}
                className={clsx(
                  "text-xs px-3 py-1.5 rounded-full border transition-all",
                  selectedCats.includes(c.id)
                    ? "bg-accent-blue/10 border-accent-blue/20 text-white"
                    : "bg-dashboard-card border-dashboard-border text-slate-400 hover:text-white"
                )}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4">
          <h3 className="text-sm font-semibold text-white">Documents detectes</h3>
          {loadingDocs ? (
            <LoadingSkeleton variant="table" count={4} />
          ) : !projectId ? (
            <p className="text-xs text-slate-500 mt-2">Selectionnez un chantier pour charger les documents.</p>
          ) : filteredDocs.length === 0 ? (
            <p className="text-xs text-slate-500 mt-2">Aucun document dans les categories selectionnees.</p>
          ) : (
            <div className="mt-2 space-y-2">
              {filteredDocs.slice(0, 10).map((d) => (
                <div key={d.id} className="p-3 rounded-xl bg-dashboard-card border border-dashboard-border">
                  <p className="text-sm text-white font-medium">{d.name}</p>
                  <p className="text-[11px] text-slate-600">
                    {d.category || "autre"} {d.created_at ? `• ${formatDate(d.created_at)}` : ""}
                  </p>
                </div>
              ))}
              {filteredDocs.length > 10 && (
                <p className="text-xs text-slate-600">+ {filteredDocs.length - 10} autres documents...</p>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="glass-card p-6">
        <h3 className="text-sm font-semibold text-white">DIU genere</h3>
        {generating ? (
          <div className="py-10 text-center text-slate-500">
            <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2" />
            <p className="text-sm">Generation en cours...</p>
          </div>
        ) : generated ? (
          <pre className="mt-3 whitespace-pre-wrap text-sm text-slate-200 leading-relaxed">{generated}</pre>
        ) : (
          <p className="text-xs text-slate-500 mt-2">Cliquez sur &quot;Generer&quot; pour produire le DIU.</p>
        )}
      </div>

      <div className="glass-card p-6">
        <h3 className="text-sm font-semibold text-white">Historique DIU</h3>
        {!projectId ? (
          <p className="text-xs text-slate-500 mt-2">Selectionnez un chantier pour afficher les DIU.</p>
        ) : loadingReports ? (
          <LoadingSkeleton variant="table" count={4} />
        ) : diuReports.length === 0 ? (
          <p className="text-xs text-slate-500 mt-2">Aucun DIU enregistre.</p>
        ) : (
          <div className="mt-3 space-y-2">
            {diuReports.map((r: any) => (
              <div key={r.id} className="p-4 rounded-xl bg-dashboard-card border border-dashboard-border">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white truncate">{r.title}</p>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {r.created_at ? `Cree le ${formatDate(r.created_at)}` : ""}
                    </p>
                  </div>
                  <button
                    className="btn-secondary text-xs"
                    onClick={() => window.open(`/api/pdf/report/${r.id}`, "_blank")}
                    title="Ouvrir PDF"
                  >
                    PDF <ExternalLink className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
