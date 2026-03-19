"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  HardHat,
  Shield,
  ExternalLink,
  Copy,
  Mail,
  Send,
  Eye,
  CheckCircle2,
  FileText,
  XCircle,
  Loader2,
  Plus,
} from "lucide-react";
import toast from "react-hot-toast";
import { clsx } from "clsx";
import LoadingSkeleton from "@/components/ui/LoadingSkeleton";
import EmptyState from "@/components/ui/EmptyState";
import Pagination from "@/components/ui/Pagination";
import { useProjects } from "@/lib/hooks/useChantiers";
import { useSubcontractorInvitations, useUpdateSubcontractorInvitation } from "@/lib/hooks/useSubcontractorInvitations";
import { formatDate, formatRelativeTime } from "@/lib/utils/format";

const invStatusCfg: Record<string, { label: string; class: string }> = {
  draft: { label: "Brouillon", class: "badge-purple" },
  invited: { label: "Envoyée", class: "badge-blue" },
  viewed: { label: "Vue", class: "badge-orange" },
  responded: { label: "Répondue", class: "badge-green" },
  declined: { label: "Refusée", class: "badge-red" },
  expired: { label: "Expirée", class: "badge-red" },
};

function origin() {
  if (typeof window === "undefined") return "";
  return window.location.origin;
}

