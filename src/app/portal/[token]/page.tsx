"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  Workflow,
  Loader2,
  Calendar,
  Euro,
  FileText,
  Image as ImageIcon,
  Send,
  TrendingUp,
  CheckCircle2,
  Clock,
  Download,
  MessageSquare,
  ChevronRight,
  Building2,
  BarChart3,
} from "lucide-react";

type PortalPayload = {
  portal: { id: string; status: string; settings: { showPhotos: boolean; showDocuments: boolean; showProgress: boolean; showBudget: boolean } };
  client: { first_name: string; last_name: string; company_name?: string | null } | null;
  project: { id: string; name: string; progress: number | null; start_date: string | null; end_date: string | null; budget: number | null; spent: number | null } | null;
  finances: { total_invoiced: number; total_paid: number; total_remaining: number } | null;
  factures: Array<{ id: string; reference: string; subject: string; status: string; issue_date: string | null; due_date: string | null; total_ttc: number; amount_paid: number; amount_remaining: number }>;
  tasks: Array<{ id: string; title: string; status: string; due_date: string | null }>;
  documents: Array<{ id: string; name: string; category: string | null; file_url: string | null; created_at: string }>;
  photos: Array<{ id: string; name: string; file_url: string | null; created_at: string }>;
  messages: Array<{ id: string; sender_type: "client" | "team"; sender_name: string | null; content: string; created_at: string }>;
};

function formatDate(dateStr: string | null) {
  if (!dateStr) return "—";
  try {
    return new Date(dateStr).toLocaleDateString("fr-BE", { day: "2-digit", month: "short", year: "numeric" });
  } catch {
    return dateStr;
  }
}

function formatEUR(amount: number | null) {
  if (amount === null || amount === undefined) return "—";
  return new Intl.NumberFormat("fr-BE", { style: "currency", currency: "EUR" }).format(amount);
}

const statusConfig: Record<string, { label: string; bg: string; text: string; dot: string }> = {
  brouillon: { label: "Brouillon", bg: "bg-slate-100", text: "text-slate-600", dot: "bg-slate-400" },
  envoyee: { label: "Envoyée", bg: "bg-blue-50", text: "text-blue-700", dot: "bg-blue-500" },
  payee: { label: "Payée", bg: "bg-emerald-50", text: "text-emerald-700", dot: "bg-emerald-500" },
  partielle: { label: "Partielle", bg: "bg-amber-50", text: "text-amber-700", dot: "bg-amber-500" },
  en_retard: { label: "En retard", bg: "bg-red-50", text: "text-red-700", dot: "bg-red-500" },
  annulee: { label: "Annulée", bg: "bg-red-50", text: "text-red-600", dot: "bg-red-400" },
};

const taskStatusConfig: Record<string, { icon: React.ReactNode; color: string }> = {
  done: { icon: <CheckCircle2 className="w-4 h-4 text-emerald-500" />, color: "border-emerald-200 bg-emerald-50/50" },
  in_progress: { icon: <TrendingUp className="w-4 h-4 text-blue-500" />, color: "border-blue-200 bg-blue-50/50" },
  review: { icon: <Clock className="w-4 h-4 text-amber-500" />, color: "border-amber-200 bg-amber-50/50" },
  todo: { icon: <Clock className="w-4 h-4 text-slate-400" />, color: "border-slate-200 bg-slate-50/50" },
};

