"use client";

import React, { useState, useMemo } from "react";
import {
  Plus,
  Search,
  FileText,
  TrendingUp,
  TrendingDown,
  ArrowUpDown,
  Clock,
  Check,
  X,
  AlertTriangle,
  Eye,
  Edit3,
  Trash2,
  Building2,
  Calendar,
  DollarSign,
  Filter,
  ChevronDown,
  FileSignature,
  Send,
} from "lucide-react";
import { clsx } from "clsx";

interface Avenant {
  id: string;
  reference: string;
  projectName: string;
  clientName: string;
  title: string;
  description: string;
  type: "ajout" | "suppression" | "modification";
  status: "brouillon" | "envoye" | "accepte" | "refuse" | "en_discussion";
  amount: number;
  originalAmount: number;
  impactDelai: number; // jours
  createdAt: string;
  updatedAt: string;
  lots: string[];
  motif: string;
}

const STATUS_CONFIG = {
  brouillon: { label: "Brouillon", color: "bg-slate-100 text-slate-600 border-slate-200", icon: FileText },
  envoye: { label: "Envoyé", color: "bg-blue-50 text-blue-600 border-blue-200", icon: Send },
  en_discussion: { label: "En discussion", color: "bg-orange-50 text-orange-600 border-orange-200", icon: Clock },
  accepte: { label: "Accepté", color: "bg-green-50 text-green-600 border-green-200", icon: Check },
  refuse: { label: "Refusé", color: "bg-red-50 text-red-600 border-red-200", icon: X },
};

const TYPE_CONFIG = {
  ajout: { label: "Ajout", color: "bg-emerald-50 text-emerald-600", icon: TrendingUp },
  suppression: { label: "Suppression", color: "bg-red-50 text-red-600", icon: TrendingDown },
  modification: { label: "Modification", color: "bg-blue-50 text-blue-600", icon: ArrowUpDown },
};

const DEMO_AVENANTS: Avenant[] = [
  {
    id: "1",
    reference: "AV-2026-001",
    projectName: "Villa Moderno",
    clientName: "Famille Dupont",
    title: "Ajout pergola bioclimatique",
    description: "Le client souhaite ajouter une pergola bioclimatique de 24m² en terrasse arrière avec éclairage LED intégré et store latéral.",
    type: "ajout",
    status: "accepte",
    amount: 12500,
    originalAmount: 285000,
    impactDelai: 14,
    createdAt: "2026-02-15",
    updatedAt: "2026-03-02",
    lots: ["Gros œuvre", "Menuiserie ext.", "Électricité"],
    motif: "Demande client",
  },
  {
    id: "2",
    reference: "AV-2026-002",
    projectName: "Villa Moderno",
    clientName: "Famille Dupont",
    title: "Modification plan cuisine",
    description: "Réagencement complet de la cuisine : déplacement îlot central, ajout colonne four, modification arrivées eau et électricité.",
    type: "modification",
    status: "en_discussion",
    amount: 4200,
    originalAmount: 285000,
    impactDelai: 7,
    createdAt: "2026-03-01",
    updatedAt: "2026-03-18",
    lots: ["Plomberie", "Électricité", "Cuisine"],
    motif: "Demande client",
  },
  {
    id: "3",
    reference: "AV-2026-003",
    projectName: "Résidence Panorama",
    clientName: "SCI Panorama",
    title: "Suppression garage souterrain lot B",
    description: "Suppression de 3 emplacements parking souterrain du lot B, remplacés par un local vélo couvert.",
    type: "suppression",
    status: "accepte",
    amount: -18000,
    originalAmount: 890000,
    impactDelai: -10,
    createdAt: "2026-02-20",
    updatedAt: "2026-03-05",
    lots: ["Gros œuvre", "Terrassement"],
    motif: "Optimisation budget",
  },
  {
    id: "4",
    reference: "AV-2026-004",
    projectName: "Villa Moderno",
    clientName: "Famille Dupont",
    title: "Upgrade système domotique KNX",
    description: "Passage du pack domotique Basic au pack Premium : ajout contrôle vocal, caméras, serrure connectée.",
    type: "ajout",
    status: "envoye",
    amount: 6800,
    originalAmount: 285000,
    impactDelai: 3,
    createdAt: "2026-03-10",
    updatedAt: "2026-03-15",
    lots: ["Électricité", "Domotique"],
    motif: "Demande client",
  },
  {
    id: "5",
    reference: "AV-2026-005",
    projectName: "Résidence Panorama",
    clientName: "SCI Panorama",
    title: "Ajout panneaux photovoltaïques",
    description: "Installation de 20 panneaux PV 400W en toiture avec onduleur hybride et batterie de stockage 10kWh.",
    type: "ajout",
    status: "brouillon",
    amount: 15400,
    originalAmount: 890000,
    impactDelai: 5,
    createdAt: "2026-03-18",
    updatedAt: "2026-03-19",
    lots: ["Toiture", "Électricité"],
    motif: "Proposition entreprise",
  },
  {
    id: "6",
    reference: "AV-2026-006",
    projectName: "Villa Moderno",
    clientName: "Famille Dupont",
    title: "Remplacement menuiseries alu par PVC",
    description: "Le client souhaite remplacer les châssis alu par du PVC pour raison budgétaire. Concerne 12 châssis.",
    type: "modification",
    status: "refuse",
    amount: -3200,
    originalAmount: 285000,
    impactDelai: 0,
    createdAt: "2026-01-25",
    updatedAt: "2026-02-10",
    lots: ["Menuiserie ext."],
    motif: "Optimisation budget",
  },
];