export default function PortailSousTraitantPage() {
  const { data: projectsData, isLoading: loadingProjects } = useProjects({ limit: 200 });
  const projects = projectsData?.data || [];

  const [projectId, setProjectId] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);

  const { data: invitationsData, isLoading } = useSubcontractorInvitations({
    project_id: projectId || undefined,
    status: status || undefined,
    page,
    limit: 15,
  });
  const updateInv = useUpdateSubcontractorInvitation();

  const invitations = invitationsData?.data || [];
  const totalPages = invitationsData?.totalPages || 1;
  const totalCount = invitationsData?.count || 0;

  const stats = useMemo(() => {
    const s = {
      total: invitations.length,
      draft: 0,
      invited: 0,
      viewed: 0,
      responded: 0,
      declined: 0,
      expired: 0,
    };
    invitations.forEach((i: any) => {
      const k = String(i.status || "");
      (s as any)[k] = ((s as any)[k] || 0) + 1;
    });
    return s;
  }, [invitations]);

  const copyLink = async (token: string) => {
    try {
      await navigator.clipboard.writeText(`${origin()}/portal/st/${token}`);
      toast.success("Lien copié");
    } catch {
      toast.error("Impossible de copier");
    }
  };

  const resend = async (invId: string) => {
    try {
      await updateInv.mutateAsync({
        id: invId,
        data: { status: "invited", sent_at: new Date().toISOString() },
      });
      toast.success("Invitation marquée comme envoyée");
    } catch (e: any) {
      toast.error(e?.message || "Erreur");
    }
  };

  const expire = async (invId: string) => {
    if (!confirm("Marquer cette invitation comme expirée ?")) return;
    try {
      await updateInv.mutateAsync({
        id: invId,
        data: { status: "expired" },
      });
      toast.success("Invitation expirée");
    } catch (e: any) {
      toast.error(e?.message || "Erreur");
    }
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      <div className="glass-card p-6">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-xl bg-accent-blue/10 flex items-center justify-center">
            <HardHat className="w-5 h-5 text-accent-blue" />
          </div>
          <div className="flex-1">
            <h2 className="text-sm font-semibold text-white">Portail Sous-traitant</h2>
            <p className="text-xs text-slate-400 mt-1 max-w-3xl">
              Suivi des invitations (tokens), accès sécurisé et dépôt de devis. Les consultations se créent dans le module{" "}
              <span className="text-slate-200 font-semibold">Sous-traitants</span>.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link className="btn-secondary text-sm" href="/sous-traitants">
              Gérer les consultations
            </Link>
            <Link className="btn-primary text-sm" href="/sous-traitants">
              <Plus className="w-4 h-4" /> Nouvelle consultation
            </Link>
          </div>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-6 gap-3">
        {(
          [
            ["Invitations", stats.total, Shield, "bg-slate-500/10 text-slate-300"],
            ["Envoyées", stats.invited, Send, "bg-blue-500/10 text-blue-300"],
            ["Vues", stats.viewed, Eye, "bg-orange-500/10 text-orange-300"],
            ["Réponses", stats.responded, CheckCircle2, "bg-green-500/10 text-green-300"],
            ["Brouillons", stats.draft, FileText, "bg-purple-500/10 text-purple-300"],
            ["Expirées", stats.expired, XCircle, "bg-red-500/10 text-red-300"],
          ] as const
        ).map(([label, value, Icon, badge]) => (
          <div key={label} className="glass-card p-4">
            <div className="flex items-center gap-3">
              <div className={clsx("w-10 h-10 rounded-xl flex items-center justify-center", badge)}>
                <Icon className="w-5 h-5" />
              </div>
              <div>
                <p className="text-lg font-bold text-white">{value}</p>
                <p className="text-[11px] text-slate-500">{label}</p>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="glass-card p-6">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-end">
          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-slate-400 mb-1.5">Chantier</label>
            {loadingProjects ? (
              <div className="h-10 rounded-xl bg-dashboard-card border border-dashboard-border animate-pulse" />
            ) : (
              <select
                value={projectId}
                onChange={(e) => {
                  setProjectId(e.target.value);
                  setPage(1);
                }}
                className="input-field w-full"
              >
                <option value="">Tous les chantiers</option>
                {projects.map((p: any) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            )}
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">Statut</label>
            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
              className="input-field w-full"
            >
              <option value="">Tous</option>
              <option value="draft">Brouillon</option>
              <option value="invited">Envoyée</option>
              <option value="viewed">Vue</option>
              <option value="responded">Répondue</option>
              <option value="declined">Refusée</option>
              <option value="expired">Expirée</option>
            </select>
          </div>
        </div>

        <p className="text-xs text-slate-600 mt-3">
          Accès public: <span className="font-mono">/portal/st/&lt;token&gt;</span>
        </p>
      </div>

      {/* Table */}
      {isLoading ? (
        <LoadingSkeleton variant="table" count={8} />
      ) : invitations.length === 0 ? (
        <EmptyState
          icon={HardHat}
          title="Aucune invitation"
          description="Créez une consultation et envoyez des invitations pour générer des liens sous-traitants."
          action={{ label: "Ouvrir Sous-traitants", onClick: () => (window.location.href = "/sous-traitants"), icon: ExternalLink }}
        />
      ) : (
        <>
          <div className="glass-card overflow-hidden">
            <table className="w-full">
              <thead>
                <tr className="border-b border-dashboard-border">
                  <th className="text-left px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    Consultation / Lot
                  </th>
                  <th className="text-left px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    Sous-traitant
                  </th>
                  <th className="text-left px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    Statut
                  </th>
                  <th className="text-left px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    Échéance
                  </th>
                  <th className="text-left px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    Dernière visite
                  </th>
                  <th className="px-6 py-4" />
                </tr>
              </thead>
              <tbody>
                {invitations.map((inv: any) => {
                  const cfg = invStatusCfg[inv.status] || { label: inv.status, class: "badge-blue" };
                  const token = inv.access_token as string;
                  const supplier = inv.supplier;
                  const consult = inv.consultation;
                  return (
                    <tr key={inv.id} className="table-row group">
                      <td className="px-6 py-4">
                        <p className="text-sm font-semibold text-white">{consult?.title || "Consultation"}</p>
                        <p className="text-xs text-slate-600 mt-0.5">
                          {consult?.project?.name || "—"} • {consult?.lot?.name || "—"}
                        </p>
                      </td>
                      <td className="px-6 py-4">
                        <p className="text-sm text-slate-300">{supplier?.name || "—"}</p>
                        <p className="text-[11px] text-slate-600">{supplier?.email || supplier?.phone || ""}</p>
                      </td>
                      <td className="px-6 py-4">
                        <span className={cfg.class}>{cfg.label}</span>
                        <p className="text-[11px] text-slate-600 font-mono mt-1">
                          /portal/st/{String(token || "").slice(0, 8)}...
                        </p>
                      </td>
                      <td className="px-6 py-4">
                        <span className="text-xs text-slate-500">
                          {consult?.due_date ? formatDate(consult.due_date) : "—"}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <span className="text-xs text-slate-500">
                          {inv.last_visited_at ? formatRelativeTime(inv.last_visited_at) : "—"}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                          {supplier?.email ? (
                            <a
                              className="p-1.5 rounded-lg hover:bg-dashboard-card text-slate-400 hover:text-white"
                              href={`mailto:${supplier.email}`}
                              title="Email"
                            >
                              <Mail className="w-4 h-4" />
                            </a>
                          ) : null}
                          <button
                            className="p-1.5 rounded-lg hover:bg-dashboard-card text-slate-400 hover:text-white"
                            onClick={() => void copyLink(token)}
                            title="Copier le lien"
                          >
                            <Copy className="w-4 h-4" />
                          </button>
                          <button
                            className="p-1.5 rounded-lg hover:bg-dashboard-card text-slate-400 hover:text-white"
                            onClick={() => window.open(`/portal/st/${token}`, "_blank")}
                            title="Ouvrir"
                          >
                            <ExternalLink className="w-4 h-4" />
                          </button>
                          {inv.status === "draft" && (
                            <button
                              className="p-1.5 rounded-lg hover:bg-dashboard-card text-slate-400 hover:text-white"
                              onClick={() => void resend(inv.id)}
                              title="Marquer envoyée"
                              disabled={updateInv.isPending}
                            >
                              {updateInv.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                            </button>
                          )}
                          {inv.status !== "expired" && (
                            <button
                              className="p-1.5 rounded-lg hover:bg-dashboard-card text-slate-400 hover:text-red-400"
                              onClick={() => void expire(inv.id)}
                              title="Expirer"
                              disabled={updateInv.isPending}
                            >
                              <XCircle className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <Pagination page={page} totalPages={totalPages} totalCount={totalCount} onPageChange={setPage} />
          )}
        </>
      )}
    </div>
  );
}