export default function ClientPortalTokenPage() {
  const params = useParams();
  const router = useRouter();
  const token = params.token as string;

  const [data, setData] = useState<PortalPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [activeTab, setActiveTab] = useState<"overview" | "invoices" | "documents" | "photos" | "messages">("overview");

  const handleLogout = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
  };

  const clientLabel = useMemo(() => {
    if (!data?.client) return "Client";
    const full = `${data.client.first_name || ""} ${data.client.last_name || ""}`.trim();
    return full || data.client.company_name || "Client";
  }, [data?.client]);

  const initials = useMemo(() => {
    if (!data?.client) return "C";
    const f = data.client.first_name?.[0] || "";
    const l = data.client.last_name?.[0] || "";
    return (f + l).toUpperCase() || "C";
  }, [data?.client]);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/portal/${token}`, { method: "GET" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Erreur");
      setData(json as PortalPayload);
    } catch (e: any) {
      setError(e?.message || "Erreur");
      setData(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [token]);

  const sendMessage = async () => {
    if (!message.trim()) return;
    setSending(true);
    try {
      const res = await fetch(`/api/portal/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sender_name: clientLabel, content: message.trim() }),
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

  const tabs = [
    { key: "overview", label: "Vue d'ensemble", icon: <BarChart3 className="w-4 h-4" /> },
    { key: "invoices", label: "Factures", icon: <Euro className="w-4 h-4" /> },
    { key: "documents", label: "Documents", icon: <FileText className="w-4 h-4" /> },
    { key: "photos", label: "Photos", icon: <ImageIcon className="w-4 h-4" /> },
    { key: "messages", label: "Messages", icon: <MessageSquare className="w-4 h-4" /> },
  ] as const;

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/20 to-orange-50/10">
      {/* Header */}
      <header className="bg-white/80 backdrop-blur-xl border-b border-slate-200/60 sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-600 to-blue-700 flex items-center justify-center shadow-lg shadow-blue-500/20">
              <Workflow className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-sm font-bold text-slate-900 tracking-tight">BuildFlow</h1>
              <p className="text-[11px] text-slate-500">Portail Client</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="text-right hidden sm:block">
              <p className="text-sm font-semibold text-slate-900">{clientLabel}</p>
              <p className="text-[11px] text-slate-500">{data?.client?.company_name || "Espace personnel"}</p>
            </div>
            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-blue-500 to-blue-600 flex items-center justify-center text-white text-sm font-bold shadow-md">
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
            <div className="w-12 h-12 rounded-2xl bg-blue-100 flex items-center justify-center mx-auto mb-4">
              <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
            </div>
            <p className="text-sm text-slate-500">Chargement de votre espace...</p>
          </div>
        </div>
      ) : error ? (
        <div className="flex items-center justify-center min-h-[60vh]">
          <div className="text-center max-w-md mx-auto px-4">
            <div className="w-12 h-12 rounded-2xl bg-red-100 flex items-center justify-center mx-auto mb-4">
              <Building2 className="w-6 h-6 text-red-500" />
            </div>
            <h2 className="text-lg font-bold text-slate-900">Accès impossible</h2>
            <p className="text-sm text-slate-500 mt-2">{error}</p>
            <p className="text-xs text-slate-400 mt-2">Vérifiez votre lien ou contactez votre entreprise.</p>
          </div>
        </div>
      ) : !data ? null : (
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-6">
          {/* Project header card */}
          <div className="bg-white/80 backdrop-blur-xl rounded-2xl border border-slate-200/60 shadow-sm p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    Actif
                  </span>
                </div>
                <h2 className="text-xl font-bold text-slate-900">{data.project?.name || "Projet"}</h2>
                <div className="flex items-center gap-3 mt-2 text-sm text-slate-500">
                  <span className="flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5" />
                    {formatDate(data.project?.start_date ?? null)} → {formatDate(data.project?.end_date ?? null)}
                  </span>
                </div>
              </div>

              {data.portal.settings.showProgress && typeof data.project?.progress === "number" && (
                <div className="sm:w-48">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-medium text-slate-600">Avancement</span>
                    <span className="text-lg font-bold text-blue-600">{data.project.progress}%</span>
                  </div>
                  <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-blue-500 to-blue-600 transition-all duration-500"
                      style={{ width: `${data.project.progress}%` }}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Finance cards */}
            {data.portal.settings.showBudget && data.finances && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-6">
                <div className="p-4 rounded-xl bg-gradient-to-br from-blue-50 to-blue-100/50 border border-blue-200/50">
                  <div className="flex items-center gap-2 text-xs font-medium text-blue-600">
                    <Euro className="w-3.5 h-3.5" />
                    Total facturé
                  </div>
                  <p className="text-xl font-bold text-slate-900 mt-1">{formatEUR(data.finances.total_invoiced)}</p>
                </div>
                <div className="p-4 rounded-xl bg-gradient-to-br from-emerald-50 to-emerald-100/50 border border-emerald-200/50">
                  <div className="flex items-center gap-2 text-xs font-medium text-emerald-600">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Déjà payé
                  </div>
                  <p className="text-xl font-bold text-slate-900 mt-1">{formatEUR(data.finances.total_paid)}</p>
                </div>
                <div className="p-4 rounded-xl bg-gradient-to-br from-amber-50 to-amber-100/50 border border-amber-200/50">
                  <div className="flex items-center gap-2 text-xs font-medium text-amber-600">
                    <Clock className="w-3.5 h-3.5" />
                    Reste à payer
                  </div>
                  <p className="text-xl font-bold text-slate-900 mt-1">{formatEUR(data.finances.total_remaining)}</p>
                </div>
              </div>
            )}
          </div>

          {/* Tabs */}
          <div className="flex items-center gap-1 bg-white/60 backdrop-blur-xl rounded-xl border border-slate-200/60 p-1 overflow-x-auto">
            {tabs.map((tab) => (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium whitespace-nowrap transition-all ${
                  activeTab === tab.key
                    ? "bg-white text-blue-700 shadow-sm border border-slate-200/60"
                    : "text-slate-500 hover:text-slate-700 hover:bg-white/50"
                }`}
              >
                {tab.icon}
                {tab.label}
                {tab.key === "messages" && data.messages.length > 0 && (
                  <span className="ml-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-700">
                    {data.messages.length}
                  </span>
                )}
              </button>
            ))}
          </div>

          {/* Tab content */}
          {activeTab === "overview" && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Tasks */}
              <div className="bg-white/80 backdrop-blur-xl rounded-2xl border border-slate-200/60 shadow-sm p-6">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-base font-bold text-slate-900">Suivi chantier</h3>
                  <span className="text-xs text-slate-400">{data.tasks.length} tâches</span>
                </div>
                {data.tasks.length === 0 ? (
                  <div className="py-8 text-center">
                    <Clock className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    <p className="text-sm text-slate-400">Aucune tâche planifiée</p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {data.tasks.map((t) => {
                      const config = taskStatusConfig[t.status] || taskStatusConfig.todo;
                      return (
                        <div key={t.id} className={`flex items-center gap-3 p-3 rounded-xl border ${config.color}`}>
                          {config.icon}
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-slate-800 truncate">{t.title}</p>
                            <p className="text-xs text-slate-500">
                              {t.due_date ? formatDate(t.due_date) : "Sans échéance"}
                            </p>
                          </div>
                          <span className="text-[10px] font-semibold uppercase text-slate-400">{t.status}</span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Recent documents */}
              <div className="bg-white/80 backdrop-blur-xl rounded-2xl border border-slate-200/60 shadow-sm p-6">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-base font-bold text-slate-900">Documents récents</h3>
                  {data.documents.length > 0 && (
                    <button
                      onClick={() => setActiveTab("documents")}
                      className="text-xs text-blue-600 hover:text-blue-700 font-medium flex items-center gap-1"
                    >
                      Tout voir <ChevronRight className="w-3 h-3" />
                    </button>
                  )}
                </div>
                {!data.portal.settings.showDocuments ? (
                  <p className="text-sm text-slate-400 py-4 text-center">Partage de documents désactivé</p>
                ) : data.documents.length === 0 ? (
                  <div className="py-8 text-center">
                    <FileText className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    <p className="text-sm text-slate-400">Aucun document partagé</p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {data.documents.slice(0, 5).map((d) => (
                      <a
                        key={d.id}
                        href={d.file_url || "#"}
                        target="_blank"
                        rel="noreferrer"
                        className={`flex items-center gap-3 p-3 rounded-xl border border-slate-100 hover:border-blue-200 hover:bg-blue-50/30 transition-all group ${!d.file_url ? "opacity-50 pointer-events-none" : ""}`}
                      >
                        <div className="w-9 h-9 rounded-lg bg-slate-100 group-hover:bg-blue-100 flex items-center justify-center transition-colors">
                          <FileText className="w-4 h-4 text-slate-500 group-hover:text-blue-600" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-slate-800 truncate">{d.name}</p>
                          <p className="text-[11px] text-slate-400">{formatDate(d.created_at)}</p>
                        </div>
                        <Download className="w-4 h-4 text-slate-300 group-hover:text-blue-500" />
                      </a>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === "invoices" && (
            <div className="bg-white/80 backdrop-blur-xl rounded-2xl border border-slate-200/60 shadow-sm">
              <div className="p-6 border-b border-slate-100">
                <h3 className="text-base font-bold text-slate-900">Factures & échéances</h3>
                <p className="text-sm text-slate-500 mt-1">Historique complet de votre facturation</p>
              </div>
              {(data.factures || []).length === 0 ? (
                <div className="py-12 text-center">
                  <Euro className="w-10 h-10 text-slate-300 mx-auto mb-3" />
                  <p className="text-sm text-slate-400">Aucune facture</p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {(data.factures || []).map((f) => {
                    const remaining = Number(f.amount_remaining ?? (f.total_ttc || 0) - (f.amount_paid || 0));
                    const config = statusConfig[f.status] || statusConfig.brouillon;
                    return (
                      <div key={f.id} className="flex items-center justify-between gap-4 p-5 hover:bg-slate-50/50 transition-colors">
                        <div className="flex items-center gap-4 min-w-0 flex-1">
                          <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center flex-shrink-0">
                            <FileText className="w-5 h-5 text-slate-500" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-900 truncate">{f.reference || "Facture"}</p>
                            <p className="text-xs text-slate-500 truncate">{f.subject || "—"}</p>
                            {f.due_date && (
                              <p className="text-[11px] text-slate-400 mt-0.5">Échéance: {formatDate(f.due_date)}</p>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-4 flex-shrink-0">
                          <div className="text-right hidden sm:block">
                            <p className="text-sm font-bold text-slate-900">{formatEUR(f.total_ttc)}</p>
                            <p className="text-[11px] text-slate-400">Reste: {formatEUR(remaining)}</p>
                          </div>
                          <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold ${config.bg} ${config.text}`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${config.dot}`} />
                            {config.label}
                          </span>
                          <button
                            onClick={() => window.open(`/api/portal/${token}/facture/${f.id}/pdf`, "_blank")}
                            className="px-3 py-1.5 rounded-lg text-xs font-medium text-blue-600 bg-blue-50 hover:bg-blue-100 transition-colors"
                          >
                            PDF
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeTab === "documents" && (
            <div className="bg-white/80 backdrop-blur-xl rounded-2xl border border-slate-200/60 shadow-sm p-6">
              <h3 className="text-base font-bold text-slate-900 mb-4">Tous les documents</h3>
              {!data.portal.settings.showDocuments ? (
                <p className="text-sm text-slate-400 py-8 text-center">Le partage de documents est désactivé.</p>
              ) : data.documents.length === 0 ? (
                <div className="py-12 text-center">
                  <FileText className="w-10 h-10 text-slate-300 mx-auto mb-3" />
                  <p className="text-sm text-slate-400">Aucun document partagé</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {data.documents.map((d) => (
                    <a
                      key={d.id}
                      href={d.file_url || "#"}
                      target="_blank"
                      rel="noreferrer"
                      className={`flex items-center gap-3 p-4 rounded-xl border border-slate-100 hover:border-blue-200 hover:bg-blue-50/30 hover:shadow-sm transition-all group ${!d.file_url ? "opacity-50 pointer-events-none" : ""}`}
                    >
                      <div className="w-10 h-10 rounded-lg bg-slate-100 group-hover:bg-blue-100 flex items-center justify-center transition-colors flex-shrink-0">
                        <FileText className="w-5 h-5 text-slate-500 group-hover:text-blue-600" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-slate-800 truncate">{d.name}</p>
                        <p className="text-xs text-slate-400">{(d.category || "autre").toUpperCase()} • {formatDate(d.created_at)}</p>
                      </div>
                      <Download className="w-4 h-4 text-slate-300 group-hover:text-blue-500 flex-shrink-0" />
                    </a>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === "photos" && (
            <div className="bg-white/80 backdrop-blur-xl rounded-2xl border border-slate-200/60 shadow-sm p-6">
              <h3 className="text-base font-bold text-slate-900 mb-4">Photos du chantier</h3>
              {!data.portal.settings.showPhotos ? (
                <p className="text-sm text-slate-400 py-8 text-center">Le partage de photos est désactivé.</p>
              ) : data.photos.length === 0 ? (
                <div className="py-12 text-center">
                  <ImageIcon className="w-10 h-10 text-slate-300 mx-auto mb-3" />
                  <p className="text-sm text-slate-400">Aucune photo</p>
                </div>
              ) : (
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                  {data.photos.map((p) => (
                    <a
                      key={p.id}
                      href={p.file_url || "#"}
                      target="_blank"
                      rel="noreferrer"
                      className={`group rounded-xl border border-slate-100 overflow-hidden hover:shadow-lg hover:border-blue-200 transition-all ${!p.file_url ? "opacity-50 pointer-events-none" : ""}`}
                    >
                      <div className="aspect-[4/3] bg-slate-100 flex items-center justify-center overflow-hidden">
                        {p.file_url ? (
                          <img src={p.file_url} alt={p.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
                        ) : (
                          <ImageIcon className="w-8 h-8 text-slate-300" />
                        )}
                      </div>
                      <div className="p-3">
                        <p className="text-xs font-medium text-slate-700 truncate">{p.name}</p>
                        <p className="text-[10px] text-slate-400">{formatDate(p.created_at)}</p>
                      </div>
                    </a>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === "messages" && (
            <div className="bg-white/80 backdrop-blur-xl rounded-2xl border border-slate-200/60 shadow-sm p-6">
              <h3 className="text-base font-bold text-slate-900 mb-1">Messagerie</h3>
              <p className="text-sm text-slate-500 mb-4">Échangez avec l&apos;équipe du chantier</p>

              <div className="space-y-3 max-h-[400px] overflow-y-auto pr-1 mb-4">
                {data.messages.length === 0 ? (
                  <div className="py-8 text-center">
                    <MessageSquare className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    <p className="text-sm text-slate-400">Aucun message. Commencez la conversation !</p>
                  </div>
                ) : (
                  data.messages.map((m) => (
                    <div
                      key={m.id}
                      className={`p-4 rounded-xl ${
                        m.sender_type === "client"
                          ? "bg-blue-50 border border-blue-100 ml-8"
                          : "bg-slate-50 border border-slate-100 mr-8"
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-xs font-semibold text-slate-600">
                          {m.sender_name || (m.sender_type === "client" ? "Vous" : "Équipe")}
                        </span>
                        <span className="text-[10px] text-slate-400">{formatDate(m.created_at)}</span>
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
                  className="flex-1 px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-400 transition-all"
                  disabled={sending}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void sendMessage();
                  }}
                />
                <button
                  onClick={() => void sendMessage()}
                  disabled={sending || !message.trim()}
                  className="flex items-center gap-2 px-5 py-3 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 shadow-sm disabled:opacity-50 disabled:cursor-not-allowed transition-all"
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
