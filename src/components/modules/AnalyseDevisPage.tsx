"use client";

import React, { useMemo, useState } from "react";
import { ExternalLink, FileSearch, Loader2, Sparkles, CheckCircle2, AlertTriangle, Save } from "lucide-react";
import toast from "react-hot-toast";
import { useProjects } from "@/lib/hooks/useChantiers";
import { useProjectLots } from "@/lib/hooks/useLots";
import { useConsultation, useConsultations } from "@/lib/hooks/useConsultations";
import { createClient } from "@/lib/supabase/client";
import { clsx } from "clsx";
import { formatCurrency } from "@/lib/utils/format";
import { useQueryClient } from "@tanstack/react-query";

export default function AnalyseDevisPage() {
  const queryClient = useQueryClient();
  const { data: projectsData, isLoading: loadingProjects } = useProjects({ limit: 200 });
  const [projectId, setProjectId] = useState("");
  const { data: lots = [], isLoading: loadingLots } = useProjectLots(projectId || undefined);
  const [lotId, setLotId] = useState("");

  const [consultationId, setConsultationId] = useState("");
  const { data: consultationsData, isLoading: loadingConsultations } = useConsultations({
    project_id: projectId || undefined,
    lot_id: lotId || undefined,
    page: 1,
    limit: 50,
  });
  const consultations = consultationsData?.data || [];
  const { data: consultation, isLoading: loadingConsultation } = useConsultation(consultationId || undefined);

  const [selectedOfferId, setSelectedOfferId] = useState<string>("");
  const selectedOffer = useMemo(() => {
    const offers = (consultation as any)?.offers || [];
    return offers.find((o: any) => o.id === selectedOfferId) || null;
  }, [consultation, selectedOfferId]);

  const [summary, setSummary] = useState("");
  const [saving, setSaving] = useState(false);
  const [runningAI, setRunningAI] = useState(false);

  const projects = projectsData?.data || [];
  const selectedProject = useMemo(
    () => projects.find((p: any) => p.id === projectId) || null,
    [projects, projectId]
  );
  const selectedLot = useMemo(
    () => (lots as any[]).find((l: any) => l.id === lotId) || null,
    [lots, lotId]
  );

  const offers = ((consultation as any)?.offers || []) as any[];
  const cheapestOffer = useMemo(() => {
    const withAmount = offers.filter((o) => Number.isFinite(Number(o.amount_ttc ?? o.amount_ht)));
    if (withAmount.length === 0) return null;
    return withAmount
      .slice()
      .sort((a, b) => Number(a.amount_ttc ?? a.amount_ht ?? 0) - Number(b.amount_ttc ?? b.amount_ht ?? 0))[0];
  }, [offers]);

  const selectWinner = async (offerId: string) => {
    try {
      const res = await fetch("/api/consultations/select-offer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ offer_id: offerId }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Erreur");
      toast.success("Offre sélectionnée (lot, marge, planning mis à jour)");
      queryClient.invalidateQueries({ queryKey: ["subcontractor"] });
      queryClient.invalidateQueries({ queryKey: ["lots"] });
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    } catch (e: any) {
      toast.error(e?.message || "Erreur sélection");
    }
  };

  const saveSummary = async () => {
    if (!selectedOffer) return;
    setSaving(true);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("subcontractor_offers")
        .update({ ai_summary: summary })
        .eq("id", selectedOffer.id);
      if (error) throw error;
      toast.success("Synthèse enregistrée");
      queryClient.invalidateQueries({ queryKey: ["subcontractor"] });
    } catch (e: any) {
      toast.error(e?.message || "Erreur enregistrement");
    } finally {
      setSaving(false);
    }
  };

  const runAI = async () => {
    if (!selectedOffer) return;
    setRunningAI(true);
    try {
      const context = {
        module: "analyse_devis_sous_traitants",
        project: selectedProject ? { id: selectedProject.id, name: selectedProject.name } : null,
        lot: selectedLot
          ? { id: selectedLot.id, name: selectedLot.name, budget: selectedLot.budget || 0, spent: selectedLot.spent || 0, metre: (selectedLot as any).metre || null }
          : null,
        offer: {
          id: selectedOffer.id,
          supplier: selectedOffer.supplier?.name || null,
          amount_ht: selectedOffer.amount_ht ?? null,
          amount_ttc: selectedOffer.amount_ttc ?? null,
          notes: selectedOffer.notes ?? null,
        },
      };

      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "financial_analysis",
          message:
            "Analyse l'offre sous-traitant ci-dessous. Extrais: postes, exclusions, risques, délais, conditions, points à clarifier. Propose une synthèse en 10 lignes max + une liste 'Questions à poser'.\n\n" +
            JSON.stringify(context, null, 2),
          context,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Erreur IA");
      const text = String(json.content || "").trim();
      setSummary(text);
      toast.success("Synthèse IA générée");
    } catch (e: any) {
      toast.error(e?.message || "Erreur IA");
    } finally {
      setRunningAI(false);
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
              Cette page est connectée aux consultations sous-traitants: elle compare automatiquement les offres, calcule
              l&apos;impact budget/marge et permet de sélectionner un gagnant (mise à jour lot + planning).
            </p>
          </div>
        </div>
      </div>

      <div className="glass-card p-6">
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 items-end">
          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-slate-400 mb-1.5">Chantier</label>
            {loadingProjects ? (
              <div className="h-10 rounded-xl bg-dashboard-card border border-dashboard-border animate-pulse" />
            ) : (
              <select
                value={projectId}
                onChange={(e) => {
                  setProjectId(e.target.value);
                  setLotId("");
                  setConsultationId("");
                  setSelectedOfferId("");
                  setSummary("");
                }}
                className="input-field w-full"
              >
                <option value="">Sélectionner...</option>
                {projects.map((p: any) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            )}
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">Lot</label>
            {loadingLots ? (
              <div className="h-10 rounded-xl bg-dashboard-card border border-dashboard-border animate-pulse" />
            ) : (
              <select
                value={lotId}
                onChange={(e) => {
                  setLotId(e.target.value);
                  setConsultationId("");
                  setSelectedOfferId("");
                  setSummary("");
                }}
                className="input-field w-full"
                disabled={!projectId}
              >
                <option value="">{projectId ? "Sélectionner..." : "Choisissez un chantier"}</option>
                {(lots as any[]).map((l: any) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>
            )}
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">Consultation</label>
            {loadingConsultations ? (
              <div className="h-10 rounded-xl bg-dashboard-card border border-dashboard-border animate-pulse" />
            ) : (
              <select
                value={consultationId}
                onChange={(e) => {
                  setConsultationId(e.target.value);
                  setSelectedOfferId("");
                  setSummary("");
                }}
                className="input-field w-full"
                disabled={!projectId || !lotId}
              >
                <option value="">{projectId && lotId ? "Sélectionner..." : "Choisissez chantier + lot"}</option>
                {consultations.map((c: any) => (
                  <option key={c.id} value={c.id}>
                    {c.title} ({c.status})
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {consultationId && (
          <div className="mt-4 flex items-center justify-between text-xs text-slate-500">
            <span>
              Offres: <span className="text-slate-300 font-semibold">{offers.length}</span>
              {cheapestOffer ? (
                <>
                  {" "}• Meilleur prix:{" "}
                  <span className="text-green-300 font-semibold">
                    {cheapestOffer.supplier?.name || "Sous-traitant"} ({formatCurrency(Number(cheapestOffer.amount_ttc ?? cheapestOffer.amount_ht ?? 0))})
                  </span>
                </>
              ) : null}
            </span>
            <span>
              Lot budget: <span className="text-slate-300 font-semibold">{formatCurrency(Number((selectedLot as any)?.budget || 0))}</span>
            </span>
          </div>
        )}
      </div>

      {consultationId && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          <div className="xl:col-span-2 glass-card overflow-hidden">
            <div className="flex items-center justify-between p-6 border-b border-dashboard-border">
              <h3 className="text-sm font-semibold text-white">Comparatif des offres</h3>
              {loadingConsultation && <Loader2 className="w-4 h-4 animate-spin text-slate-500" />}
            </div>

            {loadingConsultation ? (
              <div className="p-10 text-center text-slate-500">
                <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2" />
                <p className="text-sm">Chargement...</p>
              </div>
            ) : offers.length === 0 ? (
              <div className="p-10 text-center text-slate-500">
                <p className="text-sm">Aucune offre reçue</p>
                <p className="text-xs mt-1">Les sous-traitants déposeront leurs PDF via le portail.</p>
              </div>
            ) : (
              <table className="w-full">
                <thead>
                  <tr className="border-b border-dashboard-border">
                    <th className="text-left px-6 py-4 text-xs font-semibold text-slate-500 uppercase">Entreprise</th>
                    <th className="text-left px-6 py-4 text-xs font-semibold text-slate-500 uppercase">Montant</th>
                    <th className="text-left px-6 py-4 text-xs font-semibold text-slate-500 uppercase">Statut</th>
                    <th className="px-6 py-4"></th>
                  </tr>
                </thead>
                <tbody>
                  {offers.map((o: any) => {
                    const amount = Number(o.amount_ttc ?? o.amount_ht ?? 0);
                    const isCheapest = cheapestOffer?.id === o.id;
                    const isSelected = o.status === "selected";
                    const badge =
                      o.status === "selected"
                        ? { label: "Sélectionné", className: "badge-green" }
                        : o.status === "rejected"
                        ? { label: "Rejeté", className: "badge-red" }
                        : { label: "Reçu", className: "badge-blue" };
                    const delta = Number((selectedLot as any)?.budget || 0) - amount;

                    return (
                      <tr
                        key={o.id}
                        className={clsx("table-row cursor-pointer", selectedOfferId === o.id ? "bg-dashboard-card/60" : "")}
                        onClick={() => {
                          setSelectedOfferId(o.id);
                          setSummary(o.ai_summary || "");
                        }}
                      >
                        <td className="px-6 py-4">
                          <p className="text-sm font-semibold text-white">
                            {o.supplier?.name || "Sous-traitant"}
                            {isCheapest && <span className="ml-2 badge-green">Meilleur prix</span>}
                          </p>
                          <p className="text-xs text-slate-600 mt-0.5 truncate max-w-[420px]">{o.notes || ""}</p>
                        </td>
                        <td className="px-6 py-4">
                          <p className="text-sm font-semibold text-slate-200">{formatCurrency(amount)}</p>
                          {Number((selectedLot as any)?.budget || 0) > 0 && (
                            <p className="text-[11px] text-slate-600 mt-0.5">
                              Impact budget:{" "}
                              <span className={clsx("font-semibold", delta >= 0 ? "text-green-300" : "text-orange-300")}>
                                {delta >= 0 ? "+" : "-"}
                                {formatCurrency(Math.abs(delta))}
                              </span>
                            </p>
                          )}
                        </td>
                        <td className="px-6 py-4">
                          <span className={badge.className}>{badge.label}</span>
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex items-center justify-end gap-1">
                            {o.document?.file_url && (
                              <a
                                className="p-1.5 rounded-lg hover:bg-dashboard-card text-slate-400 hover:text-white"
                                href={o.document.file_url}
                                target="_blank"
                                rel="noreferrer"
                                title="Ouvrir PDF"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <ExternalLink className="w-4 h-4" />
                              </a>
                            )}
                            {!isSelected && (
                              <button
                                className="p-1.5 rounded-lg hover:bg-dashboard-card text-slate-400 hover:text-green-400"
                                title="Sélectionner"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void selectWinner(o.id);
                                }}
                              >
                                <CheckCircle2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          <div className="glass-card p-6">
            <h3 className="text-sm font-semibold text-white">Synthèse</h3>
            {!selectedOffer ? (
              <div className="py-10 text-center text-slate-500">
                <AlertTriangle className="w-6 h-6 mx-auto mb-2 opacity-50" />
                <p className="text-sm">Sélectionnez une offre</p>
                <p className="text-xs mt-1">Vous pourrez générer une synthèse IA et la sauvegarder.</p>
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                <div className="p-4 rounded-xl bg-dashboard-card border border-dashboard-border">
                  <p className="text-sm font-semibold text-white">{selectedOffer.supplier?.name || "Sous-traitant"}</p>
                  <p className="text-xs text-slate-500 mt-1">
                    {formatCurrency(Number(selectedOffer.amount_ttc ?? selectedOffer.amount_ht ?? 0))}
                  </p>
                  {selectedOffer.document?.file_url && (
                    <a className="btn-secondary text-xs mt-3 w-fit" href={selectedOffer.document.file_url} target="_blank" rel="noreferrer">
                      Ouvrir PDF <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1.5">Synthèse (editable)</label>
                  <textarea
                    className="input-field w-full resize-none"
                    rows={12}
                    value={summary}
                    onChange={(e) => setSummary(e.target.value)}
                    placeholder="Synthèse de l'offre: risques, exclusions, délais, points à clarifier..."
                    disabled={saving}
                  />
                </div>

                <div className="flex items-center justify-between gap-3">
                  <button className="btn-secondary text-xs" onClick={() => void runAI()} disabled={runningAI}>
                    {runningAI ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                    Générer IA
                  </button>
                  <button className="btn-primary text-xs" onClick={() => void saveSummary()} disabled={saving}>
                    {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                    Sauver
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
