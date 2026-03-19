"use client";

import React, { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Copy,
  ExternalLink,
  FileText,
  Loader2,
  Mail,
  Plus,
  Send,
  Trash2,
  Users,
} from "lucide-react";
import toast from "react-hot-toast";
import { clsx } from "clsx";
import Modal from "@/components/ui/Modal";
import LoadingSkeleton from "@/components/ui/LoadingSkeleton";
import EmptyState from "@/components/ui/EmptyState";
import Pagination from "@/components/ui/Pagination";
import SearchInput from "@/components/ui/SearchInput";
import { useAuth } from "@/lib/hooks/useAuth";
import { useProjects } from "@/lib/hooks/useChantiers";
import { useProjectLots } from "@/lib/hooks/useLots";
import { useDocuments } from "@/lib/hooks/useDocuments";
import { useSuppliers } from "@/lib/hooks/useSuppliers";
import {
  useConsultations,
  useConsultation,
  useCreateConsultation,
  useDeleteConsultation,
  useSendConsultationInvitations,
} from "@/lib/hooks/useConsultations";
import { formatCurrency, formatDate, formatRelativeTime } from "@/lib/utils/format";

const consultStatusCfg: Record<string, { label: string; class: string }> = {
  draft: { label: "Brouillon", class: "badge-purple" },
  sent: { label: "Envoyee", class: "badge-blue" },
  closed: { label: "Cloturee", class: "badge-green" },
  cancelled: { label: "Annulee", class: "badge-red" },
};

const invStatusCfg: Record<string, { label: string; class: string }> = {
  draft: { label: "Brouillon", class: "badge-purple" },
  invited: { label: "Envoye", class: "badge-blue" },
  viewed: { label: "Vu", class: "badge-orange" },
  responded: { label: "Repondu", class: "badge-green" },
  declined: { label: "Refuse", class: "badge-red" },
  expired: { label: "Expire", class: "badge-red" },
};

const offerStatusCfg: Record<string, { label: string; class: string }> = {
  received: { label: "Recu", class: "badge-blue" },
  shortlisted: { label: "Shortlist", class: "badge-orange" },
  selected: { label: "Selectionne", class: "badge-green" },
  rejected: { label: "Rejete", class: "badge-red" },
};

function safeOrigin() {
  if (typeof window === "undefined") return "";
  return window.location.origin;
}

