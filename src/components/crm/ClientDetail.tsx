"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Phone,
  Mail,
  MapPin,
  Calendar,
  Euro,
  Building2,
  Edit,
  FileText,
  MessageSquare,
  FolderOpen,
  Loader2,
} from "lucide-react";
import { clsx } from "clsx";
import { useClient, useClientInteractions, useAddInteraction } from "@/lib/hooks/useClients";
import { useAuth } from "@/lib/hooks/useAuth";
import { useDevisList } from "@/lib/hooks/useDevis";
import { useProjects } from "@/lib/hooks/useChantiers";
import { formatCurrency, formatDate, formatRelativeTime, getInitials, formatFullName } from "@/lib/utils/format";
import { CLIENT_STATUS_CONFIG, DEVIS_STATUS_CONFIG } from "@/lib/utils/constants";
import LoadingSkeleton from "@/components/ui/LoadingSkeleton";
import Modal from "@/components/ui/Modal";

interface ClientDetailProps {
  clientId: string;
}

export default function ClientDetail({ clientId }: ClientDetailProps) {
  const router = useRouter();
  const { companyId } = useAuth();
  const { data: client, isLoading } = useClient(clientId);
  const { data: interactions = [] } = useClientInteractions(clientId);
  const { data: devisData, isLoading: loadingDevis } = useDevisList({ client_id: clientId, limit: 50 });
  const { data: projectsData, isLoading: loadingProjects } = useProjects({ client_id: clientId, limit: 50 });
  const addInteraction = useAddInteraction();
  const [activeTab, setActiveTab] = useState("overview");
  const [showInteractionForm, setShowInteractionForm] = useState(false);
  const [interactionNote, setInteractionNote] = useState("");
  const [interactionType, setInteractionType] = useState("note");

  if (isLoading) {
    return <LoadingSkeleton variant="card" count={3} />;
  }

  if (!client) {
    return (
      <div className="glass-card p-8 text-center">
        <p className="text-sm text-slate-400">Client non trouvé</p>
        <button className="btn-primary mt-4" onClick={() => router.push("/crm")}>
          Retour au CRM
        </button>
      </div>
    );
  }

  const statusConfig = (CLIENT_STATUS_CONFIG as Record<string, { label: string; class: string; color: string }>)[client.status] || { label: client.status, class: "badge-blue", color: "#3b82f6" };
  const devisList = devisData?.data || [];
  const projectsList = projectsData?.data || [];

  const handleAddInteraction = () => {
    if (!interactionNote.trim()) return;
    addInteraction.mutate(
      {
        company_id: companyId!,
        client_id: clientId,
        type: interactionType,
        subject: interactionType,
        description: interactionNote,
      },
      {
        onSuccess: () => {
          setInteractionNote("");
          setShowInteractionForm(false);
        },
      }
    );
  };

  const tabs = [
    { id: "overview", label: "Vue d'ensemble" },
    { id: "interactions", label: "Interactions" },
    { id: "devis", label: "Devis" },
    { id: "projets", label: "Projets" },
  ];

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Back button + Header */}
      <div className="flex items-center gap-4">
        <button
          onClick={() => router.push("/crm")}
          className="p-2 rounded-xl bg-dashboard-card border border-dashboard-border hover:bg-dashboard-cardHover transition-all"
        >
          <ArrowLeft className="w-4 h-4 text-slate-400" />
        </button>
        <div className="flex-1">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-accent-blue/20 to-accent-purple/20 flex items-center justify-center text-lg font-bold text-accent-blue border border-accent-blue/10">
              {getInitials(client.first_name, client.last_name)}
            </div>
            <div>
              <h2 className="text-lg font-semibold text-white">
                {formatFullName(client.first_name, client.last_name)}
              </h2>
              <div className="flex items-center gap-2 mt-0.5">
                {client.company_name && (
                  <span className="text-xs text-slate-500">{client.company_name}</span>
                )}
                <span className={statusConfig.class}>{statusConfig.label}</span>
              </div>
            </div>
          </div>
        </div>
        <button className="btn-secondary" onClick={() => router.push(`/crm/${clientId}?edit=true`)}>
          <Edit className="w-4 h-4" />
          Modifier
        </button>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 p-1 bg-dashboard-card border border-dashboard-border rounded-xl w-fit">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={clsx(
              "px-4 py-2 rounded-lg text-xs font-medium transition-all",
              activeTab === tab.id
                ? "bg-accent-blue text-on-accent"
                : "text-slate-400 hover:text-white hover:bg-dashboard-cardHover"
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Content */}
      {activeTab === "overview" && (
        <div className="grid grid-cols-3 gap-6">
          {/* Contact Info */}
          <div className="glass-card p-6 col-span-2 space-y-4">
            <h3 className="text-sm font-semibold text-white mb-4">Informations de contact</h3>
            <div className="grid grid-cols-2 gap-4">
              {client.email && (
                <div className="flex items-center gap-3">
                  <Mail className="w-4 h-4 text-slate-500" />
                  <div>
                    <p className="text-[10px] text-slate-600">Email</p>
                    <a href={`mailto:${client.email}`} className="text-sm text-accent-blue hover:underline">
                      {client.email}
                    </a>
                  </div>
                </div>
              )}
              {client.phone && (
                <div className="flex items-center gap-3">
                  <Phone className="w-4 h-4 text-slate-500" />
                  <div>
                    <p className="text-[10px] text-slate-600">Téléphone</p>
                    <a href={`tel:${client.phone}`} className="text-sm text-white">{client.phone}</a>
                  </div>
                </div>
              )}
              {client.mobile && (
                <div className="flex items-center gap-3">
                  <Phone className="w-4 h-4 text-slate-500" />
                  <div>
                    <p className="text-[10px] text-slate-600">Mobile</p>
                    <a href={`tel:${client.mobile}`} className="text-sm text-white">{client.mobile}</a>
                  </div>
                </div>
              )}
              {(client.address || client.city) && (
                <div className="flex items-center gap-3">
                  <MapPin className="w-4 h-4 text-slate-500" />
                  <div>
                    <p className="text-[10px] text-slate-600">Adresse</p>
                    <p className="text-sm text-white">
                      {[client.address, client.postal_code, client.city].filter(Boolean).join(", ")}
                    </p>
                  </div>
                </div>
              )}
              {client.tva_number && (
                <div className="flex items-center gap-3">
                  <Building2 className="w-4 h-4 text-slate-500" />
                  <div>
                    <p className="text-[10px] text-slate-600">N° TVA</p>
                    <p className="text-sm text-white">{client.tva_number}</p>
                  </div>
                </div>
              )}
              <div className="flex items-center gap-3">
                <Calendar className="w-4 h-4 text-slate-500" />
                <div>
                  <p className="text-[10px] text-slate-600">Client depuis</p>
                  <p className="text-sm text-white">{formatDate(client.created_at)}</p>
                </div>
              </div>
            </div>
            {client.notes && (
              <div className="mt-4 pt-4 border-t border-dashboard-border">
                <p className="text-[10px] text-slate-600 mb-1">Notes</p>
                <p className="text-sm text-slate-300">{client.notes}</p>
              </div>
            )}
          </div>

          {/* Stats sidebar */}
          <div className="space-y-4">
            <div className="glass-card p-5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-500/10 flex items-center justify-center">
                  <FolderOpen className="w-5 h-5 text-blue-400" />
                </div>
                <div>
                  <p className="text-xl font-bold text-white">{(client as any).total_projects || 0}</p>
                  <p className="text-xs text-slate-500">Projets</p>
                </div>
              </div>
            </div>
            <div className="glass-card p-5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-green-500/10 flex items-center justify-center">
                  <Euro className="w-5 h-5 text-green-400" />
                </div>
                <div>
                  <p className="text-xl font-bold text-white">
                    {formatCurrency((client as any).total_revenue || 0)}
                  </p>
                  <p className="text-xs text-slate-500">CA Total</p>
                </div>
              </div>
            </div>
            <div className="glass-card p-5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-purple-500/10 flex items-center justify-center">
                  <FileText className="w-5 h-5 text-purple-400" />
                </div>
                <div>
                  <p className="text-xl font-bold text-white">{(client as any).total_devis || 0}</p>
                  <p className="text-xs text-slate-500">Devis</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === "interactions" && (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <h3 className="text-sm font-semibold text-white">Historique des interactions</h3>
            <button className="btn-primary" onClick={() => setShowInteractionForm(true)}>
              <MessageSquare className="w-4 h-4" />
              Ajouter une note
            </button>
          </div>

          {interactions.length === 0 ? (
            <div className="glass-card p-8 text-center">
              <MessageSquare className="w-10 h-10 text-slate-600 mx-auto mb-3" />
              <p className="text-sm text-slate-400">Aucune interaction enregistrée</p>
              <button className="btn-primary mt-4" onClick={() => setShowInteractionForm(true)}>
                Ajouter la première note
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {(interactions as any[]).map((interaction: any) => (
                <div key={interaction.id} className="glass-card p-4">
                  <div className="flex items-start gap-3">
                    <div className="w-8 h-8 rounded-lg bg-accent-blue/10 flex items-center justify-center flex-shrink-0">
                      <MessageSquare className="w-4 h-4 text-accent-blue" />
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-xs font-medium text-white capitalize">{interaction.type}</span>
                        <span className="text-[10px] text-slate-600">
                          {interaction.created_at ? formatRelativeTime(interaction.created_at) : ""}
                        </span>
                      </div>
                      <p className="text-sm text-slate-300">{interaction.description || interaction.subject}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Add Interaction Modal */}
          <Modal
            isOpen={showInteractionForm}
            onClose={() => setShowInteractionForm(false)}
            title="Ajouter une interaction"
            size="md"
          >
            <div className="p-6 space-y-4">
              <div>
                <label className="text-xs font-medium text-slate-400 mb-1.5 block">Type</label>
                <select
                  className="input-field"
                  value={interactionType}
                  onChange={(e) => setInteractionType(e.target.value)}
                >
                  <option value="note">Note</option>
                  <option value="appel">Appel téléphonique</option>
                  <option value="email">Email</option>
                  <option value="reunion">Réunion</option>
                  <option value="visite">Visite</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-slate-400 mb-1.5 block">Contenu</label>
                <textarea
                  className="input-field min-h-[120px]"
                  value={interactionNote}
                  onChange={(e) => setInteractionNote(e.target.value)}
                  placeholder="Décrivez l'interaction..."
                />
              </div>
              <div className="flex justify-end gap-3">
                <button className="btn-secondary" onClick={() => setShowInteractionForm(false)}>
                  Annuler
                </button>
                <button
                  className="btn-primary"
                  onClick={handleAddInteraction}
                  disabled={!interactionNote.trim() || addInteraction.isPending}
                >
                  {addInteraction.isPending ? (
                    <><Loader2 className="w-4 h-4 animate-spin" /> Ajout...</>
                  ) : (
                    "Ajouter"
                  )}
                </button>
              </div>
            </div>
          </Modal>
        </div>
      )}

      {activeTab === "devis" && (
        <div className="glass-card overflow-hidden">
          <div className="flex items-center justify-between p-6 border-b border-dashboard-border">
            <div>
              <p className="text-sm font-semibold text-white">Devis</p>
              <p className="text-xs text-slate-500 mt-0.5">{devisList.length} devis</p>
            </div>
            <button
              className="btn-primary"
              onClick={() => router.push(`/devis/nouveau?client_id=${clientId}`)}
            >
              <FileText className="w-4 h-4" />
              Nouveau devis
            </button>
          </div>

          {loadingDevis ? (
            <div className="p-6">
              <LoadingSkeleton variant="table" count={5} />
            </div>
          ) : devisList.length === 0 ? (
            <div className="p-10 text-center text-slate-500">
              <p className="text-sm">Aucun devis pour ce client</p>
              <p className="text-xs mt-1">Créez un devis pour lier automatiquement le client, le PDF et la facturation.</p>
            </div>
          ) : (
            <table className="w-full">
              <thead>
                <tr className="border-b border-dashboard-border">
                  <th className="text-left px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Référence</th>
                  <th className="text-left px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Sujet</th>
                  <th className="text-left px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Statut</th>
                  <th className="text-right px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Total</th>
                  <th className="text-left px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Mis à jour</th>
                </tr>
              </thead>
              <tbody>
                {devisList.map((d: any) => {
                  const cfg = (DEVIS_STATUS_CONFIG as any)[d.status] || { label: d.status, class: "badge-blue" };
                  return (
                    <tr
                      key={d.id}
                      className="table-row cursor-pointer"
                      onClick={() => router.push(`/devis/${d.id}`)}
                    >
                      <td className="px-6 py-4">
                        <p className="text-sm font-semibold text-white">{d.reference || "—"}</p>
                      </td>
                      <td className="px-6 py-4">
                        <p className="text-sm text-slate-300 truncate max-w-[420px]">{d.subject || "—"}</p>
                      </td>
                      <td className="px-6 py-4">
                        <span className={cfg.class}>{cfg.label}</span>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <span className="text-sm font-semibold text-slate-200">
                          {formatCurrency(d.total_ttc || 0)}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <p className="text-xs text-slate-500">{d.updated_at ? formatRelativeTime(d.updated_at) : "—"}</p>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}

      {activeTab === "projets" && (
        <div className="glass-card overflow-hidden">
          <div className="flex items-center justify-between p-6 border-b border-dashboard-border">
            <div>
              <p className="text-sm font-semibold text-white">Projets / Chantiers</p>
              <p className="text-xs text-slate-500 mt-0.5">{projectsList.length} projet(s)</p>
            </div>
            <button
              className="btn-primary"
              onClick={() => router.push(`/chantiers/nouveau?client_id=${clientId}`)}
            >
              <Building2 className="w-4 h-4" />
              Nouveau chantier
            </button>
          </div>

          {loadingProjects ? (
            <div className="p-6">
              <LoadingSkeleton variant="table" count={5} />
            </div>
          ) : projectsList.length === 0 ? (
            <div className="p-10 text-center text-slate-500">
              <p className="text-sm">Aucun chantier pour ce client</p>
              <p className="text-xs mt-1">Créez un chantier pour activer lots, planning, documents et portails.</p>
            </div>
          ) : (
            <table className="w-full">
              <thead>
                <tr className="border-b border-dashboard-border">
                  <th className="text-left px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Chantier</th>
                  <th className="text-left px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Statut</th>
                  <th className="text-right px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Budget</th>
                  <th className="text-right px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Dépensé</th>
                  <th className="text-right px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Progression</th>
                </tr>
              </thead>
              <tbody>
                {projectsList.map((p: any) => (
                  <tr
                    key={p.id}
                    className="table-row cursor-pointer"
                    onClick={() => router.push(`/chantiers/${p.id}`)}
                  >
                    <td className="px-6 py-4">
                      <p className="text-sm font-semibold text-white">{p.name || "—"}</p>
                      <p className="text-xs text-slate-600">{p.city ? `${p.city}` : ""}</p>
                    </td>
                    <td className="px-6 py-4">
                      <span className="badge-blue">{p.status || "—"}</span>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <span className="text-sm font-semibold text-slate-200">{formatCurrency(p.budget || 0)}</span>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <span className="text-sm text-slate-400">{formatCurrency(p.spent || 0)}</span>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <span className="text-sm font-semibold text-white">{p.progress ?? 0}%</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}
