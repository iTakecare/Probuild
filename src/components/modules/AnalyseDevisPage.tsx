"use client";

import React, { useMemo, useState } from "react";
import { FileSearch, Loader2, Sparkles } from "lucide-react";
import toast from "react-hot-toast";
import { useProjects } from "@/lib/hooks/useChantiers";
import { useProjectLots } from "@/lib/hooks/useLots";

export default function AnalyseDevisPage() {
  const { data: projectsData, isLoading: loadingProjects } = useProjects({ limit: 200 });
  const [projectId, setProjectId] = useState("");
  const { data: lots = [], isLoading: loadingLots } = useProjectLots(projectId || undefined);
  const [lotId, setLotId] = useState("");

  const [input, setInput] = useState("");
  const [result, setResult] = useState<string>("");
  const [running, setRunning] = useState(false);

  const projects = projectsData?.data || [];
  const selectedProject = useMemo(
    () => projects.find((p: any) => p.id === projectId) || null,
    [projects, projectId]
  );
  const selectedLot = useMemo(
    () => (lots as any[]).find((l: any) => l.id === lotId) || null,
    [lots, lotId]
  );

  const runAnalysis = async () => {
    if (!input.trim()) {
      toast.error("Collez le contenu du devis (texte) ou une synthese.");
      return;
    }

    setRunning(true);
    setResult("");
    try {
      const context = {
        module: "analyse_devis_sous_traitants",
        project: selectedProject ? { id: selectedProject.id, name: selectedProject.name } : null,
        lot: selectedLot ? { id: selectedLot.id, name: selectedLot.name } : null,
      };

      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "financial_analysis",
          message:
            "Analyse ce devis sous-traitant. Extrais les points cles (montant, postes, exclusions, risques, delais) et propose une grille de comparaison.\n\n" +
            input.trim(),
          context,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erreur IA");

      setResult(data.content || "");
    } catch (e: any) {
      toast.error(e?.message || "Erreur lors de l'analyse");
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      <div className="glass-card p-6">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-xl bg-accent-blue/10 flex items-center justify-center">
            <FileSearch className="w-5 h-5 text-accent-blue" />
          </div>
          <div className="flex-1">
            <h2 className="text-sm font-semibold text-white">Comparer intelligemment les offres</h2>
            <p className="text-xs text-slate-400 mt-1 max-w-3xl">
              Cette page sert de couche d&apos;analyse: elle interprete les devis sous-traitants, calcule l&apos;impact et aide a
              selectionner un gagnant. Les integrations &quot;import PDF + comparatif + selection&quot; seront raccordees aux
              consultations.
            </p>
          </div>
        </div>
      </div>

      <div className="glass-card p-6">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-slate-400 mb-1.5">Chantier (optionnel)</label>
            {loadingProjects ? (
              <div className="h-10 rounded-xl bg-dashboard-card border border-dashboard-border animate-pulse" />
            ) : (
              <select value={projectId} onChange={(e) => { setProjectId(e.target.value); setLotId(""); }} className="input-field w-full">
                <option value="">Aucun (analyse generique)</option>
                {projects.map((p: any) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">Lot (optionnel)</label>
            {loadingLots ? (
              <div className="h-10 rounded-xl bg-dashboard-card border border-dashboard-border animate-pulse" />
            ) : (
              <select
                value={lotId}
                onChange={(e) => setLotId(e.target.value)}
                className="input-field w-full"
                disabled={!projectId}
              >
                <option value="">{projectId ? "Selectionner..." : "Selectionnez un chantier"}</option>
                {(lots as any[]).map((l: any) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        <div className="mt-4">
          <label className="block text-xs font-medium text-slate-400 mb-1.5">Texte du devis (collez ici)</label>
          <textarea
            className="input-field w-full resize-none"
            rows={10}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Collez le texte extrait du PDF (ou un resume). Exemple: montant, postes, conditions, exclusions..."
            disabled={running}
          />
          <div className="mt-3 flex justify-end">
            <button className="btn-primary text-sm" onClick={() => void runAnalysis()} disabled={running || !input.trim()}>
              {running ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              Analyser
            </button>
          </div>
        </div>
      </div>

      <div className="glass-card p-6">
        <h3 className="text-sm font-semibold text-white">Resultat</h3>
        {running ? (
          <div className="py-10 text-center text-slate-500">
            <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2" />
            <p className="text-sm">Analyse en cours...</p>
          </div>
        ) : result ? (
          <pre className="mt-3 whitespace-pre-wrap text-sm text-slate-200 leading-relaxed">{result}</pre>
        ) : (
          <p className="text-xs text-slate-500 mt-2">
            Lancez une analyse pour obtenir un comparatif (montant, risques, exclusions, delais, points de vigilance).
          </p>
        )}
      </div>
    </div>
  );
}