export default function SousTraitantsConsultationsTab() {
  const { companyId, user } = useAuth();
  const { data: projectsData, isLoading: loadingProjects } = useProjects({ limit: 200 });

  const projects = projectsData?.data || [];

  const [projectId, setProjectId] = useState("");
  const [status, setStatus] = useState<string>("");
  const [page, setPage] = useState(1);

  const { data: consultationsData, isLoading: loadingConsultations } = useConsultations({
    project_id: projectId || undefined,
    status: status || undefined,
    page,
    limit: 10,
  });

  const consultations = consultationsData?.data || [];
  const totalPages = consultationsData?.totalPages || 1;
  const totalCount = consultationsData?.count || 0;

  const createConsultation = useCreateConsultation();
  const deleteConsultation = useDeleteConsultation();

  const [showCreate, setShowCreate] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);

  const [createState, setCreateState] = useState({
    project_id: "",
    lot_id: "",
    title: "",
    message: "",
    due_date: "",
  });
  const { data: lots = [], isLoading: loadingLots } = useProjectLots(createState.project_id || undefined);
  const selectedLot = useMemo(
    () => (lots as any[]).find((l: any) => l.id === createState.lot_id) || null,
    [lots, createState.lot_id]
  );
  const { data: docsData, isLoading: loadingDocs } = useDocuments({
    project_id: createState.project_id || undefined,
    page: 1,
    limit: 50,
  });
  const [supplierSearch, setSupplierSearch] = useState("");
  const { data: suppliersData, isLoading: loadingSuppliers } = useSuppliers({
    category: "sous_traitant",
    search: supplierSearch || undefined,
    page: 1,
    limit: 100,
  });

  const suppliers = suppliersData?.data || [];
  const docs = docsData?.data || [];

  const [selectedSupplierIds, setSelectedSupplierIds] = useState<string[]>([]);
  const [selectedDocIds, setSelectedDocIds] = useState<string[]>([]);

  const openCreate = () => {
    setCreateState({ project_id: "", lot_id: "", title: "", message: "", due_date: "" });
    setSelectedSupplierIds([]);
    setSelectedDocIds([]);
    setSupplierSearch("");
    setShowCreate(true);
  };

  const onCreate = async () => {
    if (!companyId) return;
    if (!createState.project_id) {
      toast.error("Selectionnez un chantier");
      return;
    }
    if (!createState.lot_id) {
      toast.error("Selectionnez un lot");
      return;
    }
    if (!createState.title.trim()) {
      toast.error("Titre requis");
      return;
    }
    if (selectedSupplierIds.length === 0) {
      toast.error("Selectionnez au moins un sous-traitant");
      return;
    }

    try {
      const c = await createConsultation.mutateAsync({
        company_id: companyId,
        project_id: createState.project_id,
        lot_id: createState.lot_id,
        title: createState.title.trim(),
        message: createState.message.trim() || null,
        due_date: createState.due_date || null,
        created_by: user?.id || null,
        supplier_ids: selectedSupplierIds,
        document_ids: selectedDocIds,
      });
      toast.success("Consultation creee");
      setShowCreate(false);
      setDetailId(c.id);
    } catch (e: any) {
      toast.error(e?.message || "Erreur lors de la creation");
    }
  };

  const onDelete = async (id: string) => {
    if (!confirm("Supprimer cette consultation ?")) return;
    try {
      await deleteConsultation.mutateAsync(id);
      toast.success("Supprime");
    } catch (e: any) {
      toast.error(e?.message || "Erreur lors de la suppression");
    }
  };

  return (
    <div className="space-y-6">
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
              <option value="sent">Envoyee</option>
              <option value="closed">Cloturee</option>
              <option value="cancelled">Annulee</option>
            </select>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between">
          <p className="text-xs text-slate-500">
            Suivez les consultations par lot: dossier, invitations, offres, selection du gagnant.
          </p>
          <button className="btn-primary text-sm" onClick={openCreate}>
            <Plus className="w-4 h-4" />
            Nouvelle consultation
          </button>
        </div>
      </div>

      {/* List */}
      {loadingConsultations ? (
        <LoadingSkeleton variant="table" count={6} />
      ) : consultations.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="Aucune consultation"
          description="Créez une consultation pour envoyer un dossier complet et recevoir des devis."
          action={{ label: "Nouvelle consultation", onClick: openCreate, icon: Plus }}
        />
      ) : (
        <>
          <div className="glass-card overflow-hidden">
            <table className="w-full">
              <thead>
                <tr className="border-b border-dashboard-border">
                  <th className="text-left px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    Consultation
                  </th>
                  <th className="text-left px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    Statut
                  </th>
                  <th className="text-left px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    Invitations
                  </th>
                  <th className="text-left px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    Offres
                  </th>
                  <th className="text-left px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    Date
                  </th>
                  <th className="px-6 py-4"></th>
                </tr>
              </thead>
              <tbody>
                {consultations.map((c: any) => {
                  const cfg = consultStatusCfg[c.status] || { label: c.status, class: "badge-blue" };
                  const invitations = (c.invitations || []) as any[];
                  const offers = (c.offers || []) as any[];
                  const invitedCount = invitations.filter((i) => i.status !== "draft").length;
                  const respondedCount = invitations.filter((i) => i.status === "responded").length;
                  const receivedOffers = offers.length;
                  const selectedOffer = offers.find((o) => o.status === "selected");
                  return (
                    <tr
                      key={c.id}
                      className="table-row group cursor-pointer"
                      onClick={() => setDetailId(c.id)}
                    >
                      <td className="px-6 py-4">
                        <p className="text-sm font-semibold text-white">{c.title}</p>
                        <p className="text-xs text-slate-600 mt-0.5">
                          {c.project?.name || "—"} • {c.lot?.name || "—"}
                        </p>
                        {c.due_date && (
                          <p className="text-[11px] text-slate-500 mt-1 flex items-center gap-1">
                            <Calendar className="w-3 h-3" />
                            Limite: {formatDate(c.due_date)}
                          </p>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <span className={cfg.class}>{cfg.label}</span>
                      </td>
                      <td className="px-6 py-4">
                        <p className="text-xs text-slate-300">
                          {respondedCount}/{invitations.length} reponses
                        </p>
                        <p className="text-[11px] text-slate-600">
                          {invitedCount}/{invitations.length} envoyees
                        </p>
                      </td>
                      <td className="px-6 py-4">
                        <p className="text-xs text-slate-300">
                          {receivedOffers} offre{receivedOffers > 1 ? "s" : ""}
                        </p>
                        <p className="text-[11px] text-slate-600">
                          {selectedOffer ? "gagnant selectionne" : "aucun gagnant"}
                        </p>
                      </td>
                      <td className="px-6 py-4">
                        <span className="text-xs text-slate-500">{c.created_at ? formatRelativeTime(c.created_at) : "—"}</span>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                          <button
                            className="p-1.5 rounded-lg hover:bg-dashboard-card text-slate-400 hover:text-white"
                            title="Ouvrir"
                            onClick={(e) => {
                              e.stopPropagation();
                              setDetailId(c.id);
                            }}
                          >
                            <ExternalLink className="w-4 h-4" />
                          </button>
                          {c.status === "draft" && (
                            <button
                              className="p-1.5 rounded-lg hover:bg-dashboard-card text-slate-400 hover:text-red-400"
                              title="Supprimer"
                              onClick={(e) => {
                                e.stopPropagation();
                                void onDelete(c.id);
                              }}
                            >
                              <Trash2 className="w-4 h-4" />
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

      {/* Create modal */}
      <Modal isOpen={showCreate} onClose={() => setShowCreate(false)} title="Nouvelle consultation" size="lg">
        <div className="p-6 space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Chantier *</label>
              <select
                value={createState.project_id}
                onChange={(e) => {
                  const pid = e.target.value;
                  setCreateState((p) => ({ ...p, project_id: pid, lot_id: "" }));
                  setSelectedDocIds([]);
                }}
                className="input-field w-full"
                disabled={loadingProjects}
              >
                <option value="">Selectionner...</option>
                {projects.map((p: any) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Lot *</label>
              {loadingLots ? (
                <div className="h-10 rounded-xl bg-dashboard-card border border-dashboard-border animate-pulse" />
              ) : (
                <select
                  value={createState.lot_id}
                  onChange={(e) => {
                    const lotId = e.target.value;
                    const lot = (lots as any[]).find((l: any) => l.id === lotId);
                    setCreateState((p) => ({
                      ...p,
                      lot_id: lotId,
                      title: p.title || (lot ? `Consultation - ${lot.name}` : p.title),
                    }));
                  }}
                  className="input-field w-full"
                  disabled={!createState.project_id}
                >
                  <option value="">{createState.project_id ? "Selectionner..." : "Choisissez un chantier"}</option>
                  {(lots as any[]).map((l: any) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Titre *</label>
              <input
                className="input-field w-full"
                value={createState.title}
                onChange={(e) => setCreateState((p) => ({ ...p, title: e.target.value }))}
                placeholder="Ex: Consultation - Electricite"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Date limite (optionnel)</label>
              <input
                type="date"
                className="input-field w-full"
                value={createState.due_date}
                onChange={(e) => setCreateState((p) => ({ ...p, due_date: e.target.value }))}
                disabled={!createState.project_id}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">Message (optionnel)</label>
            <textarea
              className="input-field w-full resize-none"
              rows={3}
              value={createState.message}
              onChange={(e) => setCreateState((p) => ({ ...p, message: e.target.value }))}
              placeholder="Consignes: delai, variantes autorisees, exclusions a preciser..."
            />
          </div>

          {/* Metre IA snapshot for lot */}
          {(() => {
            const metre = (selectedLot as any)?.metre;
            const measures = Array.isArray(metre?.measures) ? metre.measures : [];
            if (!selectedLot || measures.length === 0) return null;

            const appendToMessage = () => {
              const lines = measures
                .slice(0, 12)
                .map((m: any) => `- ${m.label}: ${Number(m.computed ?? m.value ?? 0).toFixed(1)} ${m.unit}`);
              const header = `Métré lot "${selectedLot.name}"${metre?.scale ? ` (échelle ${metre.scale})` : ""}:`;
              const block = [header, ...lines].join("\n");
              setCreateState((p) => ({
                ...p,
                message: p.message?.trim()
                  ? `${p.message.trim()}\n\n${block}\n`
                  : `${block}\n`,
              }));
            };

            return (
              <div className="glass-card p-4 border border-dashboard-border">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-white">Métré du lot</p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {selectedLot.name}
                      {metre?.scale ? ` • Échelle ${metre.scale}` : ""}
                    </p>
                  </div>
                  <button className="btn-secondary text-xs" type="button" onClick={appendToMessage}>
                    Ajouter au message
                  </button>
                </div>
                <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-2">
                  {measures.slice(0, 8).map((m: any, idx: number) => (
                    <div key={idx} className="p-3 rounded-xl bg-dashboard-card border border-dashboard-border">
                      <p className="text-xs font-semibold text-white truncate">{m.label || "Mesure"}</p>
                      <p className="text-[11px] text-slate-600 mt-0.5">
                        {Number(m.computed ?? m.value ?? 0).toFixed(1)} {m.unit}
                      </p>
                    </div>
                  ))}
                </div>
                {measures.length > 8 && (
                  <p className="text-[11px] text-slate-600 mt-2">
                    +{measures.length - 8} autre(s) mesure(s) dans le lot.
                  </p>
                )}
              </div>
            );
          })()}

          {/* Suppliers */}
          <div className="glass-card p-4 border border-dashboard-border">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-slate-400" />
                <p className="text-sm font-semibold text-white">Sous-traitants *</p>
                <span className="text-[10px] text-slate-600">
                  {selectedSupplierIds.length} selectionne(s)
                </span>
              </div>
              <SearchInput
                value={supplierSearch}
                onChange={setSupplierSearch}
                placeholder="Rechercher..."
                className="w-64"
              />
            </div>

            {loadingSuppliers ? (
              <div className="py-6">
                <LoadingSkeleton variant="table" count={3} />
              </div>
            ) : suppliers.length === 0 ? (
              <div className="py-6 text-center text-slate-500 text-sm">Aucun sous-traitant</div>
            ) : (
              <div className="mt-3 grid grid-cols-1 lg:grid-cols-2 gap-2 max-h-56 overflow-auto pr-1">
                {suppliers.map((s: any) => {
                  const checked = selectedSupplierIds.includes(s.id);
                  return (
                    <label
                      key={s.id}
                      className={clsx(
                        "flex items-start gap-3 p-3 rounded-xl border transition-colors cursor-pointer",
                        checked
                          ? "bg-accent-blue/10 border-accent-blue/30"
                          : "bg-dashboard-card border-dashboard-border hover:bg-dashboard-cardHover"
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => {
                          setSelectedSupplierIds((prev) =>
                            checked ? prev.filter((id) => id !== s.id) : [...prev, s.id]
                          );
                        }}
                        className="mt-1"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-white truncate">{s.name}</p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {[s.contact_name, s.email, s.city].filter(Boolean).join(" • ") || "—"}
                        </p>
                      </div>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          {/* Documents */}
          <div className="glass-card p-4 border border-dashboard-border">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-slate-400" />
                <p className="text-sm font-semibold text-white">Documents (optionnel)</p>
                <span className="text-[10px] text-slate-600">{selectedDocIds.length} joint(s)</span>
              </div>
              <p className="text-[11px] text-slate-600">Plans, fiches techniques, cahier des charges...</p>
            </div>

            {!createState.project_id ? (
              <div className="py-6 text-center text-slate-500 text-sm">Selectionnez un chantier pour voir ses documents</div>
            ) : loadingDocs ? (
              <div className="py-6">
                <LoadingSkeleton variant="table" count={3} />
              </div>
            ) : docs.length === 0 ? (
              <div className="py-6 text-center text-slate-500 text-sm">Aucun document sur ce chantier</div>
            ) : (
              <div className="mt-3 grid grid-cols-1 lg:grid-cols-2 gap-2 max-h-56 overflow-auto pr-1">
                {docs.map((d: any) => {
                  const checked = selectedDocIds.includes(d.id);
                  return (
                    <label
                      key={d.id}
                      className={clsx(
                        "flex items-start gap-3 p-3 rounded-xl border transition-colors cursor-pointer",
                        checked
                          ? "bg-accent-blue/10 border-accent-blue/30"
                          : "bg-dashboard-card border-dashboard-border hover:bg-dashboard-cardHover"
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => {
                          setSelectedDocIds((prev) =>
                            checked ? prev.filter((id) => id !== d.id) : [...prev, d.id]
                          );
                        }}
                        className="mt-1"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-white truncate">{d.name}</p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {(d.category || "document").toUpperCase()}
                          {d.created_at ? ` • ${formatRelativeTime(d.created_at)}` : ""}
                        </p>
                      </div>
                      {d.file_url ? (
                        <a
                          className="ml-auto p-1.5 rounded-lg hover:bg-dashboard-card text-slate-400 hover:text-white"
                          href={d.file_url}
                          target="_blank"
                          rel="noreferrer"
                          title="Ouvrir"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <ArrowUpRight className="w-4 h-4" />
                        </a>
                      ) : null}
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button className="btn-secondary" onClick={() => setShowCreate(false)}>
              Annuler
            </button>
            <button className="btn-primary" onClick={() => void onCreate()} disabled={createConsultation.isPending}>
              {createConsultation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
              Creer
            </button>
          </div>
        </div>
      </Modal>

      {/* Detail modal */}
      <ConsultationDetailModal
        id={detailId}
        onClose={() => setDetailId(null)}
      />
    </div>
  );
}

function ConsultationDetailModal({ id, onClose }: { id: string | null; onClose: () => void }) {
  const queryClient = useQueryClient();
  const { data, isLoading, refetch } = useConsultation(id || undefined);
  const sendInv = useSendConsultationInvitations();
  const [busySelect, setBusySelect] = useState<string | null>(null);

  const consultation = data as any;
  const invitations = (consultation?.invitations || []) as any[];
  const docs = (consultation?.docs || []) as any[];
  const offers = (consultation?.offers || []) as any[];

  const canSend = consultation?.status === "draft" && invitations.some((i) => i.status === "draft");

  const copyLink = async (token: string) => {
    try {
      await navigator.clipboard.writeText(`${safeOrigin()}/portal/st/${token}`);
      toast.success("Lien copie");
    } catch {
      toast.error("Impossible de copier");
    }
  };

  const selectOffer = async (offerId: string) => {
    setBusySelect(offerId);
    try {
      const res = await fetch("/api/consultations/select-offer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ offer_id: offerId }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Erreur");
      toast.success("Offre selectionnee");
      queryClient.invalidateQueries({ queryKey: ["subcontractor", "consultations"] });
      await refetch();
    } catch (e: any) {
      toast.error(e?.message || "Erreur");
    } finally {
      setBusySelect(null);
    }
  };

  return (
    <Modal
      isOpen={!!id}
      onClose={onClose}
      title={consultation ? consultation.title : "Consultation"}
      subtitle={consultation ? `${consultation.project?.name || "—"} • ${consultation.lot?.name || "—"}` : ""}
      size="xl"
    >
      <div className="p-6 space-y-6">
        {isLoading ? (
          <LoadingSkeleton variant="card" count={4} />
        ) : !consultation ? (
          <div className="text-center text-slate-500 py-10">Consultation introuvable</div>
        ) : (
          <>
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className={(consultStatusCfg[consultation.status] || { class: "badge-blue" }).class}>
                    {(consultStatusCfg[consultation.status] || { label: consultation.status }).label}
                  </span>
                  {consultation.due_date ? (
                    <span className="text-xs text-slate-500 flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5" />
                      Limite: {formatDate(consultation.due_date)}
                    </span>
                  ) : null}
                </div>
                {consultation.message ? (
                  <p className="text-xs text-slate-400 mt-2 max-w-3xl">{consultation.message}</p>
                ) : (
                  <p className="text-xs text-slate-600 mt-2">Aucun message</p>
                )}
              </div>
              <div className="flex items-center gap-2">
                {canSend && (
                  <button
                    className="btn-primary text-xs"
                    onClick={async () => {
                      try {
                        await sendInv.mutateAsync(consultation.id);
                        toast.success("Invitations envoyees");
                      } catch (e: any) {
                        toast.error(e?.message || "Erreur d'envoi");
                      }
                    }}
                    disabled={sendInv.isPending}
                  >
                    {sendInv.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                    Envoyer les invitations
                  </button>
                )}
                <button className="btn-secondary text-xs" onClick={onClose}>
                  Fermer
                </button>
              </div>
            </div>

            {/* Docs */}
            <div className="glass-card p-5">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-slate-400" />
                <h3 className="text-sm font-semibold text-white">Dossier ({docs.length})</h3>
              </div>
              {docs.length === 0 ? (
                <p className="text-xs text-slate-600 mt-3">Aucun document joint</p>
              ) : (
                <div className="mt-3 grid grid-cols-1 lg:grid-cols-2 gap-2">
                  {docs.map((d: any) => (
                    <div
                      key={d.id}
                      className="flex items-center justify-between p-3 rounded-xl bg-dashboard-card border border-dashboard-border"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-white truncate">{d.document?.name || "Document"}</p>
                        <p className="text-[11px] text-slate-600">
                          {(d.document?.category || "document").toUpperCase()}
                        </p>
                      </div>
                      {d.document?.file_url ? (
                        <a
                          className="btn-secondary text-xs"
                          href={d.document.file_url}
                          target="_blank"
                          rel="noreferrer"
                        >
                          Ouvrir <ArrowUpRight className="w-3.5 h-3.5" />
                        </a>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Invitations */}
            <div className="glass-card p-5">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-slate-400" />
                <h3 className="text-sm font-semibold text-white">Invitations ({invitations.length})</h3>
              </div>
              {invitations.length === 0 ? (
                <p className="text-xs text-slate-600 mt-3">Aucune invitation</p>
              ) : (
                <div className="mt-3 space-y-2">
                  {invitations.map((inv: any) => {
                    const cfg = invStatusCfg[inv.status] || { label: inv.status, class: "badge-blue" };
                    const token = inv.access_token as string;
                    return (
                      <div
                        key={inv.id}
                        className="flex items-center justify-between gap-3 p-3 rounded-xl bg-dashboard-card border border-dashboard-border"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-white truncate">{inv.supplier?.name || "Sous-traitant"}</p>
                          <div className="flex items-center gap-2 mt-1">
                            <span className={cfg.class}>{cfg.label}</span>
                            <span className="text-[11px] text-slate-600 font-mono">
                              /portal/st/{token?.slice(0, 8)}...
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center gap-1">
                          {inv.supplier?.email ? (
                            <a
                              className="p-1.5 rounded-lg hover:bg-dashboard-cardHover text-slate-400 hover:text-white"
                              href={`mailto:${inv.supplier.email}`}
                              title="Email"
                            >
                              <Mail className="w-4 h-4" />
                            </a>
                          ) : null}
                          <button
                            className="p-1.5 rounded-lg hover:bg-dashboard-cardHover text-slate-400 hover:text-white"
                            title="Copier le lien"
                            onClick={() => void copyLink(token)}
                          >
                            <Copy className="w-4 h-4" />
                          </button>
                          <button
                            className="p-1.5 rounded-lg hover:bg-dashboard-cardHover text-slate-400 hover:text-white"
                            title="Ouvrir"
                            onClick={() => window.open(`/portal/st/${token}`, "_blank")}
                          >
                            <ExternalLink className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Offers */}
            <div className="glass-card p-5">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-slate-400" />
                <h3 className="text-sm font-semibold text-white">Offres ({offers.length})</h3>
              </div>
              {offers.length === 0 ? (
                <p className="text-xs text-slate-600 mt-3">Aucune offre recue pour le moment</p>
              ) : (
                <div className="mt-3 space-y-2">
                  {offers.map((o: any) => {
                    const cfg = offerStatusCfg[o.status] || { label: o.status, class: "badge-blue" };
                    const amount = Number(o.amount_ttc ?? o.amount_ht ?? 0);
                    const isSelected = o.status === "selected";
                    return (
                      <div
                        key={o.id}
                        className={clsx(
                          "flex items-center justify-between gap-3 p-3 rounded-xl border",
                          isSelected
                            ? "bg-green-500/5 border-green-500/20"
                            : "bg-dashboard-card border-dashboard-border"
                        )}
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-white truncate">{o.supplier?.name || "Sous-traitant"}</p>
                          <div className="flex items-center gap-2 mt-1">
                            <span className={cfg.class}>{cfg.label}</span>
                            <span className="text-xs text-slate-400 font-semibold">{formatCurrency(amount)}</span>
                          </div>
                          {o.notes ? <p className="text-[11px] text-slate-600 mt-1 truncate">{o.notes}</p> : null}
                        </div>
                        <div className="flex items-center gap-2">
                          {o.document?.file_url ? (
                            <button
                              className="btn-secondary text-xs"
                              onClick={() => window.open(o.document.file_url, "_blank")}
                            >
                              PDF <ArrowUpRight className="w-3.5 h-3.5" />
                            </button>
                          ) : null}
                          {!isSelected && (
                            <button
                              className="btn-primary text-xs"
                              onClick={() => void selectOffer(o.id)}
                              disabled={busySelect === o.id}
                            >
                              {busySelect === o.id ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                <CheckCircle2 className="w-4 h-4" />
                              )}
                              Choisir gagnant
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
              <div className="mt-4 text-[11px] text-slate-600">
                La selection du gagnant met a jour le lot (cout) et active le planning (evenement) automatiquement.
              </div>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
