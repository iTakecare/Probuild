"use client";

import React, { useState } from "react";
import { Users, Plus, Loader2, Trash2, ExternalLink } from "lucide-react";
import toast from "react-hot-toast";
import { clsx } from "clsx";
import SearchInput from "@/components/ui/SearchInput";
import LoadingSkeleton from "@/components/ui/LoadingSkeleton";
import EmptyState from "@/components/ui/EmptyState";
import Pagination from "@/components/ui/Pagination";
import Modal from "@/components/ui/Modal";
import { useSuppliers, useCreateSupplier, useDeleteSupplier } from "@/lib/hooks/useSuppliers";

const tabs = [
  { id: "annuaire", label: "Annuaire" },
  { id: "consultations", label: "Consultations" },
] as const;

export default function SousTraitantsPage() {
  const [activeTab, setActiveTab] = useState<(typeof tabs)[number]["id"]>("annuaire");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const { data: suppliersData, isLoading } = useSuppliers({
    search: search || undefined,
    category: "sous_traitant",
    page,
    limit: 20,
  });
  const createSupplier = useCreateSupplier();
  const deleteSupplier = useDeleteSupplier();

  const suppliers = suppliersData?.data || [];
  const totalPages = suppliersData?.totalPages || 1;
  const totalCount = suppliersData?.count || 0;

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newSupplier, setNewSupplier] = useState({
    name: "",
    contact_name: "",
    email: "",
    phone: "",
    city: "",
    notes: "",
  });

  const onCreate = async () => {
    if (!newSupplier.name.trim()) {
      toast.error("Nom requis");
      return;
    }
    try {
      await createSupplier.mutateAsync({
        name: newSupplier.name.trim(),
        category: "sous_traitant",
        contact_name: newSupplier.contact_name || null,
        email: newSupplier.email || null,
        phone: newSupplier.phone || null,
        city: newSupplier.city || null,
        notes: newSupplier.notes || null,
        is_active: true,
      });
      toast.success("Sous-traitant cree");
      setShowCreateModal(false);
      setNewSupplier({ name: "", contact_name: "", email: "", phone: "", city: "", notes: "" });
    } catch (e: any) {
      toast.error(e?.message || "Erreur lors de la creation");
    }
  };

  const onDelete = async (id: string) => {
    if (!confirm("Supprimer ce sous-traitant ?")) return;
    try {
      await deleteSupplier.mutateAsync(id);
      toast.success("Supprime");
    } catch (e: any) {
      toast.error(e?.message || "Erreur lors de la suppression");
    }
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Header card */}
      <div className="glass-card p-6">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-xl bg-accent-blue/10 flex items-center justify-center">
            <Users className="w-5 h-5 text-accent-blue" />
          </div>
          <div className="flex-1">
            <h2 className="text-sm font-semibold text-white">Consultation sous-traitants</h2>
            <p className="text-xs text-slate-400 mt-1 max-w-3xl">
              Objectif: selectionner un lot, joindre les documents (plans, fiches techniques, cahier des charges),
              envoyer un lien securise et tracer les reponses.
            </p>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 p-1 bg-dashboard-card border border-dashboard-border rounded-xl w-fit">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setActiveTab(t.id)}
            className={clsx(
              "flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium transition-all",
              activeTab === t.id
                ? "bg-accent-blue text-white"
                : "text-slate-400 hover:text-white hover:bg-dashboard-cardHover"
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {activeTab === "annuaire" && (
        <>
          {/* Controls */}
          <div className="flex items-center justify-between">
            <SearchInput
              value={search}
              onChange={(val) => {
                setSearch(val);
                setPage(1);
              }}
              placeholder="Rechercher un sous-traitant..."
              className="w-80"
            />
            <button className="btn-primary" onClick={() => setShowCreateModal(true)}>
              <Plus className="w-4 h-4" />
              Nouveau
            </button>
          </div>

          {isLoading ? (
            <LoadingSkeleton variant="table" count={6} />
          ) : suppliers.length === 0 ? (
            <EmptyState
              icon={Users}
              title="Aucun sous-traitant"
              description={search ? "Aucun resultat." : "Ajoutez votre premier sous-traitant pour lancer des consultations."}
              action={!search ? { label: "Ajouter", onClick: () => setShowCreateModal(true), icon: Plus } : undefined}
            />
          ) : (
            <>
              <div className="glass-card overflow-hidden">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-dashboard-border">
                      <th className="text-left px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                        Entreprise
                      </th>
                      <th className="text-left px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                        Contact
                      </th>
                      <th className="text-left px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                        Email / Tel
                      </th>
                      <th className="text-left px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                        Ville
                      </th>
                      <th className="px-6 py-4"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {suppliers.map((s: any) => (
                      <tr key={s.id} className="table-row group">
                        <td className="px-6 py-4">
                          <p className="text-sm font-medium text-white">{s.name}</p>
                          {!s.is_active && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-orange-500/10 text-orange-400">
                              INACTIF
                            </span>
                          )}
                        </td>
                        <td className="px-6 py-4">
                          <p className="text-sm text-slate-300">{s.contact_name || "—"}</p>
                        </td>
                        <td className="px-6 py-4">
                          <p className="text-xs text-slate-400">{s.email || "—"}</p>
                          <p className="text-xs text-slate-600">{s.phone || ""}</p>
                        </td>
                        <td className="px-6 py-4">
                          <p className="text-sm text-slate-400">{s.city || "—"}</p>
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex items-center justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                            {s.email && (
                              <a
                                href={`mailto:${s.email}`}
                                className="p-1.5 rounded-lg hover:bg-dashboard-card text-slate-400 hover:text-white"
                                title="Envoyer un email"
                              >
                                <ExternalLink className="w-4 h-4" />
                              </a>
                            )}
                            <button
                              className="p-1.5 rounded-lg hover:bg-dashboard-card text-slate-400 hover:text-red-400"
                              onClick={() => onDelete(s.id)}
                              title="Supprimer"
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

              {totalPages > 1 && (
                <Pagination page={page} totalPages={totalPages} totalCount={totalCount} onPageChange={setPage} />
              )}
            </>
          )}

          <Modal isOpen={showCreateModal} onClose={() => setShowCreateModal(false)} title="Nouveau sous-traitant" size="md">
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1.5">Nom *</label>
                <input
                  className="input-field w-full"
                  value={newSupplier.name}
                  onChange={(e) => setNewSupplier((p) => ({ ...p, name: e.target.value }))}
                  placeholder="Ex: ABC Electricite"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1.5">Contact</label>
                  <input
                    className="input-field w-full"
                    value={newSupplier.contact_name}
                    onChange={(e) => setNewSupplier((p) => ({ ...p, contact_name: e.target.value }))}
                    placeholder="Nom prenom"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1.5">Ville</label>
                  <input
                    className="input-field w-full"
                    value={newSupplier.city}
                    onChange={(e) => setNewSupplier((p) => ({ ...p, city: e.target.value }))}
                    placeholder="Bruxelles"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1.5">Email</label>
                  <input
                    className="input-field w-full"
                    value={newSupplier.email}
                    onChange={(e) => setNewSupplier((p) => ({ ...p, email: e.target.value }))}
                    placeholder="contact@..."
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1.5">Telephone</label>
                  <input
                    className="input-field w-full"
                    value={newSupplier.phone}
                    onChange={(e) => setNewSupplier((p) => ({ ...p, phone: e.target.value }))}
                    placeholder="+32 ..."
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1.5">Notes</label>
                <textarea
                  className="input-field w-full resize-none"
                  rows={3}
                  value={newSupplier.notes}
                  onChange={(e) => setNewSupplier((p) => ({ ...p, notes: e.target.value }))}
                  placeholder="Qualifications, conditions, delais..."
                />
              </div>

              <div className="flex justify-end gap-3">
                <button className="btn-secondary" onClick={() => setShowCreateModal(false)}>
                  Annuler
                </button>
                <button className="btn-primary" onClick={() => void onCreate()} disabled={createSupplier.isPending}>
                  {createSupplier.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                  Creer
                </button>
              </div>
            </div>
          </Modal>
        </>
      )}

      {activeTab === "consultations" && (
        <div className="glass-card p-10 text-center text-slate-500">
          <p className="text-sm font-medium text-slate-300">Module en cours d&apos;integration</p>
          <p className="text-xs mt-2 max-w-xl mx-auto">
            Cette page va permettre: selection lot, ajout documents, envoi lien securise vers le portail sous-traitant,
            et suivi des offres (comparatif automatique dans le module Analyse devis).
          </p>
        </div>
      )}
    </div>
  );
}
