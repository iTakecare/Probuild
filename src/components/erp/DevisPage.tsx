"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  FileText,
  Plus,
  Send,
  Download,
  Eye,
  CheckCircle2,
  Clock,
  XCircle,
  Euro,
  TrendingUp,
  AlertTriangle,
  MoreHorizontal,
  ArrowRightLeft,
  Loader2,
} from "lucide-react";
import { clsx } from "clsx";
import { useDevisList, useDevisStats } from "@/lib/hooks/useDevis";
import { useAuth } from "@/lib/hooks/useAuth";
import { formatCurrency, formatDate, formatCurrencyCompact } from "@/lib/utils/format";
import { DEVIS_STATUS_CONFIG } from "@/lib/utils/constants";
import SearchInput from "@/components/ui/SearchInput";
import LoadingSkeleton from "@/components/ui/LoadingSkeleton";
import EmptyState from "@/components/ui/EmptyState";
import Pagination from "@/components/ui/Pagination";
import Modal from "@/components/ui/Modal";
import toast from "react-hot-toast";

export default function DevisPage() {
  const router = useRouter();
  const { companyId } = useAuth();
  const [search, setSearch] = useState("");
  const [activeTab, setActiveTab] = useState("tous");
  const [page, setPage] = useState(1);

  // Email modal state
  const [emailModal, setEmailModal] = useState<{ devis: any } | null>(null);
  const [emailTo, setEmailTo] = useState("");
  const [emailSubject, setEmailSubject] = useState("");
  const [emailMessage, setEmailMessage] = useState("");
  const [sendingEmail, setSendingEmail] = useState(false);

  // Convert modal state
  const [convertingId, setConvertingId] = useState<string | null>(null);

  const statusFilter = activeTab === "tous" ? undefined : activeTab;

  const { data: devisData, isLoading } = useDevisList({
    search: search || undefined,
    status: statusFilter,
    page,
    limit: 20,
  });

  const { data: stats } = useDevisStats();

  const devisList = devisData?.data || [];
  const totalPages = devisData?.totalPages || 1;
  const totalCount = devisData?.count || 0;

  const statusIcons: Record<string, React.ElementType> = {
    brouillon: FileText,
    envoye: Send,
    consulte: Eye,
    accepte: CheckCircle2,
    refuse: XCircle,
    expire: AlertTriangle,
    annule: XCircle,
  };

  const tabs = [
    { id: "tous", label: "Tous", count: stats?.total ?? 0 },
    { id: "brouillon", label: "Brouillons", count: stats?.brouillon ?? 0 },
    { id: "envoye", label: "Envoy\u00e9s", count: stats?.envoye ?? 0 },
    { id: "accepte", label: "Accept\u00e9s", count: stats?.accepte ?? 0 },
    { id: "refuse", label: "Refus\u00e9s", count: stats?.refuse ?? 0 },
  ];

  const acceptRate = stats && stats.total > 0 ? Math.round((stats.accepte / stats.total) * 100) : 0;

  const openEmailModal = (devis: any) => {
    const clientEmail = devis.client?.email || "";
    setEmailTo(clientEmail);
    setEmailSubject(`Devis ${devis.reference || ""}`);
    setEmailMessage("Veuillez trouver ci-joint notre devis pour votre projet. N\u2019h\u00e9sitez pas \u00e0 nous contacter pour toute question.");
    setEmailModal({ devis });
  };

  const handleSendEmail = async () => {
    if (!emailModal) return;
    if (!emailTo.trim()) {
      toast.error("Adresse email requise");
      return;
    }

    setSendingEmail(true);
    try {
      const res = await fetch("/api/email/send-devis", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          devis_id: emailModal.devis.id,
          to_email: emailTo,
          subject: emailSubject,
          message: emailMessage,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      toast.success(data.pdf_attached ? "Devis envoy\u00e9 avec PDF joint" : "Email envoy\u00e9 (sans PDF)");
      setEmailModal(null);
    } catch (err: any) {
      toast.error(err.message || "Erreur lors de l\u2019envoi");
    } finally {
      setSendingEmail(false);
    }
  };

  const handleConvertToFacture = async (devis: any) => {
    setConvertingId(devis.id);
    try {
      const res = await fetch("/api/devis/convert", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ devis_id: devis.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      toast.success("Devis converti en facture");
      router.push(`/factures/${data.facture_id}`);
    } catch (err: any) {
      toast.error(err.message || "Erreur lors de la conversion");
    } finally {
      setConvertingId(null);
    }
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Summary Stats */}
      <div className="grid grid-cols-4 gap-4">
        <div className="glass-card p-5">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-blue-500/10 flex items-center justify-center">
              <Euro className="w-5 h-5 text-blue-400" />
            </div>
            <div>
              <p className="text-2xl font-bold text-white">
                {formatCurrencyCompact(stats?.montant_total ?? 0)}
              </p>
              <p className="text-xs text-slate-500">Total devis en cours</p>
            </div>
          </div>
        </div>
        <div className="glass-card p-5">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-green-500/10 flex items-center justify-center">
              <CheckCircle2 className="w-5 h-5 text-green-400" />
            </div>
            <div>
              <p className="text-2xl font-bold text-white">
                {formatCurrencyCompact(stats?.montant_accepte ?? 0)}
              </p>
              <p className="text-xs text-slate-500">Devis accept\u00e9s</p>
            </div>
          </div>
        </div>
        <div className="glass-card p-5">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-orange-500/10 flex items-center justify-center">
              <Clock className="w-5 h-5 text-orange-400" />
            </div>
            <div>
              <p className="text-2xl font-bold text-white">
                {stats?.envoye ?? 0}
              </p>
              <p className="text-xs text-slate-500">En attente de r\u00e9ponse</p>
            </div>
          </div>
        </div>
        <div className="glass-card p-5">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-purple-500/10 flex items-center justify-center">
              <TrendingUp className="w-5 h-5 text-purple-400" />
            </div>
            <div>
              <p className="text-2xl font-bold text-white">{acceptRate}%</p>
              <p className="text-xs text-slate-500">Taux d&apos;acceptation</p>
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 p-1 bg-dashboard-card border border-dashboard-border rounded-xl w-fit">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => { setActiveTab(tab.id); setPage(1); }}
            className={clsx(
              "flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium transition-all",
              activeTab === tab.id
                ? "bg-accent-blue text-on-accent"
                : "text-slate-400 hover:text-white hover:bg-dashboard-cardHover"
            )}
          >
            {tab.label}
            <span
              className={clsx(
                "text-[10px] px-1.5 py-0.5 rounded-full font-bold",
                activeTab === tab.id ? "bg-white/20" : "bg-dashboard-border"
              )}
            >
              {tab.count}
            </span>
          </button>
        ))}
      </div>

      {/* Controls */}
      <div className="flex items-center justify-between">
        <SearchInput
          value={search}
          onChange={(val) => { setSearch(val); setPage(1); }}
          placeholder="Rechercher un devis..."
          className="w-72"
        />
        <button className="btn-primary" onClick={() => router.push("/devis/nouveau")}>
          <Plus className="w-4 h-4" />
          Nouveau devis
        </button>
      </div>

      {/* Devis Table */}
      {isLoading ? (
        <LoadingSkeleton variant="table" count={8} />
      ) : devisList.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="Aucun devis"
          description={search ? "Aucun devis ne correspond \u00e0 votre recherche." : "Cr\u00e9ez votre premier devis pour commencer."}
          action={
            !search
              ? { label: "Nouveau devis", onClick: () => router.push("/devis/nouveau"), icon: Plus }
              : undefined
          }
        />
      ) : (
        <>
          <div className="glass-card overflow-hidden">
            <table className="w-full">
              <thead>
                <tr className="border-b border-dashboard-border">
                  <th className="text-left px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">R\u00e9f\u00e9rence</th>
                  <th className="text-left px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Client / Projet</th>
                  <th className="text-left px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Montant</th>
                  <th className="text-left px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Statut</th>
                  <th className="text-left px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Date</th>
                  <th className="text-left px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Validit\u00e9</th>
                  <th className="px-6 py-4"></th>
                </tr>
              </thead>
              <tbody>
                {devisList.map((devis: any) => {
                  const config = (DEVIS_STATUS_CONFIG as Record<string, { label: string; class: string }>)[devis.status] || { label: devis.status, class: "badge-blue" };
                  const StatusIcon = statusIcons[devis.status] || FileText;
                  const badgeClass = config.class;
                  return (
                    <tr
                      key={devis.id}
                      className="table-row group cursor-pointer"
                      onClick={() => router.push(`/devis/${devis.id}`)}
                    >
                      <td className="px-6 py-4">
                        <span className="text-sm font-mono font-semibold text-accent-blue">
                          {devis.reference || "\u2014"}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <p className="text-sm font-medium text-white">
                          {devis.client
                            ? `${devis.client.first_name} ${devis.client.last_name}`
                            : "\u2014"}
                        </p>
                        <p className="text-xs text-slate-500">{devis.subject || "\u2014"}</p>
                      </td>
                      <td className="px-6 py-4">
                        <span className="text-sm font-bold text-white">
                          {formatCurrency(devis.total_ttc || 0)}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <span className={clsx(badgeClass, "flex items-center gap-1.5 w-fit")}>
                          <StatusIcon className="w-3 h-3" />
                          {config.label}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <span className="text-sm text-slate-400">
                          {devis.created_at ? formatDate(devis.created_at) : "\u2014"}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <span className="text-sm text-slate-500">
                          {devis.valid_until ? formatDate(devis.valid_until) : "\u2014"}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                          <button
                            className="p-1.5 rounded-lg hover:bg-dashboard-card text-slate-400 hover:text-white"
                            title="Aper\u00e7u PDF"
                            onClick={(e) => {
                              e.stopPropagation();
                              window.open(`/api/pdf/devis/${devis.id}`, "_blank");
                            }}
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            className="p-1.5 rounded-lg hover:bg-dashboard-card text-slate-400 hover:text-white"
                            title="T\u00e9l\u00e9charger PDF"
                            onClick={(e) => {
                              e.stopPropagation();
                              window.open(`/api/pdf/devis/${devis.id}?download=true`, "_blank");
                            }}
                          >
                            <Download className="w-4 h-4" />
                          </button>
                          <button
                            className="p-1.5 rounded-lg hover:bg-dashboard-card text-slate-400 hover:text-blue-400"
                            title="Envoyer par email"
                            onClick={(e) => {
                              e.stopPropagation();
                              openEmailModal(devis);
                            }}
                          >
                            <Send className="w-4 h-4" />
                          </button>
                          {devis.status === "accepte" && (
                            <button
                              className="p-1.5 rounded-lg hover:bg-dashboard-card text-slate-400 hover:text-green-400"
                              title="Convertir en facture"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleConvertToFacture(devis);
                              }}
                              disabled={convertingId === devis.id}
                            >
                              {convertingId === devis.id ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                <ArrowRightLeft className="w-4 h-4" />
                              )}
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
            <Pagination
              page={page}
              totalPages={totalPages}
              totalCount={totalCount}
              onPageChange={setPage}
            />
          )}
        </>
      )}

      {/* Email Modal */}
      <Modal
        isOpen={!!emailModal}
        onClose={() => setEmailModal(null)}
        title="Envoyer le devis par email"
        subtitle={emailModal ? `Devis ${emailModal.devis.reference || ""}` : ""}
        size="md"
      >
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">
              Destinataire *
            </label>
            <input
              type="email"
              value={emailTo}
              onChange={(e) => setEmailTo(e.target.value)}
              placeholder="email@client.com"
              className="input-field w-full"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">
              Objet
            </label>
            <input
              type="text"
              value={emailSubject}
              onChange={(e) => setEmailSubject(e.target.value)}
              className="input-field w-full"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">
              Message
            </label>
            <textarea
              value={emailMessage}
              onChange={(e) => setEmailMessage(e.target.value)}
              rows={4}
              className="input-field w-full resize-none"
            />
          </div>
          <div className="bg-dashboard-card/50 rounded-lg p-3 border border-dashboard-border">
            <p className="text-[10px] text-slate-500 flex items-center gap-1.5">
              <FileText className="w-3 h-3" />
              Le PDF du devis sera g\u00e9n\u00e9r\u00e9 et joint automatiquement
            </p>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button onClick={() => setEmailModal(null)} className="btn-secondary text-sm">
              Annuler
            </button>
            <button
              onClick={handleSendEmail}
              disabled={sendingEmail}
              className="btn-primary text-sm"
            >
              {sendingEmail ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              Envoyer
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
