"use client";

import React, { useMemo, useState } from "react";
import {
  Copy,
  ExternalLink,
  Loader2,
  Plus,
  ShieldCheck,
  User,
  Mail,
  Building2,
} from "lucide-react";
import toast from "react-hot-toast";
import Modal from "@/components/ui/Modal";
import LoadingSkeleton from "@/components/ui/LoadingSkeleton";
import EmptyState from "@/components/ui/EmptyState";
import { useAuth } from "@/lib/hooks/useAuth";
import { useProjects } from "@/lib/hooks/useChantiers";
import {
  useArchitectPortals,
  useArchitectPortalStats,
  useCreateArchitectPortal,
} from "@/lib/hooks/useArchitectPortals";
import { formatRelativeTime } from "@/lib/utils/format";

const statusCfg: Record<string, { label: string; class: string }> = {
  actif: { label: "Actif", class: "badge-green" },
  suspendu: { label: "Suspendu", class: "badge-orange" },
  expire: { label: "Expire", class: "badge-red" },
};

function portalUrl(token: string) {
  if (typeof window === "undefined") return `/portal/architecte/${token}`;
  return `${window.location.origin}/portal/architecte/${token}`;
}

export default function PortailArchitectePage() {
  const { companyId } = useAuth();
  const { data: portals = [], isLoading } = useArchitectPortals();
  const { data: stats } = useArchitectPortalStats();
  const { data: projectsData, isLoading: loadingProjects } = useProjects({ limit: 200 });
  const createPortal = useCreateArchitectPortal();

  const projects = projectsData?.data || [];

  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({
    project_id: "",
    architect_name: "",
    email: "",
    status: "actif",
  });

  const selectedProject = useMemo(
    () => projects.find((p: any) => p.id === form.project_id) || null,
    [projects, form.project_id]
  );

  const openCreate = () => {
    setForm({ project_id: "", architect_name: "", email: "", status: "actif" });
    setShowCreate(true);
  };

  const onCreate = async () => {
    if (!companyId) return;
    try {
      await createPortal.mutateAsync({
        company_id: companyId,
        project_id: form.project_id || null,
        architect_name: form.architect_name.trim() || null,
        email: form.email.trim() || null,
        status: form.status,
      });
      toast.success("Portail cree");
      setShowCreate(false);
    } catch (e: any) {
      toast.error(e?.message || "Erreur lors de la creation");
    }
  };

  const copyLink = async (token: string) => {
    try {
      await navigator.clipboard.writeText(portalUrl(token));
      toast.success("Lien copie");
    } catch {
      toast.error("Impossible de copier");
    }
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Stats */}
      <div className="grid grid-cols-4 gap-4">
        <div className="glass-card p-5">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-green-500/10 flex items-center justify-center">
              <ShieldCheck className="w-5 h-5 text-green-400" />
            </div>
            <div>
              <p className="text-2xl font-bold text-white">{stats?.actif ?? 0}</p>
              <p className="text-xs text-slate-500">Portails actifs</p>
            </div>
          </div>
        </div>
        <div className="glass-card p-5">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-blue-500/10 flex items-center justify-center">
              <User className="w-5 h-5 text-blue-400" />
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
              <ShieldCheck className="w-5 h-5 text-orange-400" />
            </div>
            <div>
              <p className="text-2xl font-bold text-white">{stats?.suspendu ?? 0}</p>
              <p className="text-xs text-slate-500">Suspendus</p>
            </div>
          </div>
        </div>
        <div className="glass-card p-5">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-red-500/10 flex items-center justify-center">
              <ShieldCheck className="w-5 h-5 text-red-400" />
            </div>
            <div>
              <p className="text-2xl font-bold text-white">{stats?.expire ?? 0}</p>
              <p className="text-xs text-slate-500">Expires</p>
            </div>
          </div>
        </div>
      </div>

      {/* List */}
      {isLoading ? (
        <LoadingSkeleton variant="table" count={5} />
      ) : (portals as any[]).length === 0 ? (
        <EmptyState
          icon={ShieldCheck}
          title="Aucun portail architecte"
          description="Creez un portail pour permettre a l'architecte d'approuver les factures avant envoi / Peppol."
          action={{ label: "Creer un portail", onClick: openCreate, icon: Plus }}
        />
      ) : (
        <div className="glass-card overflow-hidden">
          <div className="flex items-center justify-between p-6 border-b border-dashboard-border">
            <h3 className="text-sm font-semibold text-white">Portails architecte</h3>
            <button className="btn-primary text-xs" onClick={openCreate}>
              <Plus className="w-4 h-4" />
              Creer un portail
            </button>
          </div>
          <table className="w-full">
            <thead>
              <tr className="border-b border-dashboard-border">
                <th className="text-left px-6 py-3 text-xs font-semibold text-slate-500 uppercase">Architecte</th>
                <th className="text-left px-6 py-3 text-xs font-semibold text-slate-500 uppercase">Projet</th>
                <th className="text-left px-6 py-3 text-xs font-semibold text-slate-500 uppercase">Statut</th>
                <th className="text-left px-6 py-3 text-xs font-semibold text-slate-500 uppercase">Lien</th>
                <th className="text-left px-6 py-3 text-xs font-semibold text-slate-500 uppercase">Derniere visite</th>
                <th className="px-6 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {(portals as any[]).map((p: any) => {
                const cfg = statusCfg[p.status] || { label: p.status, class: "badge-blue" };
                return (
                  <tr key={p.id} className="table-row group">
                    <td className="px-6 py-4">
                      <p className="text-sm font-medium text-white">{p.architect_name || "—"}</p>
                      <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                        <Mail className="w-3.5 h-3.5" />
                        {p.email || "—"}
                      </p>
                    </td>
                    <td className="px-6 py-4">
                      <p className="text-sm text-slate-300 flex items-center gap-1.5">
                        <Building2 className="w-3.5 h-3.5 text-slate-600" />
                        {p.project?.name || "Tous projets"}
                      </p>
                    </td>
                    <td className="px-6 py-4">
                      <span className={cfg.class}>{cfg.label}</span>
                    </td>
                    <td className="px-6 py-4">
                      <span className="text-xs text-slate-500 font-mono">
                        /portal/architecte/{String(p.access_token || "").slice(0, 8)}...
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <span className="text-xs text-slate-500">
                        {p.last_visited_at ? formatRelativeTime(p.last_visited_at) : "—"}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button
                          className="p-1.5 rounded-lg hover:bg-dashboard-card text-slate-400 hover:text-white"
                          title="Copier le lien"
                          onClick={() => void copyLink(p.access_token)}
                        >
                          <Copy className="w-4 h-4" />
                        </button>
                        <button
                          className="p-1.5 rounded-lg hover:bg-dashboard-card text-slate-400 hover:text-white"
                          title="Ouvrir"
                          onClick={() => window.open(`/portal/architecte/${p.access_token}`, "_blank")}
                        >
                          <ExternalLink className="w-4 h-4" />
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

      {/* Create modal */}
      <Modal isOpen={showCreate} onClose={() => setShowCreate(false)} title="Creer un portail architecte" size="md">
        <div className="p-6 space-y-4">
          <div>
            <label className="text-xs font-medium text-slate-400 mb-1.5 block">Projet (optionnel)</label>
            {loadingProjects ? (
              <div className="h-10 rounded-xl bg-dashboard-card border border-dashboard-border animate-pulse" />
            ) : (
              <select
                className="input-field w-full"
                value={form.project_id}
                onChange={(e) => setForm((p) => ({ ...p, project_id: e.target.value }))}
              >
                <option value="">Tous projets</option>
                {projects.map((p: any) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            )}
            {selectedProject ? (
              <p className="text-[10px] text-slate-600 mt-1">Le portail ne verra que les factures de ce projet.</p>
            ) : (
              <p className="text-[10px] text-slate-600 mt-1">Le portail pourra valider les factures assignees (tous projets).</p>
            )}
          </div>

          <div>
            <label className="text-xs font-medium text-slate-400 mb-1.5 block">Nom architecte (optionnel)</label>
            <input
              className="input-field w-full"
              value={form.architect_name}
              onChange={(e) => setForm((p) => ({ ...p, architect_name: e.target.value }))}
              placeholder="Ex: Atelier Dupont"
            />
          </div>

          <div>
            <label className="text-xs font-medium text-slate-400 mb-1.5 block">Email (optionnel)</label>
            <input
              type="email"
              className="input-field w-full"
              value={form.email}
              onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
              placeholder="architecte@..."
            />
          </div>

          <div>
            <label className="text-xs font-medium text-slate-400 mb-1.5 block">Statut</label>
            <select
              className="input-field w-full"
              value={form.status}
              onChange={(e) => setForm((p) => ({ ...p, status: e.target.value }))}
            >
              <option value="actif">Actif</option>
              <option value="suspendu">Suspendu</option>
              <option value="expire">Expire</option>
            </select>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button className="btn-secondary" onClick={() => setShowCreate(false)}>
              Annuler
            </button>
            <button className="btn-primary" onClick={() => void onCreate()} disabled={createPortal.isPending}>
              {createPortal.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" /> Creation...
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4" /> Creer
                </>
              )}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