export default function AvenantsPage() {
  const [avenants] = useState<Avenant[]>(DEMO_AVENANTS);
  const [selectedStatus, setSelectedStatus] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [showAddModal, setShowAddModal] = useState(false);
  const [selectedAvenant, setSelectedAvenant] = useState<Avenant | null>(null);

  const filteredAvenants = useMemo(() => {
    return avenants.filter((av) => {
      if (selectedStatus && av.status !== selectedStatus) return false;
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        return (
          av.title.toLowerCase().includes(q) ||
          av.reference.toLowerCase().includes(q) ||
          av.projectName.toLowerCase().includes(q) ||
          av.clientName.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [avenants, selectedStatus, searchQuery]);

  const stats = useMemo(() => {
    const total = avenants.length;
    const accepted = avenants.filter((a) => a.status === "accepte");
    const totalImpact = accepted.reduce((sum, a) => sum + a.amount, 0);
    const totalDelaiImpact = accepted.reduce((sum, a) => sum + a.impactDelai, 0);
    const pending = avenants.filter((a) => ["envoye", "en_discussion", "brouillon"].includes(a.status)).length;
    return { total, totalImpact, totalDelaiImpact, pending };
  }, [avenants]);

  return (
    <div className="space-y-6">
      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div
          className="rounded-2xl border p-5"
          style={{
            backgroundColor: "rgb(var(--bg-secondary))",
            borderColor: "rgb(var(--border-color))",
          }}
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-500 flex items-center justify-center">
              <FileSignature className="w-5 h-5 text-white" />
            </div>
            <div>
              <p className="text-xs font-medium" style={{ color: "rgb(var(--text-muted))" }}>
                Total avenants
              </p>
              <p className="text-2xl font-bold" style={{ color: "rgb(var(--text-primary))" }}>
                {stats.total}
              </p>
            </div>
          </div>
        </div>

        <div
          className="rounded-2xl border p-5"
          style={{
            backgroundColor: "rgb(var(--bg-secondary))",
            borderColor: "rgb(var(--border-color))",
          }}
        >
          <div className="flex items-center gap-3">
            <div className={clsx(
              "w-10 h-10 rounded-xl flex items-center justify-center",
              stats.totalImpact >= 0
                ? "bg-gradient-to-br from-emerald-500 to-green-500"
                : "bg-gradient-to-br from-red-500 to-rose-500"
            )}>
              {stats.totalImpact >= 0 ? (
                <TrendingUp className="w-5 h-5 text-white" />
              ) : (
                <TrendingDown className="w-5 h-5 text-white" />
              )}
            </div>
            <div>
              <p className="text-xs font-medium" style={{ color: "rgb(var(--text-muted))" }}>
                Impact financier
              </p>
              <p className={clsx("text-2xl font-bold", stats.totalImpact >= 0 ? "text-emerald-600" : "text-red-600")}>
                {stats.totalImpact >= 0 ? "+" : ""}{stats.totalImpact.toLocaleString("fr-BE")} €
              </p>
            </div>
          </div>
        </div>

        <div
          className="rounded-2xl border p-5"
          style={{
            backgroundColor: "rgb(var(--bg-secondary))",
            borderColor: "rgb(var(--border-color))",
          }}
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 flex items-center justify-center">
              <Calendar className="w-5 h-5 text-white" />
            </div>
            <div>
              <p className="text-xs font-medium" style={{ color: "rgb(var(--text-muted))" }}>
                Impact délai
              </p>
              <p className="text-2xl font-bold" style={{ color: "rgb(var(--text-primary))" }}>
                {stats.totalDelaiImpact > 0 ? "+" : ""}{stats.totalDelaiImpact} jours
              </p>
            </div>
          </div>
        </div>

        <div
          className="rounded-2xl border p-5"
          style={{
            backgroundColor: "rgb(var(--bg-secondary))",
            borderColor: "rgb(var(--border-color))",
          }}
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-yellow-500 to-orange-500 flex items-center justify-center">
              <AlertTriangle className="w-5 h-5 text-white" />
            </div>
            <div>
              <p className="text-xs font-medium" style={{ color: "rgb(var(--text-muted))" }}>
                En attente
              </p>
              <p className="text-2xl font-bold" style={{ color: "rgb(var(--text-primary))" }}>
                {stats.pending}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4" style={{ color: "rgb(var(--text-muted))" }} />
          <input
            type="text"
            placeholder="Rechercher un avenant..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="input-field pl-10"
          />
        </div>

        <div className="flex items-center gap-1 rounded-xl border p-1" style={{ borderColor: "rgb(var(--border-color))" }}>
          {Object.entries(STATUS_CONFIG).map(([key, config]) => (
            <button
              key={key}
              onClick={() => setSelectedStatus(selectedStatus === key ? null : key)}
              className={clsx(
                "px-3 py-1.5 rounded-lg text-xs font-medium transition-all",
                selectedStatus === key
                  ? "bg-blue-500 text-white shadow-sm"
                  : "hover:bg-slate-100"
              )}
              style={{
                color: selectedStatus === key ? undefined : "rgb(var(--text-muted))",
              }}
            >
              {config.label}
            </button>
          ))}
        </div>

        <button onClick={() => setShowAddModal(true)} className="btn-primary">
          <Plus className="w-4 h-4" />
          Nouvel avenant
        </button>
      </div>

      {/* Avenants List */}
      <div className="space-y-3">
        {filteredAvenants.map((avenant) => {
          const statusConf = STATUS_CONFIG[avenant.status];
          const typeConf = TYPE_CONFIG[avenant.type];
          const StatusIcon = statusConf.icon;
          const TypeIcon = typeConf.icon;

          return (
            <div
              key={avenant.id}
              className="rounded-2xl border p-5 hover:shadow-md transition-all duration-200 group cursor-pointer"
              style={{
                backgroundColor: "rgb(var(--bg-secondary))",
                borderColor: "rgb(var(--border-color))",
              }}
              onClick={() => setSelectedAvenant(avenant)}
            >
              <div className="flex items-start gap-4">
                {/* Type icon */}
                <div className={clsx(
                  "w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0",
                  avenant.amount >= 0 ? "bg-emerald-100" : "bg-red-100"
                )}>
                  <TypeIcon className={clsx("w-5 h-5", avenant.amount >= 0 ? "text-emerald-600" : "text-red-600")} />
                </div>

                {/* Content */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono" style={{ color: "rgb(var(--text-muted))" }}>
                          {avenant.reference}
                        </span>
                        <span className={clsx("inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border", statusConf.color)}>
                          <StatusIcon className="w-3 h-3" />
                          {statusConf.label}
                        </span>
                        <span className={clsx("text-[10px] font-bold px-2 py-0.5 rounded-full", typeConf.color)}>
                          {typeConf.label}
                        </span>
                      </div>
                      <h3 className="text-sm font-semibold mt-1" style={{ color: "rgb(var(--text-primary))" }}>
                        {avenant.title}
                      </h3>
                      <p className="text-xs mt-1 line-clamp-1" style={{ color: "rgb(var(--text-muted))" }}>
                        {avenant.description}
                      </p>
                    </div>

                    <div className="text-right flex-shrink-0">
                      <p className={clsx(
                        "text-lg font-bold",
                        avenant.amount >= 0 ? "text-emerald-600" : "text-red-600"
                      )}>
                        {avenant.amount >= 0 ? "+" : ""}{avenant.amount.toLocaleString("fr-BE")} €
                      </p>
                      {avenant.impactDelai !== 0 && (
                        <p className="text-xs" style={{ color: "rgb(var(--text-muted))" }}>
                          {avenant.impactDelai > 0 ? "+" : ""}{avenant.impactDelai} jours
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 mt-3 text-xs" style={{ color: "rgb(var(--text-muted))" }}>
                    <span className="flex items-center gap-1">
                      <Building2 className="w-3 h-3" />
                      {avenant.projectName}
                    </span>
                    <span>{avenant.clientName}</span>
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3 h-3" />
                      {new Date(avenant.updatedAt).toLocaleDateString("fr-BE")}
                    </span>
                    <div className="flex items-center gap-1">
                      {avenant.lots.map((lot) => (
                        <span
                          key={lot}
                          className="px-2 py-0.5 rounded-md text-[10px] font-medium"
                          style={{
                            backgroundColor: "rgb(var(--bg-primary))",
                            color: "rgb(var(--text-secondary))",
                          }}
                        >
                          {lot}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button
                    className="p-1.5 rounded-lg hover:bg-slate-100 transition-colors"
                    title="Modifier"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <Edit3 className="w-3.5 h-3.5" style={{ color: "rgb(var(--text-muted))" }} />
                  </button>
                  <button
                    className="p-1.5 rounded-lg hover:bg-red-50 transition-colors"
                    title="Supprimer"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <Trash2 className="w-3.5 h-3.5 text-red-400" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}

        {filteredAvenants.length === 0 && (
          <div
            className="rounded-2xl border p-12 text-center"
            style={{
              backgroundColor: "rgb(var(--bg-secondary))",
              borderColor: "rgb(var(--border-color))",
            }}
          >
            <FileSignature className="w-12 h-12 mx-auto mb-3" style={{ color: "rgb(var(--text-muted))" }} />
            <h3 className="text-sm font-semibold mb-1" style={{ color: "rgb(var(--text-primary))" }}>
              Aucun avenant trouvé
            </h3>
            <p className="text-xs" style={{ color: "rgb(var(--text-muted))" }}>
              {searchQuery ? "Essayez d'ajuster votre recherche" : "Créez votre premier avenant"}
            </p>
          </div>
        )}
      </div>

      {/* Detail Modal */}
      {selectedAvenant && (
        <AvenantDetailModal avenant={selectedAvenant} onClose={() => setSelectedAvenant(null)} />
      )}

      {/* Add Modal */}
      {showAddModal && (
        <AddAvenantModal onClose={() => setShowAddModal(false)} />
      )}
    </div>
  );
}

function AvenantDetailModal({ avenant, onClose }: { avenant: Avenant; onClose: () => void }) {
  const statusConf = STATUS_CONFIG[avenant.status];
  const typeConf = TYPE_CONFIG[avenant.type];
  const StatusIcon = statusConf.icon;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
      <div
        className="w-full max-w-2xl rounded-2xl border shadow-xl max-h-[90vh] overflow-y-auto"
        style={{
          backgroundColor: "rgb(var(--bg-secondary))",
          borderColor: "rgb(var(--border-color))",
        }}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b" style={{ borderColor: "rgb(var(--border-color))" }}>
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-xs font-mono" style={{ color: "rgb(var(--text-muted))" }}>
                {avenant.reference}
              </span>
              <span className={clsx("inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1 rounded-lg border", statusConf.color)}>
                <StatusIcon className="w-3 h-3" />
                {statusConf.label}
              </span>
            </div>
            <h2 className="text-lg font-bold" style={{ color: "rgb(var(--text-primary))" }}>
              {avenant.title}
            </h2>
          </div>
          <button onClick={onClose} className="p-2 rounded-lg hover:bg-slate-100">
            <X className="w-5 h-5" style={{ color: "rgb(var(--text-muted))" }} />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-6">
          {/* Info grid */}
          <div className="grid grid-cols-2 gap-4">
            <div className="rounded-xl p-3" style={{ backgroundColor: "rgb(var(--bg-primary))" }}>
              <p className="text-xs font-medium mb-1" style={{ color: "rgb(var(--text-muted))" }}>Chantier</p>
              <p className="text-sm font-semibold" style={{ color: "rgb(var(--text-primary))" }}>{avenant.projectName}</p>
            </div>
            <div className="rounded-xl p-3" style={{ backgroundColor: "rgb(var(--bg-primary))" }}>
              <p className="text-xs font-medium mb-1" style={{ color: "rgb(var(--text-muted))" }}>Client</p>
              <p className="text-sm font-semibold" style={{ color: "rgb(var(--text-primary))" }}>{avenant.clientName}</p>
            </div>
            <div className="rounded-xl p-3" style={{ backgroundColor: "rgb(var(--bg-primary))" }}>
              <p className="text-xs font-medium mb-1" style={{ color: "rgb(var(--text-muted))" }}>Montant contrat initial</p>
              <p className="text-sm font-semibold" style={{ color: "rgb(var(--text-primary))" }}>{avenant.originalAmount.toLocaleString("fr-BE")} €</p>
            </div>
            <div className="rounded-xl p-3" style={{ backgroundColor: "rgb(var(--bg-primary))" }}>
              <p className="text-xs font-medium mb-1" style={{ color: "rgb(var(--text-muted))" }}>Impact avenant</p>
              <p className={clsx("text-sm font-bold", avenant.amount >= 0 ? "text-emerald-600" : "text-red-600")}>
                {avenant.amount >= 0 ? "+" : ""}{avenant.amount.toLocaleString("fr-BE")} €
                <span className="text-xs font-normal ml-1" style={{ color: "rgb(var(--text-muted))" }}>
                  ({((avenant.amount / avenant.originalAmount) * 100).toFixed(1)}%)
                </span>
              </p>
            </div>
          </div>

          {/* Description */}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider mb-2" style={{ color: "rgb(var(--text-muted))" }}>
              Description
            </h3>
            <p className="text-sm leading-relaxed" style={{ color: "rgb(var(--text-secondary))" }}>
              {avenant.description}
            </p>
          </div>

          {/* Lots impactés */}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider mb-2" style={{ color: "rgb(var(--text-muted))" }}>
              Lots impactés
            </h3>
            <div className="flex flex-wrap gap-2">
              {avenant.lots.map((lot) => (
                <span
                  key={lot}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium border"
                  style={{
                    backgroundColor: "rgb(var(--bg-primary))",
                    borderColor: "rgb(var(--border-color))",
                    color: "rgb(var(--text-secondary))",
                  }}
                >
                  {lot}
                </span>
              ))}
            </div>
          </div>

          {/* Impact délai */}
          {avenant.impactDelai !== 0 && (
            <div className="flex items-center gap-3 p-3 rounded-xl border" style={{ borderColor: "rgb(var(--border-color))" }}>
              <Calendar className="w-5 h-5" style={{ color: "rgb(var(--text-muted))" }} />
              <div>
                <p className="text-xs font-medium" style={{ color: "rgb(var(--text-muted))" }}>Impact sur le délai</p>
                <p className="text-sm font-semibold" style={{ color: "rgb(var(--text-primary))" }}>
                  {avenant.impactDelai > 0 ? "+" : ""}{avenant.impactDelai} jours ouvrables
                </p>
              </div>
            </div>
          )}

          {/* Timeline */}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider mb-2" style={{ color: "rgb(var(--text-muted))" }}>
              Historique
            </h3>
            <div className="space-y-2 text-xs" style={{ color: "rgb(var(--text-muted))" }}>
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-slate-400" />
                <span>Créé le {new Date(avenant.createdAt).toLocaleDateString("fr-BE")}</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-blue-500" />
                <span>Dernière mise à jour le {new Date(avenant.updatedAt).toLocaleDateString("fr-BE")}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 p-6 border-t" style={{ borderColor: "rgb(var(--border-color))" }}>
          <button onClick={onClose} className="btn-secondary">Fermer</button>
          {avenant.status === "brouillon" && (
            <button className="btn-primary">
              <Send className="w-4 h-4" />
              Envoyer au client
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function AddAvenantModal({ onClose }: { onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
      <div
        className="w-full max-w-lg rounded-2xl border shadow-xl p-6 max-h-[90vh] overflow-y-auto"
        style={{
          backgroundColor: "rgb(var(--bg-secondary))",
          borderColor: "rgb(var(--border-color))",
        }}
      >
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-bold" style={{ color: "rgb(var(--text-primary))" }}>
            Nouvel avenant
          </h2>
          <button onClick={onClose} className="p-1 rounded-lg hover:bg-slate-100">
            <X className="w-5 h-5" style={{ color: "rgb(var(--text-muted))" }} />
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <label className="text-xs font-medium mb-1.5 block" style={{ color: "rgb(var(--text-secondary))" }}>
              Chantier *
            </label>
            <select className="input-field">
              <option value="">Sélectionner un chantier</option>
              <option>Villa Moderno</option>
              <option>Résidence Panorama</option>
            </select>
          </div>

          <div>
            <label className="text-xs font-medium mb-1.5 block" style={{ color: "rgb(var(--text-secondary))" }}>
              Type d&apos;avenant
            </label>
            <div className="grid grid-cols-3 gap-2">
              {Object.entries(TYPE_CONFIG).map(([key, config]) => {
                const TypeIcon = config.icon;
                return (
                  <button
                    key={key}
                    className={clsx(
                      "flex items-center justify-center gap-2 p-2.5 rounded-xl border text-xs font-medium transition-all",
                      "hover:border-blue-400"
                    )}
                    style={{ borderColor: "rgb(var(--border-color))", color: "rgb(var(--text-secondary))" }}
                  >
                    <TypeIcon className="w-4 h-4" />
                    {config.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="text-xs font-medium mb-1.5 block" style={{ color: "rgb(var(--text-secondary))" }}>
              Titre *
            </label>
            <input type="text" className="input-field" placeholder="Titre de l'avenant" />
          </div>

          <div>
            <label className="text-xs font-medium mb-1.5 block" style={{ color: "rgb(var(--text-secondary))" }}>
              Description
            </label>
            <textarea className="input-field" rows={3} placeholder="Description détaillée des modifications..." />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium mb-1.5 block" style={{ color: "rgb(var(--text-secondary))" }}>
                Montant (€)
              </label>
              <input type="number" className="input-field" placeholder="0.00" />
            </div>
            <div>
              <label className="text-xs font-medium mb-1.5 block" style={{ color: "rgb(var(--text-secondary))" }}>
                Impact délai (jours)
              </label>
              <input type="number" className="input-field" placeholder="0" />
            </div>
          </div>

          <div>
            <label className="text-xs font-medium mb-1.5 block" style={{ color: "rgb(var(--text-secondary))" }}>
              Motif
            </label>
            <select className="input-field">
              <option>Demande client</option>
              <option>Proposition entreprise</option>
              <option>Contrainte technique</option>
              <option>Optimisation budget</option>
              <option>Mise en conformité</option>
            </select>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 mt-6 pt-4 border-t" style={{ borderColor: "rgb(var(--border-color))" }}>
          <button onClick={onClose} className="btn-secondary">Annuler</button>
          <button className="btn-primary">
            <Plus className="w-4 h-4" />
            Créer l&apos;avenant
          </button>
        </div>
      </div>
    </div>
  );
}
