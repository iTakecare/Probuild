"use client";

import React, { useState } from "react";
import {
  Shield,
  Eye,
  MessageSquare,
  FileText,
  Camera,
  Send,
  CheckCircle2,
  Plus,
  Copy,
  ExternalLink,
  Bell,
  Loader2,
} from "lucide-react";
import { clsx } from "clsx";
import { usePortals, usePortalStats, useCreatePortal } from "@/lib/hooks/usePortals";
import { useAuth } from "@/lib/hooks/useAuth";
import { formatRelativeTime } from "@/lib/utils/format";
import LoadingSkeleton from "@/components/ui/LoadingSkeleton";
import EmptyState from "@/components/ui/EmptyState";
import Modal from "@/components/ui/Modal";

const statusConfig: Record<string, { label: string; class: string }> = {
  actif: { label: "Actif", class: "badge-green" },
  inactif: { label: "Inactif", class: "badge-orange" },
  expire: { label: "Expiré", class: "badge-red" },
};

export default function PortailClientPage() {
  const { companyId } = useAuth();
  const { data: portals = [], isLoading } = usePortals();
  const { data: stats } = usePortalStats();
  const createPortal = useCreatePortal();
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newClientId, setNewClientId] = useState("");
  const [newProjectId, setNewProjectId] = useState("");

  const handleCreate = () => {
    if (!newClientId || !companyId) return;
    createPortal.mutate(
      {
        company_id: companyId,
        client_id: newClientId,
        project_id: newProjectId || undefined,
        status: "actif",
      },
      {
        onSuccess: () => {
          setNewClientId("");
          setNewProjectId("");
          setShowCreateModal(false);
        },
      }
    );
  };

  const copyLink = (token: string) => {
    navigator.clipboard.writeText(`${window.location.origin}/portal/${token}`);
  };

  const activeCount = stats?.actif ?? 0;
  const totalMessages = 0; // Would need aggregation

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
              <p className="text-2xl font-bold text-white">{stats?.inactif ?? 0}</p>
              <p className="text-xs text-slate-500">Portails inactifs</p>
            </div>
          </div>
        </div>
        <div className="glass-card p-5">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-purple-500/10 flex items-center justify-center">
              <Eye className="w-5 h-5 text-purple-400" />
            </div>
            <div>
              <p className="text-2xl font-bold text-white">{stats?.expire ?? 0}</p>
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
                return (
                  <tr key={portal.id} className="table-row group cursor-pointer">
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
                          onClick={(e) => e.stopPropagation()}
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
            <label className="text-xs font-medium text-slate-400 mb-1.5 block">ID Client *</label>
            <input
              type="text"
              className="input-field"
              value={newClientId}
              onChange={(e) => setNewClientId(e.target.value)}
              placeholder="UUID du client"
            />
            <p className="text-[10px] text-slate-600 mt-1">Sélectionnez un client depuis le CRM</p>
          </div>
          <div>
            <label className="text-xs font-medium text-slate-400 mb-1.5 block">ID Projet (optionnel)</label>
            <input
              type="text"
              className="input-field"
              value={newProjectId}
              onChange={(e) => setNewProjectId(e.target.value)}
              placeholder="UUID du projet"
            />
          </div>
          <div className="flex justify-end gap-3">
            <button className="btn-secondary" onClick={() => setShowCreateModal(false)}>Annuler</button>
            <button
              className="btn-primary"
              onClick={handleCreate}
              disabled={!newClientId || createPortal.isPending}
            >
              {createPortal.isPending ? <><Loader2 className="w-4 h-4 animate-spin" /> Création...</> : "Créer le portail"}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
