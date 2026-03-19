"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import {
  HardHat,
  Loader2,
  FileText,
  Download,
  Send,
  Upload,
  Calendar,
  BarChart3,
} from "lucide-react";
import { clsx } from "clsx";

export default function SubcontractorPortalTokenPage() {
  const params = useParams();
  const token = params.token as string;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<any>(null);

  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);

  const [offerFile, setOfferFile] = useState<File | null>(null);
  const [amountTtc, setAmountTtc] = useState<number>(0);
  const [notes, setNotes] = useState("");
  const [uploading, setUploading] = useState(false);

  const [lotProgress, setLotProgress] = useState<number>(0);
  const [progressNote, setProgressNote] = useState("");
  const [updatingProgress, setUpdatingProgress] = useState(false);

  const supplierName = useMemo(() => {
    if (!data?.supplier) return "Sous-traitant";
    return data.supplier.name || data.supplier.contact_name || "Sous-traitant";
  }, [data?.supplier]);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/portal/st/${token}`, { method: "GET" });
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

  useEffect(() => {
    const current = Number(data?.consultation?.lot?.progress ?? 0);
    if (Number.isFinite(current)) setLotProgress(current);
  }, [data?.consultation?.lot?.progress]);

  const sendMessage = async () => {
    if (!message.trim()) return;
    setSending(true);
    setError(null);
    try {
      const res = await fetch(`/api/portal/st/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sender_name: supplierName, content: message.trim() }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Erreur");
      setMessage("");
      await load();
    } catch (e: any) {
      setError(e?.message || "Erreur");
    } finally {
      setSending(false);
    }
  };

  const uploadOffer = async () => {
    if (!offerFile) return;
    setUploading(true);
    setError(null);
    try {
      const form = new FormData();
      form.set("file", offerFile);
      if (amountTtc > 0) form.set("amount_ttc", String(amountTtc));
      if (notes.trim()) form.set("notes", notes.trim());

      const res = await fetch(`/api/portal/st/${token}/offer`, { method: "POST", body: form });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Erreur");

      setOfferFile(null);
      setAmountTtc(0);
      setNotes("");
      await load();
    } catch (e: any) {
      setError(e?.message || "Erreur");
    } finally {
      setUploading(false);
    }
  };

  const saveProgress = async (nextProgress: number) => {
    const p = Math.max(0, Math.min(100, Math.round(Number(nextProgress) || 0)));
    setUpdatingProgress(true);
    setError(null);
    try {
      const res = await fetch(`/api/portal/st/${token}/progress`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ progress: p, note: progressNote.trim() || null }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Erreur");
      setProgressNote("");
      await load();
    } catch (e: any) {
      setError(e?.message || "Erreur");
    } finally {
      setUpdatingProgress(false);
    }
  };

  return (
    <div className="min-h-screen bg-dashboard-bg text-slate-200">
      <div className="max-w-5xl mx-auto px-4 py-10 space-y-6">
        <div className="glass-card p-6">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-accent-blue to-accent-purple flex items-center justify-center">
              <HardHat className="w-5 h-5 text-white" />
            </div>
            <div className="flex-1">
              <h1 className="text-lg font-bold text-white">Portail Sous-traitant</h1>
              <p className="text-xs text-slate-500 mt-1">
                Acces securise par token.
              </p>
            </div>
            <div className="text-right">
              <p className="text-[10px] text-slate-600 font-mono">{token?.slice(0, 8)}...</p>
              <p className="text-xs text-slate-400 font-semibold">{supplierName}</p>
            </div>
          </div>
        </div>

        {loading ? (
          <div className="glass-card p-10 text-center text-slate-500">
            <Loader2 className="w-6 h-6 animate-spin mx-auto mb-3 text-accent-blue" />
            <p className="text-sm">Chargement...</p>
          </div>
        ) : error ? (
          <div className="glass-card p-10 text-center">
            <p className="text-sm text-red-400">{error}</p>
            <p className="text-xs text-slate-600 mt-2">
              Verifiez que le lien est correct ou contactez l&apos;entreprise.
            </p>
          </div>
        ) : !data ? (
          <div className="glass-card p-10 text-center text-slate-500">
            <p className="text-sm">Portail indisponible</p>
          </div>
        ) : (
          <>
            <div className="glass-card p-6">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <h2 className="text-lg font-semibold text-white truncate">
                    {data.consultation?.title || "Consultation"}
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">
                    Chantier: <span className="text-slate-300 font-medium">{data.consultation?.project?.name || "—"}</span>
                    {" "}• Lot: <span className="text-slate-300 font-medium">{data.consultation?.lot?.name || "—"}</span>
                  </p>
                  {data.consultation?.message && (
                    <p className="text-sm text-slate-200 mt-3 whitespace-pre-wrap leading-relaxed">
                      {data.consultation.message}
                    </p>
                  )}
                </div>
                <div className="flex-shrink-0 text-right">
                  <p className="text-[10px] text-slate-600 uppercase tracking-wider">Echeance</p>
                  <p className="text-sm text-white font-semibold flex items-center gap-1.5 justify-end">
                    <Calendar className="w-4 h-4 text-slate-600" />
                    {data.consultation?.due_date ? new Date(data.consultation.due_date).toLocaleDateString("fr-BE") : "—"}
                  </p>
                  <span
                    className={clsx(
                      "inline-flex mt-2 text-[10px] font-bold px-2 py-0.5 rounded-full",
                      data.invitation?.status === "responded"
                        ? "bg-green-500/10 text-green-400"
                        : data.invitation?.status === "viewed"
                        ? "bg-blue-500/10 text-blue-400"
                        : "bg-orange-500/10 text-orange-400"
                    )}
                  >
                    {String(data.invitation?.status || "—").toUpperCase()}
                  </span>
                </div>
              </div>
            </div>

            <div className="glass-card p-6">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-sm font-semibold text-white">Avancement du lot</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Mise à jour de la progression (alimente le chantier et le dashboard).
                  </p>
                </div>
                <BarChart3 className="w-4 h-4 text-slate-600" />
              </div>

              <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
                <span>Progression</span>
                <span className="text-slate-300 font-semibold">{lotProgress}%</span>
              </div>
              <div className="w-full h-2 bg-dashboard-bg rounded-full overflow-hidden">
                <div className="h-full bg-accent-blue" style={{ width: `${lotProgress}%` }} />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 items-end mt-4">
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1.5">Progression (%)</label>
                  <input
                    type="number"
                    className="input-field w-full"
                    value={Number.isFinite(lotProgress) ? lotProgress : 0}
                    onChange={(e) => setLotProgress(Number(e.target.value) || 0)}
                    min={0}
                    max={100}
                    step={1}
                    disabled={updatingProgress}
                  />
                </div>
                <div className="lg:col-span-2">
                  <label className="block text-xs font-medium text-slate-400 mb-1.5">Note (optionnel)</label>
                  <input
                    className="input-field w-full"
                    value={progressNote}
                    onChange={(e) => setProgressNote(e.target.value)}
                    placeholder="Ex: tranchée terminée, attente contrôle..."
                    disabled={updatingProgress}
                  />
                </div>
              </div>

              <div className="mt-3 flex flex-wrap justify-end gap-2">
                <button
                  className="btn-secondary text-sm"
                  onClick={() => void saveProgress(100)}
                  disabled={updatingProgress}
                >
                  Marquer terminé
                </button>
                <button
                  className="btn-primary text-sm"
                  onClick={() => void saveProgress(lotProgress)}
                  disabled={updatingProgress}
                >
                  {updatingProgress ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                  Enregistrer
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="glass-card p-6">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-sm font-semibold text-white">Documents</h3>
                    <p className="text-xs text-slate-500 mt-0.5">Plans, CCT, fiches techniques...</p>
                  </div>
                </div>

                {(data.documents || []).length === 0 ? (
                  <p className="text-xs text-slate-500">Aucun document.</p>
                ) : (
                  <div className="space-y-2">
                    {(data.documents || []).map((d: any) => (
                      <a
                        key={d.id}
                        href={d.file_url || "#"}
                        target="_blank"
                        rel="noreferrer"
                        className={clsx(
                          "flex items-center justify-between gap-3 p-3 rounded-xl border transition-colors",
                          "bg-dashboard-card border-dashboard-border hover:bg-dashboard-cardHover",
                          !d.file_url && "opacity-60 pointer-events-none"
                        )}
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-white truncate">{d.name}</p>
                          <p className="text-[11px] text-slate-600 mt-0.5">
                            {(d.category || "autre").toUpperCase()}
                          </p>
                        </div>
                        <Download className="w-4 h-4 text-slate-500" />
                      </a>
                    ))}
                  </div>
                )}
              </div>

              <div className="glass-card p-6">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-sm font-semibold text-white">Deposer votre offre</h3>
                    <p className="text-xs text-slate-500 mt-0.5">PDF + montant TTC (optionnel)</p>
                  </div>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1.5">Fichier (PDF)</label>
                    <input
                      type="file"
                      accept="application/pdf"
                      className="input-field w-full"
                      onChange={(e) => setOfferFile(e.target.files?.[0] || null)}
                      disabled={uploading}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1.5">Montant TTC (EUR)</label>
                    <input
                      type="number"
                      className="input-field w-full"
                      value={amountTtc || ""}
                      onChange={(e) => setAmountTtc(Number(e.target.value) || 0)}
                      min={0}
                      step={0.01}
                      disabled={uploading}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1.5">Commentaire (optionnel)</label>
                    <textarea
                      className="input-field w-full resize-none"
                      rows={3}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      disabled={uploading}
                    />
                  </div>
                  <button className="btn-primary w-full" onClick={() => void uploadOffer()} disabled={!offerFile || uploading}>
                    {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                    Envoyer l&apos;offre
                  </button>
                </div>

                <div className="mt-4">
                  <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Offres</h4>
                  {(data.offers || []).length === 0 ? (
                    <p className="text-xs text-slate-500 mt-2">Aucune offre transmise.</p>
                  ) : (
                    <div className="mt-2 space-y-2">
                      {(data.offers || []).map((o: any) => (
                        <div key={o.id} className="p-3 rounded-xl bg-dashboard-card border border-dashboard-border">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-white truncate">
                                {o.document?.name || "Offre"}
                              </p>
                              <p className="text-[11px] text-slate-600 mt-0.5">
                                {o.created_at ? new Date(o.created_at).toLocaleDateString("fr-BE") : ""}
                              </p>
                            </div>
                            <span className={clsx(
                              "text-[10px] font-bold px-2 py-0.5 rounded-full",
                              o.status === "selected"
                                ? "bg-green-500/10 text-green-400"
                                : o.status === "rejected"
                                ? "bg-red-500/10 text-red-400"
                                : "bg-blue-500/10 text-blue-400"
                            )}>
                              {String(o.status || "received").toUpperCase()}
                            </span>
                          </div>
                          {(o.amount_ttc || 0) > 0 && (
                            <p className="text-xs text-slate-400 mt-2">
                              Montant TTC:{" "}
                              <span className="text-slate-200 font-semibold">
                                {new Intl.NumberFormat("fr-BE", { style: "currency", currency: "EUR" }).format(o.amount_ttc)}
                              </span>
                            </p>
                          )}
                          {o.document?.file_url && (
                            <a
                              href={o.document.file_url}
                              target="_blank"
                              rel="noreferrer"
                              className="text-xs text-accent-blue hover:text-blue-400 font-medium mt-2 inline-flex items-center gap-1.5"
                            >
                              <FileText className="w-4 h-4" />
                              Ouvrir le PDF
                            </a>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="glass-card p-6">
              <h3 className="text-sm font-semibold text-white">Messagerie</h3>
              <p className="text-xs text-slate-500 mt-0.5">Questions / reponses avec l&apos;equipe</p>

              <div className="mt-4 space-y-2 max-h-[280px] overflow-y-auto pr-1">
                {(data.messages || []).length === 0 ? (
                  <p className="text-xs text-slate-500">Aucun message.</p>
                ) : (
                  (data.messages || []).map((m: any) => (
                    <div
                      key={m.id}
                      className={clsx(
                        "p-3 rounded-xl border",
                        m.sender_type === "supplier"
                          ? "bg-accent-blue/10 border-accent-blue/20"
                          : "bg-dashboard-card border-dashboard-border"
                      )}
                    >
                      <p className="text-[11px] text-slate-600">
                        {(m.sender_name || (m.sender_type === "supplier" ? "Sous-traitant" : "Equipe"))} •{" "}
                        {m.created_at ? new Date(m.created_at).toLocaleString("fr-BE") : ""}
                      </p>
                      <p className="text-sm text-slate-200 mt-1 whitespace-pre-wrap">{m.content}</p>
                    </div>
                  ))
                )}
              </div>

              <div className="mt-4 flex items-center gap-3">
                <input
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Ecrire un message..."
                  className="input-field flex-1"
                  disabled={sending}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void sendMessage();
                  }}
                />
                <button className="btn-primary" onClick={() => void sendMessage()} disabled={sending || !message.trim()}>
                  {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  Envoyer
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
