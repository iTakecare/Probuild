"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Shield,
  Eye,
  MessageSquare,
  Send,
  Plus,
  Copy,
  ExternalLink,
  Bell,
  Loader2,
} from "lucide-react";
import { clsx } from "clsx";
import toast from "react-hot-toast";
import {
  usePortals,
  usePortal,
  usePortalMessages,
  usePortalStats,
  useCreatePortal,
  useUpdatePortal,
  useAddPortalMessage,
} from "@/lib/hooks/usePortals";
import { useAuth } from "@/lib/hooks/useAuth";
import { useClients } from "@/lib/hooks/useClients";
import { useProjects } from "@/lib/hooks/useChantiers";
import { formatRelativeTime } from "@/lib/utils/format";
import LoadingSkeleton from "@/components/ui/LoadingSkeleton";
import EmptyState from "@/components/ui/EmptyState";
import Modal from "@/components/ui/Modal";

const statusConfig: Record<string, { label: string; class: string }> = {
  actif: { label: "Actif", class: "badge-green" },
  suspendu: { label: "Suspendu", class: "badge-orange" },
  expire: { label: "Expiré", class: "badge-red" },
};

function portalUrl(token: string) {
  if (typeof window === "undefined") return `/portal/${token}`;
  return `${window.location.origin}/portal/${token}`;
}

