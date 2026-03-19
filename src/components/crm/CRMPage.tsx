"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  UserPlus,
  Phone,
  Mail,
  MapPin,
  MoreHorizontal,
  Filter,
  ArrowUpDown,
  Users,
} from "lucide-react";
import { clsx } from "clsx";
import { useClients, usePipelineCounts, useCreateClient } from "@/lib/hooks/useClients";
import { useAuth } from "@/lib/hooks/useAuth";
import { formatCurrency, getInitials, formatRelativeTime } from "@/lib/utils/format";
import { CLIENT_STATUS_CONFIG, PIPELINE_STAGES } from "@/lib/utils/constants";
import Modal from "@/components/ui/Modal";
import ClientForm from "./ClientForm";
import SearchInput from "@/components/ui/SearchInput";
import LoadingSkeleton from "@/components/ui/LoadingSkeleton";
import EmptyState from "@/components/ui/EmptyState";
import Pagination from "@/components/ui/Pagination";
import type { ClientFormData } from "@/lib/utils/validators";
import type { Client, ClientFilters } from "@/lib/types";

export default function CRMPage() {
  const router = useRouter();
  const { companyId } = useAuth();
  const [view, setView] = useState<"list" | "pipeline">("list");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);
  const [showCreateModal, setShowCreateModal] = useState(false);

  const filters: ClientFilters = {
    search: search || undefined,
    status: statusFilter || undefined,
    page,
    limit: 20,
    sort_by: "created_at",
    sort_order: "desc",
  };

  const { data: clientsData, isLoading } = useClients(filters);
  const { data: pipelineCounts } = usePipelineCounts();
  const createClient = useCreateClient();

  const clients = clientsData?.data || [];
  const totalPages = clientsData?.totalPages || 1;
  const totalCount = clientsData?.count || 0;

  const handleCreateClient = (formData: ClientFormData) => {
    if (!companyId) return;
    createClient.mutate(
      {
        company_id: companyId,
        first_name: formData.first_name,
        last_name: formData.last_name,
        company_name: formData.company_name || null,
        email: formData.email || null,
        phone: formData.phone || null,
        mobile: formData.mobile || null,
        address: formData.address || null,
        postal_code: formData.postal_code || null,
        city: formData.city || null,
        tva_number: formData.tva_number || null,
        status: formData.status,
        pipeline_stage: formData.pipeline_stage,
        source: formData.source || null,
        notes: formData.notes || null,
      },
      {
        onSuccess: () => setShowCreateModal(false),
      }
    );
  };

  const statusConfig: Record<string, { label: string; class: string }> = {
    prospect: { label: "Prospect", class: "badge-blue" },
    client: { label: "Client", class: "badge-green" },
    vip: { label: "VIP", class: "badge-purple" },
    inactif: { label: "Inactif", class: "badge-red" },
  };

  const pipelineStagesList = [
    { id: "nouveau", label: "Nouveau", color: "bg-blue-500" },
    { id: "contacte", label: "Contacté", color: "bg-purple-500" },
    { id: "devis_envoye", label: "Devis envoyé", color: "bg-orange-500" },
    { id: "negociation", label: "Négociation", color: "bg-cyan-500" },
    { id: "gagne", label: "Gagné", color: "bg-green-500" },
    { id: "perdu", label: "Perdu", color: "bg-red-500" },
  ];

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Pipeline Summary */}
      <div className="grid grid-cols-6 gap-3">
        {pipelineStagesList.map((stage) => (
          <div
            key={stage.id}
            onClick={() => {
              setStatusFilter("");
              setPage(1);
            }}
            className="glass-card p-4 cursor-pointer hover:bg-dashboard-cardHover transition-all"
          >
            <div className="flex items-center gap-2 mb-2">
              <div className={clsx("w-2 h-2 rounded-full", stage.color)} />
              <span className="text-xs text-slate-400 font-medium">{stage.label}</span>
            </div>
            <p className="text-2xl font-bold text-white">
              {pipelineCounts?.[stage.id] ?? 0}
            </p>
          </div>
        ))}
      </div>

      {/* Controls */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <SearchInput
            value={search}
            onChange={(val) => { setSearch(val); setPage(1); }}
            placeholder="Rechercher un client..."
            className="w-72"
          />
          <select
            value={statusFilter}
            onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
            className="input-field text-xs py-2 w-36"
          >
            <option value="">Tous les statuts</option>
            <option value="prospect">Prospects</option>
            <option value="client">Clients</option>
            <option value="vip">VIP</option>
            <option value="inactif">Inactifs</option>
          </select>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex bg-dashboard-card border border-dashboard-border rounded-xl overflow-hidden">
            <button
              className={clsx(
                "px-3 py-2 text-xs font-medium transition-all",
                view === "list" ? "bg-accent-blue text-on-accent" : "text-slate-400 hover:text-white"
              )}
              onClick={() => setView("list")}
            >
              Liste
            </button>
            <button
              className={clsx(
                "px-3 py-2 text-xs font-medium transition-all",
                view === "pipeline" ? "bg-accent-blue text-on-accent" : "text-slate-400 hover:text-white"
              )}
              onClick={() => setView("pipeline")}
            >
              Pipeline
            </button>
          </div>
          <button className="btn-primary" onClick={() => setShowCreateModal(true)}>
            <UserPlus className="w-4 h-4" />
            Nouveau contact
          </button>
        </div>
      </div>

      {/* Client List */}
      {isLoading ? (
        <LoadingSkeleton variant="table" count={8} />
      ) : clients.length === 0 ? (
        <EmptyState
          icon={Users}
          title="Aucun client"
          description={search ? "Aucun client ne correspond à votre recherche." : "Commencez par ajouter votre premier client."}
          action={
            !search
              ? { label: "Ajouter un client", onClick: () => setShowCreateModal(true), icon: UserPlus }
              : undefined
          }
        />
      ) : (
        <>
          <div className="glass-card overflow-hidden">
            <table className="w-full">
              <thead>
                <tr className="border-b border-dashboard-border">
                  <th className="text-left px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Contact</th>
                  <th className="text-left px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Statut</th>
                  <th className="text-left px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Localisation</th>
                  <th className="text-left px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Projets</th>
                  <th className="text-left px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">CA Total</th>
                  <th className="text-left px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Ajouté</th>
                  <th className="px-6 py-4"></th>
                </tr>
              </thead>
              <tbody>
                {clients.map((client) => (
                  <tr
                    key={client.id}
                    className="table-row group cursor-pointer"
                    onClick={() => router.push(`/crm/${client.id}`)}
                  >
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-accent-blue/20 to-accent-purple/20 flex items-center justify-center text-sm font-bold text-accent-blue border border-accent-blue/10">
                          {getInitials(client.first_name, client.last_name)}
                        </div>
                        <div>
                          <p className="text-sm font-medium text-white group-hover:text-accent-blue transition-colors">
                            {client.first_name} {client.last_name}
                          </p>
                          <p className="text-xs text-slate-500">{client.company_name || "Particulier"}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <span className={statusConfig[client.status]?.class || "badge-blue"}>
                        {statusConfig[client.status]?.label || client.status}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <span className="flex items-center gap-1.5 text-sm text-slate-400">
                        <MapPin className="w-3.5 h-3.5" />
                        {client.city || "—"}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <span className="text-sm text-white font-medium">{client.total_projects}</span>
                    </td>
                    <td className="px-6 py-4">
                      <span className="text-sm text-white font-semibold">
                        {formatCurrency(client.total_revenue)}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <span className="text-xs text-slate-500">{formatRelativeTime(client.created_at)}</span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button
                          className="p-1.5 rounded-lg hover:bg-dashboard-card text-slate-400 hover:text-white"
                          onClick={(e) => { e.stopPropagation(); if (client.phone) window.open(`tel:${client.phone}`); }}
                        >
                          <Phone className="w-4 h-4" />
                        </button>
                        <button
                          className="p-1.5 rounded-lg hover:bg-dashboard-card text-slate-400 hover:text-white"
                          onClick={(e) => { e.stopPropagation(); if (client.email) window.open(`mailto:${client.email}`); }}
                        >
                          <Mail className="w-4 h-4" />
                        </button>
                        <button className="p-1.5 rounded-lg hover:bg-dashboard-card text-slate-400 hover:text-white">
                          <MoreHorizontal className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <Pagination
              page={page}
              totalPages={totalPages}
              totalCount={totalCount}
              onPageChange={setPage}
            />
          )}
        </>
      )}

      {/* Create Client Modal */}
      <Modal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        title="Nouveau client"
        subtitle="Ajouter un nouveau contact"
        size="lg"
      >
        <ClientForm
          onSubmit={handleCreateClient}
          onCancel={() => setShowCreateModal(false)}
          isLoading={createClient.isPending}
        />
      </Modal>
    </div>
  );
}
