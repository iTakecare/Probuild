"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import {
  Shield,
  Loader2,
  Calendar,
  BarChart3,
  Euro,
  FileText,
  Image as ImageIcon,
  Send,
} from "lucide-react";
import { clsx } from "clsx";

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
    return new Date(dateStr).toLocaleDateString("fr-BE");
  } catch {
    return dateStr;
  }
}

function formatEUR(amount: number | null) {
  if (amount === null || amount === undefined) return "—";
  try {
    return new Intl.NumberFormat("fr-BE", { style: "currency", currency: "EUR" }).format(amount);
  } catch {
    return `${amount} EUR`;
  }
}

const factureStatusBadge: Record<string, string> = {
  brouillon: "bg-slate-500/10 text-slate-300",
  envoyee: "bg-blue-500/10 text-blue-300",
  payee: "bg-green-500/10 text-green-300",
  partielle: "bg-orange-500/10 text-orange-300",
  en_retard: "bg-red-500/10 text-red-300",
  annulee: "bg-red-500/10 text-red-300",
};

export default function ClientPortalTokenPage() {
  const params = useParams();
  const token = params.token as string;

  const [data, setData] = useState<PortalPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);

  const clientLabel = useMemo(() => {
    if (!data?.client) return "Client";
    const full = `${data.client.first_name || ""} ${data.client.last_name || ""}`.trim();
    return full || data.client.company_name || "Client";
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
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

  return (
    <div className="min-h-screen bg-dashboard-bg text-slate-200">
      <div className="max-w-5xl mx-auto px-4 py-8 space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-accent-blue to-accent-purple flex items-center justify-center">
              <Shield className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-white">Portail Client ProBuild</h1>
              <p className="text-xs text-slate-500">
                Acces securise {data?.portal?.status ? `• Statut: ${data.portal.status}` : ""}
              </p>
            </div>
          </div>
          <div className="text-right">
            <p className="text-xs text-slate-500">Bienvenue</p>
            <p className="text-sm font-semibold text-white">{clientLabel}</p>
          </div>
        </div>

        {loading ? (
          <div className="glass-card p-10 text-center">
            <Loader2 className="w-6 h-6 animate-spin mx-auto mb-3 text-accent-blue" />
            <p className="text-sm text-slate-400">Chargement du portail...</p>
          </div>
        ) : error ? (
          <div className="glass-card p-10 text-center">
            <p className="text-sm text-red-400">{error}</p>
            <p className="text-xs text-slate-500 mt-2">Verifiez que le lien est correct ou contactez votre entreprise.</p>
          </div>
        ) : !data ? (
          <div className="glass-card p-10 text-center text-slate-500">
            <p className="text-sm">Portail indisponible</p>
          </div>
        ) : (
          <>
            {/* Project */}
            <div className="glass-card p-6">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <h2 className="text-lg font-semibold text-white truncate">{data.project?.name || "Projet"}</h2>
                  <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-slate-500">
                    <span className="flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5" />
                      {formatDate(data.project?.start_date ?? null)} → {formatDate(data.project?.end_date ?? null)}
                    </span>
                  </div>
                </div>

                {data.portal.settings.showProgress && typeof data.project?.progress === "number" && (
                  <div className="w-56">
                    <div className="flex items-center justify-between text-[11px] text-slate-600 mb-1">
                      <span>Progression</span>
                      <span className="text-slate-300 font-semibold">{data.project.progress}%</span>
                    </div>
                    <div className="w-full h-2 bg-dashboard-bg rounded-full overflow-hidden">
                      <div className="h-full bg-accent-blue" style={{ width: `${data.project.progress}%` }} />
                    </div>
                  </div>
                )}
              </div>

              {data.portal.settings.showBudget && data.finances && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-6">
                  <div className="p-4 rounded-xl bg-dashboard-card border border-dashboard-border">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <Euro className="w-3.5 h-3.5" />
                      Total facture
                    </div>
                    <p className="text-lg font-bold text-white mt-1">{formatEUR(data.finances.total_invoiced)}</p>
                  </div>
                  <div className="p-4 rounded-xl bg-dashboard-card border border-dashboard-border">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <Euro className="w-3.5 h-3.5" />
                      Deja paye
                    </div>
                    <p className="text-lg font-bold text-white mt-1">{formatEUR(data.finances.total_paid)}</p>
                  </div>
                  <div className="p-4 rounded-xl bg-dashboard-card border border-dashboard-border">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <Euro className="w-3.5 h-3.5" />
                      Reste a payer
                    </div>
                    <p className="text-lg font-bold text-white mt-1">{formatEUR(data.finances.total_remaining)}</p>
                  </div>
                </div>
              )}
            </div>

            {/* Tasks + Docs */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="glass-card p-6">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-sm font-semibold text-white">Planning (prochaines taches)</h3>
                    <p className="text-xs text-slate-500 mt-0.5">Extrait du suivi chantier</p>
                  </div>
                  <BarChart3 className="w-4 h-4 text-slate-600" />
                </div>

                {data.tasks.length === 0 ? (
                  <p className="text-xs text-slate-500">Aucune tache a afficher.</p>
                ) : (
                  <div className="space-y-2">
                    {data.tasks.map((t) => (
                      <div key={t.id} className="p-3 rounded-xl bg-dashboard-card border border-dashboard-border">
                        <p className="text-sm font-medium text-white">{t.title}</p>
                        <p className="text-xs text-slate-600 mt-0.5">
                          {t.due_date ? `Echeance: ${formatDate(t.due_date)}` : "Sans echeance"}{" "}
                          {t.status ? `• ${t.status}` : ""}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="glass-card p-6">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-sm font-semibold text-white">Documents</h3>
                    <p className="text-xs text-slate-500 mt-0.5">Pieces partagees</p>
                  </div>
                  <FileText className="w-4 h-4 text-slate-600" />
                </div>

                {!data.portal.settings.showDocuments ? (
                  <p className="text-xs text-slate-500">Le partage de documents est desactive.</p>
                ) : data.documents.length === 0 ? (
                  <p className="text-xs text-slate-500">Aucun document partage.</p>
                ) : (
                  <div className="space-y-2">
                    {data.documents.slice(0, 8).map((d) => (
                      <a
                        key={d.id}
                        href={d.file_url || "#"}
                        target="_blank"
                        rel="noreferrer"
                        className={clsx(
                          "block p-3 rounded-xl border transition-colors",
                          "bg-dashboard-card border-dashboard-border hover:bg-dashboard-cardHover",
                          !d.file_url && "opacity-60 pointer-events-none"
                        )}
                      >
                        <p className="text-sm font-medium text-white">{d.name}</p>
                        <p className="text-[11px] text-slate-600 mt-0.5">
                          {(d.category || "autre").toUpperCase()} • {formatDate(d.created_at)}
                        </p>
                      </a>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Factures */}
            {data.portal.settings.showBudget && (
              <div className="glass-card p-6">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-sm font-semibold text-white">Factures & échéances</h3>
                    <p className="text-xs text-slate-500 mt-0.5">Paiements, soldes et PDFs</p>
                  </div>
                  <Euro className="w-4 h-4 text-slate-600" />
                </div>

                {(data.factures || []).length === 0 ? (
                  <p className="text-xs text-slate-500">Aucune facture.</p>
                ) : (
                  <div className="space-y-2">
                    {(data.factures || []).slice(0, 10).map((f) => {
                      const remaining = Number(f.amount_remaining ?? (f.total_ttc || 0) - (f.amount_paid || 0));
                      const badge = factureStatusBadge[f.status] || "bg-slate-500/10 text-slate-300";
                      return (
                        <div
                          key={f.id}
                          className="p-3 rounded-xl bg-dashboard-card border border-dashboard-border flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-white truncate">{f.reference || "Facture"}</p>
                            <p className="text-[11px] text-slate-600 truncate">
                              {f.subject || "—"}{f.due_date ? ` • Échéance: ${formatDate(f.due_date)}` : ""}
                            </p>
                            <div className="mt-1 flex items-center gap-2">
                              <span className={clsx("text-[10px] font-bold px-2 py-0.5 rounded-full", badge)}>
                                {String(f.status || "—").toUpperCase()}
                              </span>
                              <span className="text-[11px] text-slate-500">
                                Total: <span className="text-slate-300 font-semibold">{formatEUR(Number(f.total_ttc || 0))}</span>
                              </span>
                              <span className="text-[11px] text-slate-500">
                                Reste: <span className="text-slate-300 font-semibold">{formatEUR(remaining)}</span>
                              </span>
                            </div>
                          </div>
                          <button
                            className="btn-secondary text-xs whitespace-nowrap"
                            onClick={() => window.open(`/api/portal/${token}/facture/${f.id}/pdf`, "_blank")}
                          >
                            PDF
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Photos */}
            {data.portal.settings.showPhotos && (
              <div className="glass-card p-6">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-sm font-semibold text-white">Photos</h3>
                    <p className="text-xs text-slate-500 mt-0.5">Dernieres photos chantier</p>
                  </div>
                  <ImageIcon className="w-4 h-4 text-slate-600" />
                </div>

                {data.photos.length === 0 ? (
                  <p className="text-xs text-slate-500">Aucune photo.</p>
                ) : (
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    {data.photos.slice(0, 8).map((p) => (
                      <a
                        key={p.id}
                        href={p.file_url || "#"}
                        target="_blank"
                        rel="noreferrer"
                        className={clsx(
                          "rounded-xl border border-dashboard-border bg-dashboard-card overflow-hidden hover:bg-dashboard-cardHover transition-colors",
                          !p.file_url && "opacity-60 pointer-events-none"
                        )}
                        title={p.name}
                      >
                        <div className="aspect-[4/3] bg-dashboard-bg flex items-center justify-center">
                          {p.file_url ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={p.file_url} alt={p.name} className="w-full h-full object-cover" />
                          ) : (
                            <ImageIcon className="w-6 h-6 text-slate-700" />
                          )}
                        </div>
                        <div className="p-2">
                          <p className="text-[11px] text-slate-400 truncate">{p.name}</p>
                        </div>
                      </a>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Messages */}
            <div className="glass-card p-6">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-sm font-semibold text-white">Messagerie</h3>
                  <p className="text-xs text-slate-500 mt-0.5">Questions / reponses avec l&apos;equipe</p>
                </div>
              </div>

              <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
                {data.messages.length === 0 ? (
                  <p className="text-xs text-slate-500">Aucun message.</p>
                ) : (
                  data.messages.map((m) => (
                    <div
                      key={m.id}
                      className={clsx(
                        "p-3 rounded-xl border",
                        m.sender_type === "client"
                          ? "bg-accent-blue/10 border-accent-blue/20"
                          : "bg-dashboard-card border-dashboard-border"
                      )}
                    >
                      <p className="text-xs text-slate-500">
                        {m.sender_name || (m.sender_type === "client" ? "Client" : "Equipe")} • {formatDate(m.created_at)}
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
