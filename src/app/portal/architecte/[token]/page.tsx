"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  Workflow,
  Loader2,
  FileText,
  ArrowUpRight,
  CheckCircle2,
  XCircle,
  Calendar,
  ShieldCheck,
  Euro,
  Clock,
  Building2,
} from "lucide-react";
import toast from "react-hot-toast";
import Modal from "@/components/ui/Modal";
import { formatCurrency, formatDate } from "@/lib/utils/format";

export default function ArchitectPortalTokenPage() {
  const params = useParams();
  const router = useRouter();
  const token = params.token as string;

  const handleLogout = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
  };

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<any>(null);

  const [decision, setDecision] = useState<{ facture: any; status: "approved" | "rejected" } | null>(null);
  const [validatedBy, setValidatedBy] = useState("");
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const portalName = useMemo(() => data?.portal?.architect_name || "Architecte", [data?.portal?.architect_name]);
  const initials = useMemo(() => {
    const name = data?.portal?.architect_name || "AR";
    const parts = name.split(" ");
    return parts.length >= 2 ? (parts[0][0] + parts[parts.length - 1][0]).toUpperCase() : name.slice(0, 2).toUpperCase();
  }, [data?.portal?.architect_name]);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/portal/architecte/${token}`, { method: "GET" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Erreur");
      setData(json);
    } catch (e: any) {
      setError(e?.message || "Erreur");
      setData(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void load(); }, [token]);

  const openDecision = (facture: any, status: "approved" | "rejected") => {
    setValidatedBy(portalName);
    setComment("");
    setDecision({ facture, status });
  };

  const submitDecision = async () => {
    if (!decision) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`/api/portal/architecte/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          facture_id: decision.facture.id,
          status: decision.status,
          comment: comment.trim() || null,
          validated_by: validatedBy.trim() || portalName,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Erreur");
      toast.success(decision.status === "approved" ? "Facture approuvée" : "Facture rejetée");
      setDecision(null);
      await load();
    } catch (e: any) {
      const msg = e?.message || "Erreur";
      setError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-violet-50/20 to-blue-50/10">
      {/* Header */}
      <header className="bg-white/80 backdrop-blur-xl border-b border-slate-200/60 sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-violet-600 to-violet-700 flex items-center justify-center shadow-lg shadow-violet-500/20">
              <Workflow className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-sm font-bold text-slate-900 tracking-tight">BuildFlow</h1>
              <p className="text-[11px] text-slate-500">Portail Architecte</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="text-right hidden sm:block">
              <p className="text-sm font-semibold text-slate-900">{portalName}</p>
              <p className="text-[11px] text-slate-500">Validation indépendante</p>
            </div>
            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-violet-500 to-violet-600 flex items-center justify-center text-white text-sm font-bold shadow-md">
              {initials}
            </div>
            <button
              onClick={handleLogout}
              className="ml-2 px-3 py-1.5 text-xs font-medium text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
              title="Se déconnecter"
            >
              Déconnexion
            </button>
          </div>
        </div>
      </header>

      {loading ? (
        <div className="flex items-center justify-center min-h-[60vh]">
          <div className="text-center">
            <div className="w-12 h-12 rounded-2xl bg-violet-100 flex items-center justify-center mx-auto mb-4">
              <Loader2 className="w-6 h-6 animate-spin text-violet-600" />
            </div>
            <p className="text-sm text-slate-500">Chargement...</p>
          </div>
        </div>
      ) : error && !data ? (
        <div className="flex items-center justify-center min-h-[60vh]">
          <div className="text-center max-w-md mx-auto px-4">
            <div className="w-12 h-12 rounded-2xl bg-red-100 flex items-center justify-center mx-auto mb-4">
              <Building2 className="w-6 h-6 text-red-500" />
            </div>
            <h2 className="text-lg font-bold text-slate-900">Accès impossible</h2>
            <p className="text-sm text-slate-500 mt-2">{error}</p>
            <button onClick={() => void load()} className="mt-4 px-4 py-2 rounded-xl text-sm font-medium text-violet-600 bg-violet-50 hover:bg-violet-100 transition-colors">
              Réessayer
            </button>
          </div>
        </div>
      ) : (
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-6">
          {/* Project info */}
          {data?.portal?.project?.name && (
            <div className="bg-white/80 backdrop-blur-xl rounded-2xl border border-slate-200/60 shadow-sm p-6">
              <div className="flex items-center gap-3">
                <ShieldCheck className="w-5 h-5 text-violet-600" />
                <div>
                  <h2 className="text-lg font-bold text-slate-900">{data.portal.project.name}</h2>
                  <p className="text-sm text-slate-500">Validation indépendante des factures, états et avenants</p>
                </div>
              </div>
            </div>
          )}

          {/* Pending invoices */}
          <div className="bg-white/80 backdrop-blur-xl rounded-2xl border border-slate-200/60 shadow-sm">
            <div className="p-6 border-b border-slate-100">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-slate-900">Factures en attente de validation</h3>
                  <p className="text-sm text-slate-500 mt-1">Approuvez ou rejetez pour débloquer l&apos;envoi</p>
                </div>
                {Array.isArray(data?.factures_pending) && data.factures_pending.length > 0 && (
                  <span className="px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-700">
                    {data.factures_pending.length} en attente
                  </span>
                )}
              </div>
            </div>

            {(data?.factures_pending || []).length === 0 ? (
              <div className="py-12 text-center">
                <CheckCircle2 className="w-10 h-10 text-emerald-400 mx-auto mb-3" />
                <p className="text-base font-semibold text-slate-700">Tout est validé !</p>
                <p className="text-sm text-slate-400 mt-1">Les nouvelles factures apparaîtront ici automatiquement.</p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {(data.factures_pending || []).map((f: any) => {
                  const clientName = f.client ? `${f.client.first_name} ${f.client.last_name}` : "—";
                  return (
                    <div key={f.id} className="p-5 hover:bg-slate-50/50 transition-colors">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="flex items-center gap-4 min-w-0">
                          <div className="w-10 h-10 rounded-xl bg-violet-100 flex items-center justify-center flex-shrink-0">
                            <FileText className="w-5 h-5 text-violet-600" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-violet-700 font-mono">{f.reference || "—"}</p>
                            <p className="text-sm text-slate-700">{clientName} • {f.client?.company_name || "Particulier"}</p>
                            <p className="text-xs text-slate-500 truncate">{f.subject || "—"}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-3 flex-shrink-0">
                          <div className="text-right">
                            <p className="text-base font-bold text-slate-900">{formatCurrency(Number(f.total_ttc || 0))}</p>
                            <p className="text-xs text-slate-400 flex items-center gap-1 justify-end">
                              <Calendar className="w-3 h-3" />
                              {f.due_date ? formatDate(f.due_date) : "—"}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => window.open(`/api/portal/architecte/${token}/facture/${f.id}/pdf`, "_blank")}
                              className="px-3 py-2 rounded-lg text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors"
                            >
                              PDF <ArrowUpRight className="w-3 h-3 inline ml-1" />
                            </button>
                            <button
                              onClick={() => openDecision(f, "approved")}
                              className="px-3 py-2 rounded-lg text-xs font-semibold text-white bg-emerald-500 hover:bg-emerald-600 shadow-sm transition-colors"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5 inline mr-1" />
                              Approuver
                            </button>
                            <button
                              onClick={() => openDecision(f, "rejected")}
                              className="px-3 py-2 rounded-lg text-xs font-semibold text-red-600 bg-red-50 hover:bg-red-100 transition-colors"
                            >
                              <XCircle className="w-3.5 h-3.5 inline mr-1" />
                              Rejeter
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* History */}
          {data?.portal?.settings?.showHistory && (
            <div className="bg-white/80 backdrop-blur-xl rounded-2xl border border-slate-200/60 shadow-sm p-6">
              <h3 className="text-base font-bold text-slate-900 mb-1">Historique</h3>
              <p className="text-sm text-slate-500 mb-4">Factures déjà validées</p>

              {(data?.factures_history || []).length === 0 ? (
                <div className="py-8 text-center">
                  <Clock className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                  <p className="text-sm text-slate-400">Aucun historique</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  {(data.factures_history || []).map((f: any) => (
                    <div key={f.id} className="p-4 rounded-xl border border-slate-100 hover:border-slate-200 transition-colors">
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900">{f.reference}</p>
                          <p className="text-xs text-slate-500 truncate">{f.subject}</p>
                        </div>
                        <span className="text-sm font-bold text-slate-700">{formatCurrency(Number(f.total_ttc || 0))}</span>
                      </div>
                      <div className="mt-3 flex items-center justify-between">
                        <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          f.architect_status === "approved"
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-red-50 text-red-700"
                        }`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${f.architect_status === "approved" ? "bg-emerald-500" : "bg-red-500"}`} />
                          {f.architect_status === "approved" ? "Approuvée" : "Rejetée"}
                        </span>
                        <button
                          onClick={() => window.open(`/api/portal/architecte/${token}/facture/${f.id}/pdf`, "_blank")}
                          className="text-xs text-violet-600 hover:text-violet-700 font-medium"
                        >
                          Voir PDF
                        </button>
                      </div>
                      {f.architect_comment && (
                        <p className="text-xs text-slate-500 mt-2 italic">« {f.architect_comment} »</p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Footer */}
      <footer className="mt-12 py-6 border-t border-slate-200/40">
        <p className="text-center text-xs text-slate-400">
          © {new Date().getFullYear()} BuildFlow by{" "}
          <a href="https://vibecodestudio.io" target="_blank" rel="noopener noreferrer" className="hover:text-slate-600 underline underline-offset-2">
            Vibecodestudio.io
          </a>{" "}
          ( made with ❤️ and ☕️ ). Tous droits réservés.
        </p>
      </footer>

      {/* Decision Modal */}
      <Modal
        isOpen={!!decision}
        onClose={() => (submitting ? null : setDecision(null))}
        title={decision?.status === "approved" ? "Approuver la facture" : "Rejeter la facture"}
        subtitle={decision?.facture?.reference ? `Facture ${decision.facture.reference}` : ""}
        size="md"
      >
        <div className="p-6 space-y-4">
          <div className="bg-slate-50 rounded-xl p-4 border border-slate-100">
            <p className="text-xs text-slate-500 flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5" />
              Consultez le PDF avant de valider
            </p>
            {decision?.facture?.id && (
              <button
                onClick={() => window.open(`/api/portal/architecte/${token}/facture/${decision.facture.id}/pdf`, "_blank")}
                className="mt-3 px-4 py-2 rounded-lg text-xs font-medium text-violet-600 bg-violet-50 hover:bg-violet-100 transition-colors"
              >
                Ouvrir PDF <ArrowUpRight className="w-3 h-3 inline ml-1" />
              </button>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Votre nom</label>
            <input
              className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-400 transition-all"
              value={validatedBy}
              onChange={(e) => setValidatedBy(e.target.value)}
              placeholder="Architecte"
              disabled={submitting}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Commentaire (optionnel)</label>
            <textarea
              className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 resize-none focus:outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-400 transition-all"
              rows={4}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Observations, réserves, remarques..."
              disabled={submitting}
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button
              onClick={() => setDecision(null)}
              disabled={submitting}
              className="px-4 py-2.5 rounded-xl text-sm font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors"
            >
              Annuler
            </button>
            <button
              onClick={() => void submitDecision()}
              disabled={submitting}
              className={`px-4 py-2.5 rounded-xl text-sm font-semibold text-white shadow-sm transition-colors ${
                decision?.status === "approved"
                  ? "bg-emerald-500 hover:bg-emerald-600"
                  : "bg-red-500 hover:bg-red-600"
              }`}
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin inline mr-1" /> : decision?.status === "approved" ? <CheckCircle2 className="w-4 h-4 inline mr-1" /> : <XCircle className="w-4 h-4 inline mr-1" />}
              Confirmer
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