export default function PortailClientPage() {
  const { companyId, fullName } = useAuth();
  const { data: portals = [], isLoading } = usePortals();
  const { data: stats } = usePortalStats();
  const createPortal = useCreatePortal();
  const updatePortal = useUpdatePortal();
  const addPortalMessage = useAddPortalMessage();
  const { data: clientsData, isLoading: loadingClients } = useClients({ limit: 200 });
  const { data: projectsData, isLoading: loadingProjects } = useProjects({ limit: 200 });

  const clients = (clientsData as any)?.data || [];
  const projects = (projectsData as any)?.data || [];

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [selectedPortalId, setSelectedPortalId] = useState<string | null>(null);
  const { data: portalDetail, isLoading: loadingDetail } = usePortal(selectedPortalId || undefined);
  const { data: portalMessages = [], isLoading: loadingMessages } = usePortalMessages(selectedPortalId || undefined);

  const [createForm, setCreateForm] = useState({
    client_id: "",
    project_id: "",
    status: "actif",
    settings: {
      show_photos: true,
      show_documents: true,
      show_progress: true,
      show_budget: true,
    },
  });

  const projectsForClient = useMemo(() => {
    if (!createForm.client_id) return projects;
    return projects.filter((p: any) => p.client_id === createForm.client_id);
  }, [projects, createForm.client_id]);

  const [detailForm, setDetailForm] = useState<{
    status: string;
    settings: { show_photos: boolean; show_documents: boolean; show_progress: boolean; show_budget: boolean };
  } | null>(null);
  const [reply, setReply] = useState("");

  useEffect(() => {
    if (!portalDetail) return;
    const p = portalDetail as any;
    const s = (p.settings || {}) as any;
    setDetailForm({
      status: p.status || "actif",
      settings: {
        show_photos: s.show_photos !== false,
        show_documents: s.show_documents !== false,
        show_progress: s.show_progress !== false,
        show_budget: s.show_budget === true,
      },
    });
  }, [portalDetail]);

  const handleCreate = async () => {
    if (!createForm.client_id || !companyId) return;
    try {
      const portal = await createPortal.mutateAsync({
        company_id: companyId,
        client_id: createForm.client_id,
        project_id: createForm.project_id || null,
        status: createForm.status,
        settings: createForm.settings,
      });
      toast.success("Portail créé");
      setShowCreateModal(false);
      setCreateForm({
        client_id: "",
        project_id: "",
        status: "actif",
        settings: {
          show_photos: true,
          show_documents: true,
          show_progress: true,
          show_budget: true,
        },
      });
      if ((portal as any)?.id) setSelectedPortalId((portal as any).id);
    } catch (e: any) {
      toast.error(e?.message || "Erreur lors de la création");
    }
  };

  const copyLink = (token: string) => {
    navigator.clipboard.writeText(portalUrl(token));
    toast.success("Lien copié");
  };

  const activeCount = stats?.actif ?? 0;
  const suspendedCount = (stats as any)?.suspendu ?? 0;
  const expiredCount = stats?.expire ?? 0;

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Stats */}
      <div className="grid grid-cols-4 gap-4">
        <div className="glass-card p-5">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-green-500/10 flex items-center justify-center">
              <Shield className="w-5 h-5 text-green-400" />
            </div>
            <div>
              <p className="text-2xl font-bold text-white">{activeCount}</p>
              <p className="text-xs text-slate-500">Portails actifs</p>
            </div>
          </div>
        </div>
        <div className="glass-card p-5">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-blue-500/10 flex items-center justify-center">
              <MessageSquare className="w-5 h-5 text-blue-400" />
            </div>
            <div>
              <p className="text-2xl font-bold text-white">{stats?.total ?? 0}</p>
              <p className="text-xs text-slate-500">Portails total</p>
            </div>
          </div>
        </div>
        <div className="glass-card p-5">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-orange-500/10 flex items-center justify-center">
              <Bell className="w-5 h-5 text-orange-400" />
            </div>
            <div>
              <p className="text-2xl font-bold text-white">{suspendedCount}</p>
              <p className="text-xs text-slate-500">Suspendus</p>
            </div>
          </div>
        </div>
        <div className="glass-card p-5">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-purple-500/10 flex items-center justify-center">
              <Eye className="w-5 h-5 text-purple-400" />
            </div>
            <div>
              <p className="text-2xl font-bold text-white">{expiredCount}</p>
              <p className="text-xs text-slate-500">Portails expirés</p>
            </div>
          </div>
        </div>
      </div>

      {/* Portals List */}
      {isLoading ? (
        <LoadingSkeleton variant="table" count={5} />
      ) : (portals as any[]).length === 0 ? (
        <EmptyState
          icon={Shield}
          title="Aucun portail client"
          description="Créez un portail pour permettre à vos clients de suivre l'avancement de leurs projets."
          action={{ label: "Créer un portail", onClick: () => setShowCreateModal(true), icon: Plus }}
        />
      ) : (
        <div className="glass-card overflow-hidden">
          <div className="flex items-center justify-between p-6 border-b border-dashboard-border">
            <h3 className="text-sm font-semibold text-white">Portails clients</h3>
            <button className="btn-primary text-xs" onClick={() => setShowCreateModal(true)}>
              <Plus className="w-4 h-4" />
              Créer un portail
            </button>
          </div>
          <table className="w-full">
            <thead>
              <tr className="border-b border-dashboard-border">
                <th className="text-left px-6 py-3 text-xs font-semibold text-slate-500 uppercase">Client / Projet</th>
                <th className="text-left px-6 py-3 text-xs font-semibold text-slate-500 uppercase">Statut</th>
                <th className="text-left px-6 py-3 text-xs font-semibold text-slate-500 uppercase">Lien</th>
                <th className="text-left px-6 py-3 text-xs font-semibold text-slate-500 uppercase">Créé</th>
                <th className="px-6 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {(portals as any[]).map((portal: any) => {
                const config = statusConfig[portal.status] || { label: portal.status, class: "badge-blue" };
                const clientName = portal.client
                  ? `${portal.client.first_name} ${portal.client.last_name}`
                  : "—";
                const clientEmail = portal.client?.email || null;
                return (
                  <tr
                    key={portal.id}
                    className="table-row group cursor-pointer"
                    onClick={() => setSelectedPortalId(portal.id)}
                  >
                    <td className="px-6 py-4">
                      <p className="text-sm font-medium text-white">{clientName}</p>
                      <p className="text-xs text-slate-500">{portal.project?.name || "—"}</p>
                    </td>
                    <td className="px-6 py-4">
                      <span className={config.class}>{config.label}</span>
                    </td>
                    <td className="px-6 py-4">
                      <span className="text-xs text-slate-500 font-mono">
                        /portal/{portal.access_token?.substring(0, 8)}...
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <span className="text-xs text-slate-500">
                        {portal.created_at ? formatRelativeTime(portal.created_at) : "—"}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button
                          className="p-1.5 rounded-lg hover:bg-dashboard-card text-slate-400 hover:text-white"
                          title="Copier le lien"
                          onClick={(e) => { e.stopPropagation(); copyLink(portal.access_token); }}
                        >
                          <Copy className="w-4 h-4" />
                        </button>
                        <button
                          className="p-1.5 rounded-lg hover:bg-dashboard-card text-slate-400 hover:text-white"
                          title="Ouvrir"
                          onClick={(e) => { e.stopPropagation(); window.open(`/portal/${portal.access_token}`, "_blank"); }}
                        >
                          <ExternalLink className="w-4 h-4" />
                        </button>
                        <button
                          className="p-1.5 rounded-lg hover:bg-dashboard-card text-slate-400 hover:text-white"
                          title="Envoyer le lien"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (!clientEmail) {
                              toast.error("Email client manquant");
                              return;
                            }
                            const subject = encodeURIComponent("Votre portail BuildFlow");
                            const body = encodeURIComponent(
                              `Bonjour ${clientName},\n\nVoici votre lien d'accès au portail BuildFlow:\n${portalUrl(portal.access_token)}\n\nBonne journée.`
                            );
                            window.open(`mailto:${clientEmail}?subject=${subject}&body=${body}`);
                          }}
                        >
                          <Send className="w-4 h-4" />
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

      {/* Create Portal Modal */}
      <Modal isOpen={showCreateModal} onClose={() => setShowCreateModal(false)} title="Créer un portail client" size="md">
        <div className="p-6 space-y-4">
          <div>
            <label className="text-xs font-medium text-slate-400 mb-1.5 block">Client *</label>
            {loadingClients ? (
              <div className="h-10 rounded-xl bg-dashboard-card border border-dashboard-border animate-pulse" />
            ) : (
              <select
                className="input-field w-full"
                value={createForm.client_id}
                onChange={(e) => setCreateForm((p) => ({ ...p, client_id: e.target.value, project_id: "" }))}
              >
                <option value="">Sélectionner…</option>
                {clients.map((c: any) => (
                  <option key={c.id} value={c.id}>
                    {c.first_name} {c.last_name}{c.company_name ? ` (${c.company_name})` : ""}
                  </option>
                ))}
              </select>
            )}
          </div>
          <div>
            <label className="text-xs font-medium text-slate-400 mb-1.5 block">Projet (optionnel)</label>
            {loadingProjects ? (
              <div className="h-10 rounded-xl bg-dashboard-card border border-dashboard-border animate-pulse" />
            ) : (
              <select
                className="input-field w-full"
                value={createForm.project_id}
                onChange={(e) => setCreateForm((p) => ({ ...p, project_id: e.target.value }))}
                disabled={!createForm.client_id}
              >
                <option value="">Aucun (portail global)</option>
                {projectsForClient.map((p: any) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            )}
            {!createForm.client_id && (
              <p className="text-[10px] text-slate-600 mt-1">Sélectionnez d’abord un client.</p>
            )}
          </div>

          <div>
            <p className="text-[10px] font-semibold text-slate-600 uppercase tracking-wider mb-2">Options visibles</p>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  ["show_progress", "Progression"],
                  ["show_budget", "Budget / Factures"],
                  ["show_documents", "Documents"],
                  ["show_photos", "Photos"],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="flex items-center gap-2 text-xs text-slate-400">
                  <input
                    type="checkbox"
                    className="w-4 h-4 rounded border-slate-600 bg-dashboard-card text-accent-blue focus:ring-accent-blue"
                    checked={(createForm.settings as any)[key]}
                    onChange={(e) =>
                      setCreateForm((p) => ({ ...p, settings: { ...(p.settings as any), [key]: e.target.checked } }))
                    }
                  />
                  {label}
                </label>
              ))}
            </div>
          </div>

          <div>
            <label className="text-xs font-medium text-slate-400 mb-1.5 block">Statut</label>
            <select
              className="input-field w-full"
              value={createForm.status}
              onChange={(e) => setCreateForm((p) => ({ ...p, status: e.target.value }))}
            >
              <option value="actif">Actif</option>
              <option value="suspendu">Suspendu</option>
              <option value="expire">Expiré</option>
            </select>
          </div>
          <div className="flex justify-end gap-3">
            <button className="btn-secondary" onClick={() => setShowCreateModal(false)}>Annuler</button>
            <button
              className="btn-primary"
              onClick={handleCreate}
              disabled={!createForm.client_id || createPortal.isPending}
            >
              {createPortal.isPending ? <><Loader2 className="w-4 h-4 animate-spin" /> Création...</> : "Créer le portail"}
            </button>
          </div>
        </div>
      </Modal>

      {/* Portal detail modal */}
      <Modal
        isOpen={!!selectedPortalId}
        onClose={() => setSelectedPortalId(null)}
        title="Portail client"
        subtitle="Paramètres, messages et accès"
        size="xl"
      >
        <div className="p-6 space-y-6">
          {loadingDetail ? (
            <LoadingSkeleton variant="card" count={3} />
          ) : !portalDetail ? (
            <div className="text-center text-slate-500 py-10">Portail introuvable</div>
          ) : (
            <>
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-white truncate">
                    {(portalDetail as any).client
                      ? `${(portalDetail as any).client.first_name} ${(portalDetail as any).client.last_name}`
                      : "Client"}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5 truncate">
                    {(portalDetail as any).project?.name || "Tous projets"} • /portal/{String((portalDetail as any).access_token || "").slice(0, 8)}...
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <button
                      className="btn-secondary text-xs"
                      onClick={() => copyLink((portalDetail as any).access_token)}
                    >
                      <Copy className="w-4 h-4" /> Copier le lien
                    </button>
                    <button
                      className="btn-secondary text-xs"
                      onClick={() => window.open(`/portal/${(portalDetail as any).access_token}`, "_blank")}
                    >
                      <ExternalLink className="w-4 h-4" /> Ouvrir
                    </button>
                  </div>
                </div>

                {detailForm ? (
                  <div className="w-full max-w-sm space-y-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-400 mb-1.5">Statut</label>
                      <select
                        className="input-field w-full"
                        value={detailForm.status}
                        onChange={(e) => setDetailForm((p) => (p ? { ...p, status: e.target.value } : p))}
                      >
                        <option value="actif">Actif</option>
                        <option value="suspendu">Suspendu</option>
                        <option value="expire">Expiré</option>
                      </select>
                    </div>
                    <div className="rounded-xl border border-dashboard-border bg-dashboard-card p-3">
                      <p className="text-[10px] font-semibold text-slate-600 uppercase tracking-wider mb-2">
                        Options
                      </p>
                      <div className="grid grid-cols-2 gap-2">
                        {(
                          [
                            ["show_progress", "Progression"],
                            ["show_budget", "Budget / Factures"],
                            ["show_documents", "Documents"],
                            ["show_photos", "Photos"],
                          ] as const
                        ).map(([key, label]) => (
                          <label key={key} className="flex items-center gap-2 text-xs text-slate-400">
                            <input
                              type="checkbox"
                              className="w-4 h-4 rounded border-slate-600 bg-dashboard-card text-accent-blue focus:ring-accent-blue"
                              checked={(detailForm.settings as any)[key]}
                              onChange={(e) =>
                                setDetailForm((p) =>
                                  p ? { ...p, settings: { ...(p.settings as any), [key]: e.target.checked } } : p
                                )
                              }
                            />
                            {label}
                          </label>
                        ))}
                      </div>
                    </div>
                    <button
                      className={clsx("btn-primary w-full text-xs", updatePortal.isPending && "opacity-80")}
                      disabled={updatePortal.isPending}
                      onClick={async () => {
                        if (!selectedPortalId || !detailForm) return;
                        try {
                          await updatePortal.mutateAsync({
                            id: selectedPortalId,
                            data: {
                              status: detailForm.status,
                              settings: detailForm.settings,
                            },
                          });
                          toast.success("Mis à jour");
                        } catch (e: any) {
                          toast.error(e?.message || "Erreur");
                        }
                      }}
                    >
                      {updatePortal.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                      Enregistrer
                    </button>
                  </div>
                ) : null}
              </div>

              <div className="glass-card p-5">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-white">Messages</h3>
                    <p className="text-xs text-slate-500 mt-0.5">Questions client et réponses équipe</p>
                  </div>
                </div>

                {loadingMessages ? (
                  <div className="py-10 text-center text-slate-500">
                    <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2" />
                    <p className="text-sm">Chargement…</p>
                  </div>
                ) : (portalMessages as any[]).length === 0 ? (
                  <p className="text-xs text-slate-500 mt-3">Aucun message pour le moment.</p>
                ) : (
                  <div className="mt-4 space-y-2 max-h-[320px] overflow-auto pr-1">
                    {(portalMessages as any[]).map((m: any) => {
                      const isTeam = m.sender_type === "team";
                      return (
                        <div
                          key={m.id}
                          className={clsx(
                            "flex",
                            isTeam ? "justify-end" : "justify-start"
                          )}
                        >
                          <div
                            className={clsx(
                              "max-w-[80%] rounded-xl border px-3 py-2",
                              isTeam
                                ? "bg-accent-blue/10 border-accent-blue/20"
                                : "bg-dashboard-card border-dashboard-border"
                            )}
                          >
                            <p className="text-[11px] text-slate-500">
                              {(m.sender_name || (isTeam ? "Équipe" : "Client")) + " • " + formatRelativeTime(m.created_at)}
                            </p>
                            <p className="text-sm text-slate-200 mt-1 whitespace-pre-wrap">{m.content}</p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="mt-4 flex items-end gap-2">
                  <textarea
                    className="input-field w-full resize-none"
                    rows={2}
                    value={reply}
                    onChange={(e) => setReply(e.target.value)}
                    placeholder="Répondre au client…"
                  />
                  <button
                    className="btn-primary text-sm"
                    disabled={!reply.trim() || addPortalMessage.isPending || !selectedPortalId}
                    onClick={async () => {
                      if (!selectedPortalId) return;
                      try {
                        await addPortalMessage.mutateAsync({
                          portal_id: selectedPortalId,
                          sender_type: "team",
                          sender_name: fullName || "Équipe",
                          content: reply.trim(),
                        });
                        setReply("");
                      } catch (e: any) {
                        toast.error(e?.message || "Erreur envoi");
                      }
                    }}
                    title="Envoyer"
                  >
                    {addPortalMessage.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </Modal>
    </div>
  );
}
