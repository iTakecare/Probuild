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
  AlertTriangle,
  CreditCard,
  Loader2,
  Bell,
} from "lucide-react";
import { clsx } from "clsx";
import { useFactures, useFactureStats } from "@/lib/hooks/useFactures";
import { useAuth } from "@/lib/hooks/useAuth";
import { formatCurrency, formatDate, formatCurrencyCompact } from "@/lib/utils/format";
import { FACTURE_STATUS_CONFIG } from "@/lib/utils/constants";
import SearchInput from "@/components/ui/SearchInput";
import LoadingSkeleton from "@/components/ui/LoadingSkeleton";
import EmptyState from "@/components/ui/EmptyState";
import Pagination from "@/components/ui/Pagination";
import Modal from "@/components/ui/Modal";
import toast from "react-hot-toast";

const statusIcons: Record<string, React.ElementType> = {
  brouillon: FileText,
  envoyee: Send,
  payee: CheckCircle2,
  partielle: Clock,
  en_retard: AlertTriangle,
  annulee: XCircle,
};

export default function FacturesPage() {
  const router = useRouter();
  const { companyId } = useAuth();
  const [search, setSearch] = useState("");
  const [activeTab, setActiveTab] = useState("tous");
  const [page, setPage] = useState(1);

  // Email modal state
  const [emailModal, setEmailModal] = useState<{ facture: any } | null>(null);
  const [emailTo, setEmailTo] = useState("");
  const [emailSubject, setEmailSubject] = useState("");
  const [emailMessage, setEmailMessage] = useState("");
  const [sendingEmail, setSendingEmail] = useState(false);

  // Relance state
  const [relancingId, setRelancingId] = useState<string | null>(null);

  const statusFilter = activeTab === "tous" ? undefined : activeTab;

  const { data: facturesData, isLoading } = useFactures({
    search: search || undefined,
    status: statusFilter,
    page,
    limit: 20,
  });

  const { data: stats } = useFactureStats();

  const factures = facturesData?.data || [];
  const totalPages = facturesData?.totalPages || 1;
  const totalCount = facturesData?.count || 0;

  const tabs = [
    { id: "tous", label: "Toutes", count: stats?.total ?? 0 },
    { id: "brouillon", label: "Brouillons", count: stats?.brouillon ?? 0 },
    { id: "envoyee", label: "Envoy\u00e9es", count: stats?.envoyee ?? 0 },
    { id: "payee", label: "Pay\u00e9es", count: stats?.payee ?? 0 },
    { id: "en_retard", label: "En retard", count: stats?.en_retard ?? 0 },
  ];

  const openEmailModal = (facture: any) => {
    if (facture?.architect_required && facture?.architect_status !== "approved") {
      toast.error("Validation architecte requise avant envoi");
      return;
    }
    const clientEmail = facture.client?.email || "";
    setEmailTo(clientEmail);
    setEmailSubject(`Facture ${facture.reference || ""}`);
    setEmailMessage("Veuillez trouver ci-joint notre facture. N\u2019h\u00e9sitez pas \u00e0 nous contacter pour toute question.");
    setEmailModal({ facture });
  };

  const handleSendEmail = async () => {
    if (!emailModal) return;
    if (!emailTo.trim()) {
      toast.error("Adresse email requise");
      return;
    }

    setSendingEmail(true);
    try {
      const res = await fetch("/api/email/send-facture", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          facture_id: emailModal.facture.id,
          to_email: emailTo,
          subject: emailSubject,
          message: emailMessage,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      toast.success(data.pdf_attached ? "Facture envoy\u00e9e avec PDF joint" : "Email envoy\u00e9 (sans PDF)");
      setEmailModal(null);
    } catch (err: any) {
      toast.error(err.message || "Erreur lors de l\u2019envoi");
    } finally {
      setSendingEmail(false);
    }
  };

  const handleRelance = async (facture: any) => {
    setRelancingId(facture.id);
    try {
      const res = await fetch("/api/email/relance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ facture_id: facture.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      toast.success("Relance envoy\u00e9e");
    } catch (err: any) {
      toast.error(err.message || "Erreur lors de la relance");
    } finally {
      setRelancingId(null);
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
              <p className="text-xs text-slate-500">Total factur\u00e9</p>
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
                {formatCurrencyCompact(stats?.montant_paye ?? 0)}
              </p>
              <p className="text-xs text-slate-500">Montant encaiss\u00e9</p>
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
                {formatCurrencyCompact(stats?.montant_en_attente ?? 0)}
              </p>
              <p className="text-xs text-slate-500">En attente</p>
            </div>
          </div>
        </div>
        <div className="glass-card p-5">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-red-500/10 flex items-center justify-center">
              <AlertTriangle className="w-5 h-5 text-red-400" />
            </div>
            <div>
              <p className="text-2xl font-bold text-white">{stats?.en_retard ?? 0}</p>
              <p className="text-xs text-slate-500">Factures en retard</p>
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
          placeholder="Rechercher une facture..."
          className="w-72"
        />
        <button className="btn-primary" onClick={() => router.push("/factures/nouveau")}>
          <Plus className="w-4 h-4" />
          Nouvelle facture
        </button>
      </div>

      {/* Factures Table */}
      {isLoading ? (
        <LoadingSkeleton variant="table" count={8} />
      ) : factures.length === 0 ? (
        <EmptyState
          icon={CreditCard}
          title="Aucune facture"
          description={search ? "Aucune facture ne correspond \u00e0 votre recherche." : "Cr\u00e9ez votre premi\u00e8re facture ou convertissez un devis."}
          action={
            !search
              ? { label: "Nouvelle facture", onClick: () => router.push("/factures/nouveau"), icon: Plus }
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
                  <th className="text-left px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Client</th>
                  <th className="text-left px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Montant</th>
                  <th className="text-left px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Pay\u00e9</th>
                  <th className="text-left px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Statut</th>
                  <th className="text-left px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Architecte</th>
                  <th className="text-left px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">\u00c9ch\u00e9ance</th>
                  <th className="px-6 py-4"></th>
                </tr>
              </thead>
              <tbody>
                {factures.map((facture: any) => {
                  const config = (FACTURE_STATUS_CONFIG as Record<string, { label: string; class: string }>)[facture.status] || { label: facture.status, class: "badge-blue" };
                  const StatusIcon = statusIcons[facture.status] || FileText;
                  const badgeClass = config.class;
                  const amountPaid = facture.amount_paid || 0;
                  const totalTtc = facture.total_ttc || 0;
                  const isOverdue = facture.status === "en_retard" || facture.status === "envoyee";

                  return (
                    <tr
                      key={facture.id}
                      className="table-row group cursor-pointer"
                      onClick={() => router.push(`/factures/${facture.id}`)}
                    >
                      <td className="px-6 py-4">
                        <span className="text-sm font-mono font-semibold text-accent-blue">
                          {facture.reference || "\u2014"}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <p className="text-sm font-medium text-white">
                          {facture.client
                            ? `${facture.client.first_name} ${facture.client.last_name}`
                            : "\u2014"}
                        </p>
                        <p className="text-xs text-slate-500">
                          {facture.client?.company_name || "Particulier"}
                        </p>
                      </td>
                      <td className="px-6 py-4">
                        <span className="text-sm font-bold text-white">
                          {formatCurrency(totalTtc)}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <span className={clsx(
                          "text-sm font-semibold",
                          amountPaid >= totalTtc ? "text-green-400" : amountPaid > 0 ? "text-orange-400" : "text-slate-500"
                        )}>
                          {formatCurrency(amountPaid)}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <span className={clsx(badgeClass, "flex items-center gap-1.5 w-fit")}>
                          <StatusIcon className="w-3 h-3" />
                          {config.label}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        {facture.architect_required ? (
                          <span
                            className={clsx(
                              "text-[10px] font-bold px-2 py-0.5 rounded-full",
                              facture.architect_status === "approved"
                                ? "bg-green-500/10 text-green-400"
                                : facture.architect_status === "rejected"
                                ? "bg-red-500/10 text-red-400"
                                : facture.architect_status === "pending"
                                ? "bg-orange-500/10 text-orange-400"
                                : "bg-slate-500/10 text-slate-400"
                            )}
                          >
                            {facture.architect_status === "approved"
                              ? "Approuvee"
                              : facture.architect_status === "rejected"
                              ? "Rejetee"
                              : facture.architect_status === "pending"
                              ? "En attente"
                              : "Requise"}
                          </span>
                        ) : (
                          <span className="text-xs text-slate-600">—</span>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <span className="text-sm text-slate-500">
                          {facture.due_date ? formatDate(facture.due_date) : "\u2014"}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                          <button
                            className="p-1.5 rounded-lg hover:bg-dashboard-card text-slate-400 hover:text-white"
                            title="Aper\u00e7u PDF"
                            onClick={(e) => {
                              e.stopPropagation();
                              window.open(`/api/pdf/facture/${facture.id}`, "_blank");
                            }}
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            className="p-1.5 rounded-lg hover:bg-dashboard-card text-slate-400 hover:text-white"
                            title="T\u00e9l\u00e9charger PDF"
                            onClick={(e) => {
                              e.stopPropagation();
                              window.open(`/api/pdf/facture/${facture.id}?download=true`, "_blank");
                            }}
                          >
                            <Download className="w-4 h-4" />
                          </button>
                          <button
                            className="p-1.5 rounded-lg hover:bg-dashboard-card text-slate-400 hover:text-blue-400"
                            title="Envoyer par email"
                            onClick={(e) => {
                              e.stopPropagation();
                              openEmailModal(facture);
                            }}
                            disabled={facture?.architect_required && facture?.architect_status !== "approved"}
                          >
                            <Send className="w-4 h-4" />
                          </button>
                          {isOverdue && facture.status !== "payee" && (
                            <button
                              className="p-1.5 rounded-lg hover:bg-dashboard-card text-slate-400 hover:text-orange-400"
                              title="Envoyer une relance"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleRelance(facture);
                              }}
                              disabled={relancingId === facture.id}
                            >
                              {relancingId === facture.id ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                <Bell className="w-4 h-4" />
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
        title="Envoyer la facture par email"
        subtitle={emailModal ? `Facture ${emailModal.facture.reference || ""}` : ""}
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
              Le PDF de la facture sera g\u00e9n\u00e9r\u00e9 et joint automatiquement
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
