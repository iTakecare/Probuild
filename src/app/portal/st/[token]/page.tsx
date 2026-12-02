"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  Workflow,
  Loader2,
  FileText,
  Download,
  Send,
  Upload,
  Calendar,
  BarChart3,
  HardHat,
  MessageSquare,
  Building2,
  CheckCircle2,
  Clock,
} from "lucide-react";

export default function SubcontractorPortalTokenPage() {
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
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [offerFile, setOfferFile] = useState<File | null>(null);
  const [amountTtc, setAmountTtc] = useState<number>(0);
  const [notes, setNotes] = useState("");
  const [uploading, setUploading] = useState(false);
  const [lotProgress, setLotProgress] = useState<number>(0);
  const [progressNote, setProgressNote] = useState("");
  const [updatingProgress, setUpdatingProgress] = useState(false);
  const [activeTab, setActiveTab] = useState<"overview" | "offer" | "messages">("overview");

  const supplierName = useMemo(() => {
    if (!data?.supplier) return "Sous-traitant";
    return data.supplier.name || data.supplier.contact_name || "Sous-traitant";
  }, [data?.supplier]);

  const initials = useMemo(() => {
    const name = supplierName;
    const parts = name.split(" ");
    return parts.length >= 2 ? (parts[0][0] + parts[parts.length - 1][0]).toUpperCase() : name.slice(0, 2).toUpperCase();
  }, [supplierName]);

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

  useEffect(() => { void load(); }, [token]);

  useEffect(() => {
    const current = Number(data?.consultation?.lot?.progress ?? 0);
    if (Number.isFinite(current)) setLotProgress(current);
  }, [data?.consultation?.lot?.progress]);

  const sendMessage = async () => {
    if (!message.trim()) return;
    setSending(true);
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

  const formatDate = (d: string | null) => {
    if (!d) return "—";
    return new Date(d).toLocaleDateString("fr-BE", { day: "2-digit", month: "short", year: "numeric" });
  };

  const tabs = [
    { key: "overview", label: "Consultation", icon: <BarChart3 className="w-4 h-4" /> },
    { key: "offer", label: "Offre & Documents", icon: <Upload className="w-4 h-4" /> },
    { key: "messages", label: "Messages", icon: <MessageSquare className="w-4 h-4" /> },
  ] as const;

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-orange-50/20 to-amber-50/10">
      {/* Header */}
      <header className="bg-white/80 backdrop-blur-xl border-b border-slate-200/60 sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-orange-500 to-orange-600 flex items-center justify-center shadow-lg shadow-orange-500/20">
              <Workflow className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-sm font-bold text-slate-900 tracking-tight">BuildFlow</h1>
              <p className="text-[11px] text-slate-500">Portail Sous-traitant</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="text-right hidden sm:block">
              <p className="text-sm font-semibold text-slate-900">{supplierName}</p>
              <p className="text-[11px] text-slate-500">Espace sous-traitant</p>
            </div>
            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-orange-500 to-orange-600 flex items-center justify-center text-white text-sm font-bold shadow-md">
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
            <div className="w-12 h-12 rounded-2xl bg-orange-100 flex items-center justify-center mx-auto mb-4">
              <Loader2 className="w-6 h-6 animate-spin text-orange-600" />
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
          </div>
        </div>
      ) : !data ? null : (
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-6">
          {/* Consultation info */}
          <div className="bg-white/80 backdrop-blur-xl rounded-2xl border border-slate-200/60 shadow-sm p-6">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <HardHat className="w-5 h-5 text-orange-600" />
                  <h2 className="text-lg font-bold text-slate-900">{data.consultation?.title || "Consultation"}</h2>
                </div>
                <div className="flex items-center gap-4 text-sm text-slate-500">
                  <span>Chantier: <span className="font-medium text-slate-700">{data.consultation?.project?.name || "—"}</span></span>
                  <span>Lot: <span className="font-medium text-slate-700">{data.consultation?.lot?.name || "—"}</span></span>
                </div>
                {data.consultation?.message && (
                  <p className="text-sm text-slate-600 mt-3 bg-orange-50/50 rounded-xl p-3 border border-orange-100 whitespace-pre-wrap">
                    {data.consultation.message}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-3 flex-shrink-0">
                <div className="text-right">
                  <p className="text-xs text-slate-400 uppercase tracking-wider">Échéance</p>
                  <p className="text-sm font-bold text-slate-900 flex items-center gap-1.5 justify-end mt-0.5">
                    <Calendar className="w-4 h-4 text-slate-400" />
                    {data.consultation?.due_date ? formatDate(data.consultation.due_date) : "—"}
                  </p>
                </div>
                <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold ${
                  data.invitation?.status === "responded"
                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                    : data.invitation?.status === "viewed"
                    ? "bg-blue-50 text-blue-700 border border-blue-200"
                    : "bg-amber-50 text-amber-700 border border-amber-200"
                }`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${
                    data.invitation?.status === "responded" ? "bg-emerald-500" :
                    data.invitation?.status === "viewed" ? "bg-blue-500" : "bg-amber-500"
                  }`} />
                  {String(data.invitation?.status || "—").toUpperCase()}
                </span>
              </div>
            </div>
          </div>

          {/* Progress */}
          <div className="bg-white/80 backdrop-blur-xl rounded-2xl border border-slate-200/60 shadow-sm p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">Avancement du lot</h3>
                <p className="text-sm text-slate-500">Mise à jour de la progression</p>
              </div>
              <span className="text-2xl font-bold text-orange-600">{lotProgress}%</span>
            </div>
            <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden mb-4">
              <div className="h-full rounded-full bg-gradient-to-r from-orange-400 to-orange-500 transition-all duration-500" style={{ width: `${lotProgress}%` }} />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Progression (%)</label>
                <input
                  type="number"
                  className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-400 transition-all"
                  value={Number.isFinite(lotProgress) ? lotProgress : 0}
                  onChange={(e) => setLotProgress(Number(e.target.value) || 0)}
                  min={0} max={100} step={1}
                  disabled={updatingProgress}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Note (optionnel)</label>
                <input
                  className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-400 transition-all"
                  value={progressNote}
                  onChange={(e) => setProgressNote(e.target.value)}
                  placeholder="Ex: tranchée terminée, attente contrôle..."
                  disabled={updatingProgress}
                />
              </div>
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                onClick={() => void saveProgress(100)}
                disabled={updatingProgress}
                className="px-4 py-2.5 rounded-xl text-sm font-medium text-emerald-600 bg-emerald-50 hover:bg-emerald-100 transition-colors"
              >
                <CheckCircle2 className="w-4 h-4 inline mr-1" />
                Marquer terminé
              </button>
              <button
                onClick={() => void saveProgress(lotProgress)}
                disabled={updatingProgress}
                className="px-4 py-2.5 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-orange-500 to-orange-600 hover:from-orange-600 hover:to-orange-700 shadow-sm transition-colors"
              >
                {updatingProgress ? <Loader2 className="w-4 h-4 animate-spin inline mr-1" /> : null}
                Enregistrer
              </button>
            </div>
          </div>

          {/* Tabs */}
          <div className="flex items-center gap-1 bg-white/60 backdrop-blur-xl rounded-xl border border-slate-200/60 p-1">
            {tabs.map((tab) => (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium whitespace-nowrap transition-all ${
                  activeTab === tab.key
                    ? "bg-white text-orange-700 shadow-sm border border-slate-200/60"
                    : "text-slate-500 hover:text-slate-700 hover:bg-white/50"
                }`}
              >
                {tab.icon}
                {tab.label}
              </button>
            ))}
          </div>

          {activeTab === "overview" && (
            <div className="bg-white/80 backdrop-blur-xl rounded-2xl border border-slate-200/60 shadow-sm p-6">
              <h3 className="text-base font-bold text-slate-900 mb-4">Documents partagés</h3>
              {(data.documents || []).length === 0 ? (
                <div className="py-8 text-center">
                  <FileText className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                  <p className="text-sm text-slate-400">Aucun document</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {(data.documents || []).map((d: any) => (
                    <a
                      key={d.id}
                      href={d.file_url || "#"}
                      target="_blank"
                      rel="noreferrer"
                      className={`flex items-center gap-3 p-4 rounded-xl border border-slate-100 hover:border-orange-200 hover:bg-orange-50/30 transition-all group ${!d.file_url ? "opacity-50 pointer-events-none" : ""}`}
                    >
                      <div className="w-9 h-9 rounded-lg bg-slate-100 group-hover:bg-orange-100 flex items-center justify-center">
                        <FileText className="w-4 h-4 text-slate-500 group-hover:text-orange-600" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-slate-800 truncate">{d.name}</p>
                        <p className="text-xs text-slate-400">{(d.category || "autre").toUpperCase()}</p>
                      </div>
                      <Download className="w-4 h-4 text-slate-300 group-hover:text-orange-500" />
                    </a>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === "offer" && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Upload form */}
              <div className="bg-white/80 backdrop-blur-xl rounded-2xl border border-slate-200/60 shadow-sm p-6">
                <h3 className="text-base font-bold text-slate-900 mb-4">Déposer votre offre</h3>
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1.5">Fichier (PDF)</label>
                    <div className="border-2 border-dashed border-slate-200 rounded-xl p-6 text-center hover:border-orange-300 transition-colors">
                      <Upload className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                      <input
                        type="file"
                        accept="application/pdf"
                        className="w-full text-sm text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-medium file:bg-orange-50 file:text-orange-700 hover:file:bg-orange-100"
                        onChange={(e) => setOfferFile(e.target.files?.[0] || null)}
                        disabled={uploading}
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1.5">Montant TTC (EUR)</label>
                    <input
                      type="number"
                      className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-400 transition-all"
                      value={amountTtc || ""}
                      onChange={(e) => setAmountTtc(Number(e.target.value) || 0)}
                      min={0} step={0.01}
                      disabled={uploading}
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1.5">Commentaire</label>
                    <textarea
                      className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 resize-none focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-400 transition-all"
                      rows={3}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      disabled={uploading}
                    />
                  </div>
                  <button
                    onClick={() => void uploadOffer()}
                    disabled={!offerFile || uploading}
                    className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-orange-500 to-orange-600 hover:from-orange-600 hover:to-orange-700 shadow-sm disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                  >
                    {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                    Envoyer l&apos;offre
                  </button>
                </div>
              </div>

              {/* Offers history */}
              <div className="bg-white/80 backdrop-blur-xl rounded-2xl border border-slate-200/60 shadow-sm p-6">
                <h3 className="text-base font-bold text-slate-900 mb-4">Offres soumises</h3>
                {(data.offers || []).length === 0 ? (
                  <div className="py-8 text-center">
                    <Clock className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    <p className="text-sm text-slate-400">Aucune offre transmise</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {(data.offers || []).map((o: any) => (
                      <div key={o.id} className="p-4 rounded-xl border border-slate-100 hover:border-slate-200 transition-colors">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-slate-800 truncate">{o.document?.name || "Offre"}</p>
                            <p className="text-xs text-slate-400">{o.created_at ? formatDate(o.created_at) : ""}</p>
                          </div>
                          <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            o.status === "selected" ? "bg-emerald-50 text-emerald-700" :
                            o.status === "rejected" ? "bg-red-50 text-red-700" :
                            "bg-blue-50 text-blue-700"
                          }`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${
                              o.status === "selected" ? "bg-emerald-500" :
                              o.status === "rejected" ? "bg-red-500" : "bg-blue-500"
                            }`} />
                            {String(o.status || "received").toUpperCase()}
                          </span>
                        </div>
                        {(o.amount_ttc || 0) > 0 && (
                          <p className="text-sm font-bold text-slate-900 mt-2">
                            {new Intl.NumberFormat("fr-BE", { style: "currency", currency: "EUR" }).format(o.amount_ttc)}
                          </p>
                        )}
                        {o.document?.file_url && (
                          <a
                            href={o.document.file_url}
                            target="_blank"
                            rel="noreferrer"
                            className="mt-2 inline-flex items-center gap-1 text-xs text-orange-600 hover:text-orange-700 font-medium"
                          >
                            <FileText className="w-3.5 h-3.5" /> Voir le PDF
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === "messages" && (
            <div className="bg-white/80 backdrop-blur-xl rounded-2xl border border-slate-200/60 shadow-sm p-6">
              <h3 className="text-base font-bold text-slate-900 mb-1">Messagerie</h3>
              <p className="text-sm text-slate-500 mb-4">Échangez avec l&apos;équipe</p>

              <div className="space-y-3 max-h-[400px] overflow-y-auto pr-1 mb-4">
                {(data.messages || []).length === 0 ? (
                  <div className="py-8 text-center">
                    <MessageSquare className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    <p className="text-sm text-slate-400">Aucun message</p>
                  </div>
                ) : (
                  (data.messages || []).map((m: any) => (
                    <div
                      key={m.id}
                      className={`p-4 rounded-xl ${
                        m.sender_type === "supplier"
                          ? "bg-orange-50 border border-orange-100 ml-8"
                          : "bg-slate-50 border border-slate-100 mr-8"
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-xs font-semibold text-slate-600">
                          {m.sender_name || (m.sender_type === "supplier" ? "Vous" : "Équipe")}
                        </span>
                        <span className="text-[10px] text-slate-400">
                          {m.created_at ? new Date(m.created_at).toLocaleString("fr-BE") : ""}
                        </span>
                      </div>
                      <p className="text-sm text-slate-700 whitespace-pre-wrap">{m.content}</p>
                    </div>
                  ))
                )}
              </div>

              <div className="flex items-center gap-3 pt-4 border-t border-slate-100">
                <input
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Écrire un message..."
                  className="flex-1 px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-400 transition-all"
                  disabled={sending}
                  onKeyDown={(e) => { if (e.key === "Enter") void sendMessage(); }}
                />
                <button
                  onClick={() => void sendMessage()}
                  disabled={sending || !message.trim()}
                  className="flex items-center gap-2 px-5 py-3 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-orange-500 to-orange-600 hover:from-orange-600 hover:to-orange-700 shadow-sm disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                >
                  {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                </button>
              </div>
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
    </div>
  );
}
