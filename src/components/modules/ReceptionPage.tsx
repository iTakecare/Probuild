"use client";

import React, { useMemo, useState } from "react";
import { ClipboardCheck, Plus, Loader2, FileText, Trash2, ExternalLink } from "lucide-react";
import toast from "react-hot-toast";
import { useProjects } from "@/lib/hooks/useChantiers";
import { useReports, useCreateReport } from "@/lib/hooks/useReports";
import { useAuth } from "@/lib/hooks/useAuth";
import { formatDate } from "@/lib/utils/format";
import LoadingSkeleton from "@/components/ui/LoadingSkeleton";
import SignaturePad from "@/components/ui/SignaturePad";

type Reserve = {
  description: string;
  severity: "mineure" | "majeure";
  due_date?: string;
};

export default function ReceptionPage() {
  const { companyId } = useAuth();
  const { data: projectsData, isLoading: loadingProjects } = useProjects({ limit: 200 });

  const [projectId, setProjectId] = useState("");
  const { data: reports = [], isLoading: loadingReports } = useReports({
    type: "chantier",
    project_id: projectId || undefined,
  });
  const createReport = useCreateReport();

  const projects = projectsData?.data || [];
  const selectedProject = useMemo(
    () => projects.find((p: any) => p.id === projectId) || null,
    [projects, projectId]
  );

  const receptionReports = useMemo(() => {
    return (reports as any[]).filter((r: any) => r?.content?.module === "reception");
  }, [reports]);

  const [pvDate, setPvDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [signedBy, setSignedBy] = useState("");
  const [reserves, setReserves] = useState<Reserve[]>([]);
  const [signature, setSignature] = useState<string | null>(null);

  const addReserve = () => setReserves((prev) => [...prev, { description: "", severity: "mineure" }]);
  const removeReserve = (idx: number) => setReserves((prev) => prev.filter((_, i) => i !== idx));
  const updateReserve = (idx: number, patch: Partial<Reserve>) =>
    setReserves((prev) => prev.map((r, i) => (i === idx ? { ...r, ...patch } : r)));

  const savePV = async () => {
    if (!companyId) return;
    if (!projectId) {
      toast.error("Sélectionnez un chantier");
      return;
    }

    const cleaned = reserves
      .map((r) => ({
        description: r.description.trim(),
        severity: r.severity,
        due_date: r.due_date || undefined,
      }))
      .filter((r) => r.description.length > 0);

    const content = {
      module: "reception",
      pv_date: pvDate,
      signed_by: signedBy || null,
      signature_data_url: signature || null,
      signed_at: signature ? new Date().toISOString() : null,
      reserves: cleaned,
      generated_at: new Date().toISOString(),
    };

    try {
      await createReport.mutateAsync({
        company_id: companyId,
        project_id: projectId,
        title: `PV Reception - ${selectedProject?.name || "Chantier"}`,
        type: "chantier",
        content,
      });
      toast.success("PV enregistre");
      setSignedBy("");
      setReserves([]);
      setSignature(null);
    } catch (e: any) {
      toast.error(e?.message || "Erreur lors de l'enregistrement");
    }
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      <div className="glass-card p-6">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-xl bg-accent-blue/10 flex items-center justify-center">
            <ClipboardCheck className="w-5 h-5 text-accent-blue" />
          </div>
          <div className="flex-1">
            <h2 className="text-sm font-semibold text-white">Cloturer proprement</h2>
            <p className="text-xs text-slate-400 mt-1 max-w-3xl">
              Generation du PV, gestion des reserves et preparation DIU. La signature electronique peut etre ajoutee
              via une signature simple in-app (ou workflow portail client/architecte).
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
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">Date PV</label>
            <input type="date" value={pvDate} onChange={(e) => setPvDate(e.target.value)} className="input-field w-full" />
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mt-4">
          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-slate-400 mb-1.5">Signe par (nom)</label>
            <input value={signedBy} onChange={(e) => setSignedBy(e.target.value)} className="input-field w-full" placeholder="Nom du signataire" />
          </div>
          <div className="flex items-end justify-end gap-3">
            <button className="btn-secondary text-sm" onClick={addReserve}>
              <Plus className="w-4 h-4" />
              Ajouter reserve
            </button>
            <button className="btn-primary text-sm" onClick={() => void savePV()} disabled={createReport.isPending}>
              {createReport.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              Enregistrer
            </button>
          </div>
        </div>

        <div className="mt-4">
          <label className="block text-xs font-medium text-slate-400 mb-1.5">Signature</label>
          <SignaturePad value={signature} onChange={setSignature} disabled={!projectId || createReport.isPending} />
          {!projectId ? (
            <p className="text-[11px] text-slate-600 mt-2">Sélectionnez un chantier pour activer la signature.</p>
          ) : null}
        </div>

        {reserves.length > 0 && (
          <div className="mt-4 space-y-2">
            {reserves.map((r, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-center p-3 rounded-xl bg-dashboard-card border border-dashboard-border">
                <div className="col-span-7">
                  <input
                    value={r.description}
                    onChange={(e) => updateReserve(idx, { description: e.target.value })}
                    className="input-field w-full text-xs"
                    placeholder="Description de la reserve"
                  />
                </div>
                <div className="col-span-2">
                  <select
                    value={r.severity}
                    onChange={(e) => updateReserve(idx, { severity: e.target.value as any })}
                    className="input-field w-full text-xs"
                  >
                    <option value="mineure">Mineure</option>
                    <option value="majeure">Majeure</option>
                  </select>
                </div>
                <div className="col-span-2">
                  <input
                    type="date"
                    value={r.due_date || ""}
                    onChange={(e) => updateReserve(idx, { due_date: e.target.value || undefined })}
                    className="input-field w-full text-xs"
                  />
                </div>
                <div className="col-span-1 text-right">
                  <button className="p-1.5 rounded-lg hover:bg-dashboard-card text-slate-400 hover:text-red-400" onClick={() => removeReserve(idx)} title="Supprimer">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="glass-card p-6">
        <h3 className="text-sm font-semibold text-white">PV precedents</h3>
        {!projectId ? (
          <p className="text-xs text-slate-500 mt-2">Selectionnez un chantier pour afficher les PV.</p>
        ) : loadingReports ? (
          <LoadingSkeleton variant="table" count={4} />
        ) : receptionReports.length === 0 ? (
          <div className="text-center py-10 text-slate-500">
            <FileText className="w-8 h-8 mx-auto mb-2 opacity-30" />
            <p className="text-sm">Aucun PV reception enregistre</p>
          </div>
        ) : (
          <div className="mt-3 space-y-2">
            {receptionReports.map((r: any) => (
              <div key={r.id} className="p-4 rounded-xl bg-dashboard-card border border-dashboard-border">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white truncate">{r.title}</p>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {r.created_at ? `Cree le ${formatDate(r.created_at)}` : ""}{" "}
                      {r.content?.pv_date ? `• PV: ${formatDate(r.content.pv_date)}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-400">
                      {Array.isArray(r.content?.reserves) ? `${r.content.reserves.length} reserve(s)` : "0 reserve"}
                    </span>
                    <button
                      className="btn-secondary text-xs"
                      onClick={() => window.open(`/api/pdf/report/${r.id}`, "_blank")}
                      title="Ouvrir PDF"
                    >
                      PDF <ExternalLink className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
