"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Globe,
  Eye,
  Paintbrush,
  Layout,
  ExternalLink,
  Settings,
  FileText,
  Users,
  TrendingUp,
  Plus,
  Trash2,
  Loader2,
} from "lucide-react";
import { clsx } from "clsx";
import { useQueryClient } from "@tanstack/react-query";
import { useWebsitePages, useWebsiteStats, useWebsiteLeads, useCreateWebsitePage, useDeleteWebsitePage } from "@/lib/hooks/useWebsite";
import { useAuth } from "@/lib/hooks/useAuth";
import { createClient } from "@/lib/supabase/client";
import { formatRelativeTime } from "@/lib/utils/format";
import LoadingSkeleton from "@/components/ui/LoadingSkeleton";
import EmptyState from "@/components/ui/EmptyState";
import Modal from "@/components/ui/Modal";

function splitLeadName(full: string) {
  const parts = String(full || "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { first_name: "Client", last_name: "Site" };
  if (parts.length === 1) return { first_name: parts[0], last_name: "Site" };
  return { first_name: parts[0], last_name: parts.slice(1).join(" ") };
}

export default function SiteInternetPage() {
  const { companyId, company } = useAuth();
  const router = useRouter();
  const queryClient = useQueryClient();
  const supabase = createClient();
  const { data: pages = [], isLoading } = useWebsitePages();
  const { data: stats } = useWebsiteStats();
  const { data: leads = [] } = useWebsiteLeads();
  const createPage = useCreateWebsitePage();
  const deletePage = useDeleteWebsitePage();

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newPageTitle, setNewPageTitle] = useState("");
  const [newPageSlug, setNewPageSlug] = useState("");

  const siteUrl = company?.name
    ? `${company.name.toLowerCase().replace(/\s+/g, "-")}.buildflow.be`
    : "votre-site.buildflow.be";

  const handleCreatePage = () => {
    if (!newPageTitle.trim() || !companyId) return;
    const slug = newPageSlug.trim() || newPageTitle.toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "");
    createPage.mutate(
      { company_id: companyId, title: newPageTitle, slug, status: "brouillon" },
      {
        onSuccess: () => {
          setNewPageTitle("");
          setNewPageSlug("");
          setShowCreateModal(false);
        },
      }
    );
  };

  const publishedCount = (pages as any[]).filter((p: any) => p.status === "publiee").length;
  const previewPage = (pages as any[]).find((p: any) => p.status === "publiee") || (pages as any[])[0] || null;

  const siteStats = [
    { label: "Pages publiées", value: String(publishedCount), icon: FileText, color: "text-blue-400 bg-blue-500/10" },
    { label: "Pages total", value: String(stats?.totalPages ?? pages.length), icon: Layout, color: "text-green-400 bg-green-500/10" },
    { label: "Demandes de contact", value: String(stats?.totalLeads ?? leads.length), icon: Users, color: "text-purple-400 bg-purple-500/10" },
    { label: "Taux de conversion", value: leads.length > 0 ? `${((leads.length / Math.max(1, publishedCount)) * 10).toFixed(1)}%` : "—", icon: TrendingUp, color: "text-orange-400 bg-orange-500/10" },
  ];

  const updateLeadStatus = async (leadId: string, status: string, converted_client_id?: string | null) => {
    if (!companyId) return;
    const { error } = await supabase
      .from("website_leads")
      .update({ status, ...(converted_client_id !== undefined ? { converted_client_id } : {}) })
      .eq("id", leadId)
      .eq("company_id", companyId);
    if (error) throw error;
    queryClient.invalidateQueries({ queryKey: ["website", "leads", companyId] });
  };

  const convertLeadToClient = async (lead: any) => {
    if (!companyId) return;
    if (!confirm("Convertir ce lead en client CRM ?")) return;

    const { first_name, last_name } = splitLeadName(lead.name);
    const notes = [
      "Lead site web (BuildFlow).",
      lead.source_page ? `Source: ${lead.source_page}` : null,
      lead.message ? `Message:\n${lead.message}` : null,
    ]
      .filter(Boolean)
      .join("\n\n");

    const { data: client, error: clientError } = await supabase
      .from("clients")
      .insert({
        company_id: companyId,
        first_name,
        last_name,
        email: lead.email || null,
        phone: lead.phone || null,
        status: "prospect",
        pipeline_stage: "nouveau",
        source: "site_web",
        notes,
      })
      .select("id")
      .single();

    if (clientError || !client) throw clientError || new Error("Client creation failed");

    await updateLeadStatus(lead.id, "converti", client.id);
    router.push(`/crm/${client.id}`);
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Site Preview */}
      <div className="glass-card p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-sm font-semibold text-white">Votre site internet</h3>
            <p className="text-xs text-slate-500 mt-0.5">{siteUrl}</p>
          </div>
          <div className="flex items-center gap-3">
            <button className="btn-secondary">
              <Paintbrush className="w-4 h-4" />
              Personnaliser
            </button>
            <button
              className="btn-primary"
              disabled={!previewPage || !companyId}
              onClick={() => {
                if (!previewPage || !companyId) return;
                window.open(`/site/${companyId}/${previewPage.slug}`, "_blank");
              }}
            >
              <ExternalLink className="w-4 h-4" />
              Voir le site
            </button>
          </div>
        </div>
        <div className="bg-dashboard-bg rounded-xl border border-dashboard-border overflow-hidden">
          <div className="h-8 bg-sidebar-bg flex items-center px-3 gap-2 border-b border-dashboard-border">
            <div className="flex gap-1.5">
              <div className="w-3 h-3 rounded-full bg-red-500/60" />
              <div className="w-3 h-3 rounded-full bg-yellow-500/60" />
              <div className="w-3 h-3 rounded-full bg-green-500/60" />
            </div>
            <div className="flex-1 mx-8">
              <div className="bg-dashboard-card rounded-md px-3 py-1 text-[10px] text-slate-500 text-center">
                {siteUrl}
              </div>
            </div>
          </div>
          <div className="h-48 flex items-center justify-center bg-gradient-to-br from-dashboard-card to-dashboard-bg">
            <div className="text-center">
              <Globe className="w-12 h-12 text-accent-blue/30 mx-auto mb-3" />
              <p className="text-sm text-slate-400">Aperçu de votre site</p>
              <p className="text-xs text-slate-600 mt-1">Cliquez pour personnaliser</p>
            </div>
          </div>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-4 gap-4">
        {siteStats.map((stat) => (
          <div key={stat.label} className="glass-card p-4">
            <div className="flex items-center gap-3">
              <div className={clsx("w-10 h-10 rounded-xl flex items-center justify-center", stat.color)}>
                <stat.icon className="w-5 h-5" />
              </div>
              <div>
                <p className="text-xl font-bold text-white">{stat.value}</p>
                <p className="text-xs text-slate-500">{stat.label}</p>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Pages */}
      {isLoading ? (
        <LoadingSkeleton variant="table" count={5} />
      ) : (pages as any[]).length === 0 ? (
        <EmptyState
          icon={Globe}
          title="Aucune page"
          description="Créez votre première page pour commencer votre site internet."
          action={{ label: "Créer une page", onClick: () => setShowCreateModal(true), icon: Plus }}
        />
      ) : (
        <div className="glass-card overflow-hidden">
          <div className="flex items-center justify-between p-6 border-b border-dashboard-border">
            <h3 className="text-sm font-semibold text-white">Pages du site</h3>
            <button className="btn-secondary text-xs" onClick={() => setShowCreateModal(true)}>
              <Layout className="w-4 h-4" />
              Ajouter une page
            </button>
          </div>
          <table className="w-full">
            <thead>
              <tr className="border-b border-dashboard-border">
                <th className="text-left px-6 py-3 text-xs font-semibold text-slate-500 uppercase">Page</th>
                <th className="text-left px-6 py-3 text-xs font-semibold text-slate-500 uppercase">Slug</th>
                <th className="text-left px-6 py-3 text-xs font-semibold text-slate-500 uppercase">Statut</th>
                <th className="text-left px-6 py-3 text-xs font-semibold text-slate-500 uppercase">Dernière modification</th>
                <th className="px-6 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {(pages as any[]).map((page: any) => (
                <tr
                  key={page.id}
                  className="table-row group cursor-pointer"
                  onClick={() => router.push(`/site-editor/${page.id}`)}
                >
                  <td className="px-6 py-3">
                    <span className="text-sm font-medium text-white group-hover:text-accent-blue transition-colors">
                      {page.title}
                    </span>
                  </td>
                  <td className="px-6 py-3">
                    <span className="text-xs text-slate-500 font-mono">/{page.slug}</span>
                  </td>
                  <td className="px-6 py-3">
                    <span className={page.status === "publiee" ? "badge-green" : "badge-orange"}>
                      {page.status === "publiee" ? "Publiée" : "Brouillon"}
                    </span>
                  </td>
                  <td className="px-6 py-3">
                    <span className="text-sm text-slate-500">
                      {page.updated_at ? formatRelativeTime(page.updated_at) : "—"}
                    </span>
                  </td>
                  <td className="px-6 py-3">
                    <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button
                        className="p-1.5 rounded-lg hover:bg-dashboard-card text-slate-400 hover:text-white"
                        title="Éditer"
                        onClick={(e) => {
                          e.stopPropagation();
                          router.push(`/site-editor/${page.id}`);
                        }}
                      >
                        <Settings className="w-4 h-4" />
                      </button>
                      {companyId && page.slug && (
                        <button
                          className="p-1.5 rounded-lg hover:bg-dashboard-card text-slate-400 hover:text-white"
                          title="Voir (public)"
                          onClick={(e) => {
                            e.stopPropagation();
                            window.open(`/site/${companyId}/${page.slug}`, "_blank");
                          }}
                        >
                          <ExternalLink className="w-4 h-4" />
                        </button>
                      )}
                      <button
                        className="p-1.5 rounded-lg hover:bg-dashboard-card text-slate-400 hover:text-red-400"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (confirm("Supprimer cette page ?")) deletePage.mutate(page.id);
                        }}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Leads */}
      <div className="glass-card overflow-hidden">
        <div className="flex items-center justify-between p-6 border-b border-dashboard-border">
          <div>
            <h3 className="text-sm font-semibold text-white">Demandes de contact</h3>
            <p className="text-xs text-slate-500 mt-0.5">{(leads as any[]).length} lead(s) récents</p>
          </div>
        </div>

        {(leads as any[]).length === 0 ? (
          <div className="p-10 text-center text-slate-500">
            <Users className="w-10 h-10 mx-auto mb-3 opacity-40" />
            <p className="text-sm">Aucune demande de contact</p>
            <p className="text-xs mt-1">Les messages du formulaire public apparaîtront ici.</p>
          </div>
        ) : (
          <table className="w-full">
            <thead>
              <tr className="border-b border-dashboard-border">
                <th className="text-left px-6 py-4 text-xs font-semibold text-slate-500 uppercase">Contact</th>
                <th className="text-left px-6 py-4 text-xs font-semibold text-slate-500 uppercase">Message</th>
                <th className="text-left px-6 py-4 text-xs font-semibold text-slate-500 uppercase">Statut</th>
                <th className="text-left px-6 py-4 text-xs font-semibold text-slate-500 uppercase">Page</th>
                <th className="px-6 py-4"></th>
              </tr>
            </thead>
            <tbody>
              {(leads as any[]).map((lead: any) => (
                <tr key={lead.id} className="table-row group">
                  <td className="px-6 py-4">
                    <p className="text-sm font-semibold text-white">{lead.name}</p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {(lead.email || "—")}{lead.phone ? ` • ${lead.phone}` : ""}
                    </p>
                  </td>
                  <td className="px-6 py-4">
                    <p className="text-sm text-slate-300 truncate max-w-[420px]">{lead.message || "—"}</p>
                    <p className="text-[11px] text-slate-600 mt-1">{lead.created_at ? formatRelativeTime(lead.created_at) : ""}</p>
                  </td>
                  <td className="px-6 py-4">
                    <span className={lead.status === "converti" ? "badge-green" : lead.status === "contacte" ? "badge-blue" : lead.status === "ignore" ? "badge-red" : "badge-orange"}>
                      {lead.status}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <span className="text-xs text-slate-500 font-mono truncate max-w-[220px] block">
                      {lead.source_page || "—"}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      {lead.status !== "converti" && (
                        <button
                          className="p-1.5 rounded-lg hover:bg-dashboard-card text-slate-400 hover:text-white"
                          title="Marquer comme contacté"
                          onClick={() => void updateLeadStatus(lead.id, "contacte")}
                        >
                          <TrendingUp className="w-4 h-4" />
                        </button>
                      )}
                      {lead.status !== "converti" && (
                        <button
                          className="p-1.5 rounded-lg hover:bg-dashboard-card text-slate-400 hover:text-white"
                          title="Convertir en client"
                          onClick={() => void convertLeadToClient(lead)}
                        >
                          <Users className="w-4 h-4" />
                        </button>
                      )}
                      {lead.status !== "ignore" && (
                        <button
                          className="p-1.5 rounded-lg hover:bg-dashboard-card text-slate-400 hover:text-red-400"
                          title="Ignorer"
                          onClick={() => void updateLeadStatus(lead.id, "ignore")}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Create Page Modal */}
      <Modal isOpen={showCreateModal} onClose={() => setShowCreateModal(false)} title="Nouvelle page" size="md">
        <div className="p-6 space-y-4">
          <div>
            <label className="text-xs font-medium text-slate-400 mb-1.5 block">Titre de la page</label>
            <input
              type="text"
              className="input-field"
              value={newPageTitle}
              onChange={(e) => setNewPageTitle(e.target.value)}
              placeholder="Page d'accueil"
            />
          </div>
          <div>
            <label className="text-xs font-medium text-slate-400 mb-1.5 block">Slug (URL)</label>
            <input
              type="text"
              className="input-field"
              value={newPageSlug}
              onChange={(e) => setNewPageSlug(e.target.value)}
              placeholder="accueil (auto-généré si vide)"
            />
          </div>
          <div className="flex justify-end gap-3">
            <button className="btn-secondary" onClick={() => setShowCreateModal(false)}>Annuler</button>
            <button
              className="btn-primary"
              onClick={handleCreatePage}
              disabled={!newPageTitle.trim() || createPage.isPending}
            >
              {createPage.isPending ? <><Loader2 className="w-4 h-4 animate-spin" /> Création...</> : "Créer"}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
