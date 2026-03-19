"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import {
  ShieldCheck,
  Info,
  Loader2,
  FileText,
  ArrowUpRight,
  CheckCircle2,
  XCircle,
  Calendar,
} from "lucide-react";
import toast from "react-hot-toast";
import Modal from "@/components/ui/Modal";
import { formatCurrency, formatDate } from "@/lib/utils/format";

export default function ArchitectPortalTokenPage() {
  const params = useParams();
  const token = params.token as string;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<any>(null);

  const [decision, setDecision] = useState<{
    facture: any;
    status: "approved" | "rejected";
  } | null>(null);
  const [validatedBy, setValidatedBy] = useState("");
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const portalName = useMemo(() => {
    return data?.portal?.architect_name || "Architecte";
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

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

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
    <div className="min-h-screen bg-dashboard-bg text-slate-200">
      <div className="max-w-5xl mx-auto px-4 py-10 space-y-6">
        <div className="glass-card p-6">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-accent-blue to-accent-purple flex items-center justify-center">
              <ShieldCheck className="w-5 h-5 text-white" />
            </div>
            <div className="flex-1">
              <h1 className="text-lg font-bold text-white">Portail Architecte</h1>
              <p className="text-xs text-slate-500 mt-1">
                Validation independante (factures / etats / avenants).
              </p>
              {data?.portal?.project?.name ? (
                <p className="text-xs text-slate-400 mt-1">
                  Projet: <span className="font-semibold text-white">{data.portal.project.name}</span>
                </p>
              ) : null}
            </div>
            <div className="text-right text-[10px] text-slate-600 font-mono">
              {token?.slice(0, 8)}...
            </div>
          </div>
        </div>

        {loading ? (
          <div className="glass-card p-10 text-center text-slate-500">
            <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2" />
            <p className="text-sm">Chargement...</p>
          </div>
        ) : error ? (
          <div className="glass-card p-10 text-center text-slate-500">
            <Info className="w-10 h-10 mx-auto mb-3 text-slate-600" />
            <p className="text-sm font-semibold text-slate-300">Erreur</p>
            <p className="text-xs mt-2 max-w-xl mx-auto">{error}</p>
            <button className="btn-secondary text-xs mt-4" onClick={() => void load()}>
              Reessayer
            </button>
          </div>
        ) : (
          <>
            <div className="glass-card p-6">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h2 className="text-sm font-semibold text-white">Factures en attente</h2>
                  <p className="text-xs text-slate-500 mt-1">
                    Approuvez ou rejetez les factures pour debloquer l&apos;envoi email et Peppol.
                  </p>
                </div>
                <div className="text-xs text-slate-500">
                  {Array.isArray(data?.factures_pending) ? `${data.factures_pending.length} en attente` : "—"}
                </div>
              </div>

              {(data?.factures_pending || []).length === 0 ? (
                <div className="py-10 text-center text-slate-500">
                  <CheckCircle2 className="w-9 h-9 mx-auto mb-2 text-green-500/50" />
                  <p className="text-sm text-slate-300 font-semibold">Aucune facture a valider</p>
                  <p className="text-xs text-slate-500 mt-1">Les nouvelles factures apparaitront ici automatiquement.</p>
                </div>
              ) : (
                <div className="mt-4 overflow-hidden rounded-xl border border-dashboard-border">
                  <table className="w-full">
                    <thead>
                      <tr className="border-b border-dashboard-border bg-dashboard-card">
                        <th className="text-left px-5 py-3 text-xs font-semibold text-slate-500 uppercase">Reference</th>
                        <th className="text-left px-5 py-3 text-xs font-semibold text-slate-500 uppercase">Client</th>
                        <th className="text-left px-5 py-3 text-xs font-semibold text-slate-500 uppercase">Objet</th>
                        <th className="text-left px-5 py-3 text-xs font-semibold text-slate-500 uppercase">Montant</th>
                        <th className="text-left px-5 py-3 text-xs font-semibold text-slate-500 uppercase">Echeance</th>
                        <th className="px-5 py-3"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {(data.factures_pending || []).map((f: any) => {
                        const clientName = f.client
                          ? `${f.client.first_name} ${f.client.last_name}`
                          : "—";
                        return (
                          <tr key={f.id} className="border-b border-dashboard-border last:border-b-0">
                            <td className="px-5 py-4">
                              <span className="text-sm font-mono font-semibold text-accent-blue">{f.reference || "—"}</span>
                            </td>
                            <td className="px-5 py-4">
                              <p className="text-sm text-white font-medium">{clientName}</p>
                              <p className="text-xs text-slate-600">{f.client?.company_name || "Particulier"}</p>
                            </td>
                            <td className="px-5 py-4">
                              <p className="text-sm text-slate-200">{f.subject || "—"}</p>
                            </td>
                            <td className="px-5 py-4">
                              <p className="text-sm font-semibold text-white">{formatCurrency(Number(f.total_ttc || 0))}</p>
                            </td>
                            <td className="px-5 py-4">
                              <p className="text-xs text-slate-500 flex items-center gap-1">
                                <Calendar className="w-3.5 h-3.5 text-slate-600" />
                                {f.due_date ? formatDate(f.due_date) : "—"}
                              </p>
                            </td>
                            <td className="px-5 py-4">
                              <div className="flex items-center justify-end gap-2">
                                <button
                                  className="btn-secondary text-xs"
                                  onClick={() => window.open(`/api/portal/architecte/${token}/facture/${f.id}/pdf`, "_blank")}
                                >
                                  PDF <ArrowUpRight className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  className="btn-primary text-xs"
                                  onClick={() => openDecision(f, "approved")}
                                >
                                  <CheckCircle2 className="w-4 h-4" />
                                  Approuver
                                </button>
                                <button
                                  className="btn-secondary text-xs"
                                  onClick={() => openDecision(f, "rejected")}
                                >
                                  <XCircle className="w-4 h-4" />
                                  Rejeter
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
            </div>

            {data?.portal?.settings?.showHistory && (
              <div className="glass-card p-6">
                <h2 className="text-sm font-semibold text-white">Historique</h2>
                <p className="text-xs text-slate-500 mt-1">Factures deja validees (approuvees / rejetees).</p>

                {(data?.factures_history || []).length === 0 ? (
                  <p className="text-xs text-slate-600 mt-3">Aucun historique</p>
                ) : (
                  <div className="mt-4 grid grid-cols-1 lg:grid-cols-2 gap-2">
                    {(data.factures_history || []).map((f: any) => (
                      <div key={f.id} className="p-4 rounded-xl bg-dashboard-card border border-dashboard-border">
                        <div className="flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-white truncate">{f.reference}</p>
                            <p className="text-xs text-slate-600 truncate">{f.subject}</p>
                          </div>
                          <span className="text-xs text-slate-400 font-semibold">{formatCurrency(Number(f.total_ttc || 0))}</span>
                        </div>
                        <div className="mt-2 flex items-center justify-between">
                          <span className="text-[11px] text-slate-500">{f.architect_status}</span>
                          <button
                            className="text-xs text-accent-blue hover:text-blue-400 font-medium"
                            onClick={() => window.open(`/api/portal/architecte/${token}/facture/${f.id}/pdf`, "_blank")}
                          >
                            Voir PDF
                          </button>
                        </div>
                        {f.architect_comment ? (
                          <p className="text-[11px] text-slate-500 mt-2">
                            Commentaire: <span className="text-slate-300">{f.architect_comment}</span>
                          </p>
                        ) : null}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </>
        )}

        <Modal
          isOpen={!!decision}
          onClose={() => (submitting ? null : setDecision(null))}
          title={decision?.status === "approved" ? "Approuver la facture" : "Rejeter la facture"}
          subtitle={decision?.facture?.reference ? `Facture ${decision.facture.reference}` : ""}
          size="md"
        >
          <div className="p-6 space-y-4">
            <div className="bg-dashboard-card/50 rounded-lg p-3 border border-dashboard-border">
              <p className="text-[11px] text-slate-500 flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5" />
                Vous pouvez ouvrir le PDF avant validation.
              </p>
              {decision?.facture?.id ? (
                <button
                  className="btn-secondary text-xs mt-3"
                  onClick={() => window.open(`/api/portal/architecte/${token}/facture/${decision.facture.id}/pdf`, "_blank")}
                >
                  Ouvrir PDF <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              ) : null}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Votre nom</label>
              <input
                className="input-field w-full"
                value={validatedBy}
                onChange={(e) => setValidatedBy(e.target.value)}
                placeholder="Architecte"
                disabled={submitting}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Commentaire (optionnel)</label>
              <textarea
                className="input-field w-full resize-none"
                rows={4}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Observations, reserves, remarques..."
                disabled={submitting}
              />
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button className="btn-secondary" onClick={() => setDecision(null)} disabled={submitting}>
                Annuler
              </button>
              <button className="btn-primary" onClick={() => void submitDecision()} disabled={submitting}>
                {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : decision?.status === "approved" ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
                Confirmer
              </button>
            </div>
          </div>
        </Modal>
      </div>
    </div>
  );
}
