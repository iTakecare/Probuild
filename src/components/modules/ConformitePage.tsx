"use client";

import React, { useState } from "react";
import {
  Shield,
  Search,
  CheckCircle2,
  XCircle,
  Clock,
  AlertTriangle,
  ExternalLink,
  Building2,
  FileText,
  RefreshCw,
  ChevronRight,
  Info,
  BadgeCheck,
  Scale,
} from "lucide-react";
import { clsx } from "clsx";

interface ConformiteCheck {
  id: string;
  type: "onss" | "bce" | "moniteur" | "agrement" | "assurance";
  entityName: string;
  entityNumber: string;
  status: "conforme" | "non_conforme" | "en_cours" | "expire" | "inconnu";
  lastChecked: string;
  expiresAt?: string;
  details: string;
  projectName?: string;
}

const TYPE_CONFIG = {
  onss: {
    label: "ONSS",
    fullLabel: "Attestation ONSS",
    description: "Vérification de la situation sociale auprès de l'ONSS",
    icon: Shield,
    color: "from-blue-500 to-blue-600",
    url: "https://www.socialsecurity.be",
  },
  bce: {
    label: "BCE",
    fullLabel: "Banque-Carrefour des Entreprises",
    description: "Vérification de l'inscription et du statut de l'entreprise",
    icon: Building2,
    color: "from-indigo-500 to-indigo-600",
    url: "https://kbopub.economie.fgov.be",
  },
  moniteur: {
    label: "Moniteur belge",
    fullLabel: "Moniteur belge",
    description: "Publications officielles et statuts de l'entreprise",
    icon: FileText,
    color: "from-slate-500 to-slate-600",
    url: "https://www.ejustice.just.fgov.be/cgi/welcome.pl",
  },
  agrement: {
    label: "Agrément",
    fullLabel: "Agrément professionnel",
    description: "Vérification des agréments et certifications sectorielles",
    icon: BadgeCheck,
    color: "from-emerald-500 to-emerald-600",
    url: "#",
  },
  assurance: {
    label: "Assurance",
    fullLabel: "Assurance décennale / RC",
    description: "Vérification de la couverture d'assurance professionnelle",
    icon: Scale,
    color: "from-amber-500 to-amber-600",
    url: "#",
  },
};

const STATUS_CONFIG = {
  conforme: { label: "Conforme", color: "bg-green-50 text-green-600 border-green-200", icon: CheckCircle2 },
  non_conforme: { label: "Non conforme", color: "bg-red-50 text-red-600 border-red-200", icon: XCircle },
  en_cours: { label: "Vérification en cours", color: "bg-blue-50 text-blue-600 border-blue-200", icon: Clock },
  expire: { label: "Expiré", color: "bg-orange-50 text-orange-600 border-orange-200", icon: AlertTriangle },
  inconnu: { label: "Non vérifié", color: "bg-slate-100 text-slate-500 border-slate-200", icon: Info },
};

const DEMO_CHECKS: ConformiteCheck[] = [
  {
    id: "1",
    type: "onss",
    entityName: "Menuiserie Martin SPRL",
    entityNumber: "0123.456.789",
    status: "conforme",
    lastChecked: "2026-03-15",
    expiresAt: "2026-06-30",
    details: "Attestation valide. Aucune dette sociale. Trimestre 2025-Q4 OK.",
    projectName: "Villa Moderno",
  },
  {
    id: "2",
    type: "onss",
    entityName: "Électricité Duval SA",
    entityNumber: "0987.654.321",
    status: "non_conforme",
    lastChecked: "2026-03-10",
    details: "Dettes ONSS détectées. Retard de cotisation Q3-2025. Montant: 4 520 €.",
    projectName: "Résidence Panorama",
  },
  {
    id: "3",
    type: "bce",
    entityName: "Menuiserie Martin SPRL",
    entityNumber: "0123.456.789",
    status: "conforme",
    lastChecked: "2026-03-14",
    details: "Entreprise active. Activité principale: 4332 - Menuiserie. Siège social: Rue de la Forge 12, 1000 Bruxelles.",
  },
  {
    id: "4",
    type: "bce",
    entityName: "Toitures Leblanc SPRL",
    entityNumber: "0456.789.123",
    status: "conforme",
    lastChecked: "2026-03-12",
    details: "Entreprise active. Activité: 4391 - Travaux de couverture.",
  },
  {
    id: "5",
    type: "moniteur",
    entityName: "Électricité Duval SA",
    entityNumber: "0987.654.321",
    status: "conforme",
    lastChecked: "2026-03-08",
    details: "Dernière publication: 15/01/2026 - Modification des statuts (augmentation capital).",
  },
  {
    id: "6",
    type: "agrement",
    entityName: "Chauffage Peeters SPRL",
    entityNumber: "AGR-2024-1234",
    status: "expire",
    lastChecked: "2026-03-05",
    expiresAt: "2026-02-28",
    details: "Agrément installation gaz expiré le 28/02/2026. Renouvellement en cours.",
    projectName: "Villa Moderno",
  },
  {
    id: "7",
    type: "assurance",
    entityName: "Menuiserie Martin SPRL",
    entityNumber: "POL-RC-2025-789",
    status: "conforme",
    lastChecked: "2026-03-01",
    expiresAt: "2027-01-01",
    details: "RC Pro et Décennale via AXA Belgium. Couverture: 2 500 000 €. Valide jusqu'au 01/01/2027.",
  },
  {
    id: "8",
    type: "assurance",
    entityName: "Toitures Leblanc SPRL",
    entityNumber: "POL-RC-2025-456",
    status: "inconnu",
    lastChecked: "",
    details: "Attestation d'assurance non encore demandée.",
    projectName: "Résidence Panorama",
  },
];

export default function ConformitePage() {
  const [checks] = useState<ConformiteCheck[]>(DEMO_CHECKS);
  const [selectedType, setSelectedType] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [showVerifyModal, setShowVerifyModal] = useState(false);

  const filteredChecks = checks.filter((c) => {
    if (selectedType && c.type !== selectedType) return false;
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      return (
        c.entityName.toLowerCase().includes(q) ||
        c.entityNumber.toLowerCase().includes(q) ||
        c.details.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const stats = {
    total: checks.length,
    conforme: checks.filter((c) => c.status === "conforme").length,
    nonConforme: checks.filter((c) => c.status === "non_conforme").length,
    expire: checks.filter((c) => c.status === "expire").length,
    inconnu: checks.filter((c) => c.status === "inconnu").length,
  };

  return (
    <div className="space-y-6">
      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <div
          className="rounded-2xl border p-4"
          style={{ backgroundColor: "rgb(var(--bg-secondary))", borderColor: "rgb(var(--border-color))" }}
        >
          <p className="text-xs font-medium" style={{ color: "rgb(var(--text-muted))" }}>Total vérifications</p>
          <p className="text-2xl font-bold mt-1" style={{ color: "rgb(var(--text-primary))" }}>{stats.total}</p>
        </div>
        <div className="rounded-2xl border p-4 border-green-200 bg-green-50">
          <p className="text-xs font-medium text-green-600">Conformes</p>
          <p className="text-2xl font-bold mt-1 text-green-700">{stats.conforme}</p>
        </div>
        <div className="rounded-2xl border p-4 border-red-200 bg-red-50">
          <p className="text-xs font-medium text-red-600">Non conformes</p>
          <p className="text-2xl font-bold mt-1 text-red-700">{stats.nonConforme}</p>
        </div>
        <div className="rounded-2xl border p-4 border-orange-200 bg-orange-50">
          <p className="text-xs font-medium text-orange-600">Expirés</p>
          <p className="text-2xl font-bold mt-1 text-orange-700">{stats.expire}</p>
        </div>
        <div className="rounded-2xl border p-4 border-slate-200 bg-slate-50">
          <p className="text-xs font-medium text-slate-500">Non vérifiés</p>
          <p className="text-2xl font-bold mt-1 text-slate-700">{stats.inconnu}</p>
        </div>
      </div>

      {/* Quick Links to Belgian Services */}
      <div
        className="rounded-2xl border p-5"
        style={{ backgroundColor: "rgb(var(--bg-secondary))", borderColor: "rgb(var(--border-color))" }}
      >
        <h3 className="text-xs font-semibold uppercase tracking-wider mb-3" style={{ color: "rgb(var(--text-muted))" }}>
          Services de vérification
        </h3>
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          {Object.entries(TYPE_CONFIG).map(([key, config]) => {
            const TypeIcon = config.icon;
            return (
              <a
                key={key}
                href={config.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-3 p-3 rounded-xl border hover:shadow-sm transition-all group"
                style={{ borderColor: "rgb(var(--border-color))" }}
              >
                <div className={clsx("w-9 h-9 rounded-lg bg-gradient-to-br flex items-center justify-center flex-shrink-0", config.color)}>
                  <TypeIcon className="w-4 h-4 text-white" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold" style={{ color: "rgb(var(--text-primary))" }}>
                    {config.label}
                  </p>
                  <p className="text-[10px] truncate" style={{ color: "rgb(var(--text-muted))" }}>
                    {config.description.slice(0, 30)}...
                  </p>
                </div>
                <ExternalLink className="w-3 h-3 flex-shrink-0 opacity-0 group-hover:opacity-100 transition-opacity" style={{ color: "rgb(var(--text-muted))" }} />
              </a>
            );
          })}
        </div>
      </div>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4" style={{ color: "rgb(var(--text-muted))" }} />
          <input
            type="text"
            placeholder="Rechercher une entreprise, numéro BCE..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="input-field pl-10"
          />
        </div>

        <div className="flex items-center gap-1 rounded-xl border p-1" style={{ borderColor: "rgb(var(--border-color))" }}>
          <button
            onClick={() => setSelectedType(null)}
            className={clsx(
              "px-3 py-1.5 rounded-lg text-xs font-medium transition-all",
              !selectedType ? "bg-blue-500 text-white" : ""
            )}
            style={{ color: selectedType === null ? undefined : "rgb(var(--text-muted))" }}
          >
            Tout
          </button>
          {Object.entries(TYPE_CONFIG).map(([key, config]) => (
            <button
              key={key}
              onClick={() => setSelectedType(selectedType === key ? null : key)}
              className={clsx(
                "px-3 py-1.5 rounded-lg text-xs font-medium transition-all",
                selectedType === key ? "bg-blue-500 text-white" : ""
              )}
              style={{ color: selectedType === key ? undefined : "rgb(var(--text-muted))" }}
            >
              {config.label}
            </button>
          ))}
        </div>

        <button onClick={() => setShowVerifyModal(true)} className="btn-primary">
          <Search className="w-4 h-4" />
          Nouvelle vérification
        </button>
      </div>

      {/* Checks List */}
      <div className="space-y-3">
        {filteredChecks.map((check) => {
          const typeConf = TYPE_CONFIG[check.type];
          const statusConf = STATUS_CONFIG[check.status];
          const TypeIcon = typeConf.icon;
          const StatusIcon = statusConf.icon;

          return (
            <div
              key={check.id}
              className="rounded-2xl border p-5 hover:shadow-sm transition-all group"
              style={{
                backgroundColor: "rgb(var(--bg-secondary))",
                borderColor: "rgb(var(--border-color))",
              }}
            >
              <div className="flex items-start gap-4">
                <div className={clsx("w-10 h-10 rounded-xl bg-gradient-to-br flex items-center justify-center flex-shrink-0", typeConf.color)}>
                  <TypeIcon className="w-5 h-5 text-white" />
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="text-sm font-semibold" style={{ color: "rgb(var(--text-primary))" }}>
                          {check.entityName}
                        </h4>
                        <span className={clsx("inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border", statusConf.color)}>
                          <StatusIcon className="w-3 h-3" />
                          {statusConf.label}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 mt-1 text-xs" style={{ color: "rgb(var(--text-muted))" }}>
                        <span className="font-mono">{check.entityNumber}</span>
                        <span className="px-2 py-0.5 rounded-md" style={{ backgroundColor: "rgb(var(--bg-primary))" }}>
                          {typeConf.fullLabel}
                        </span>
                        {check.projectName && (
                          <span className="text-blue-500">{check.projectName}</span>
                        )}
                      </div>
                    </div>

                    <div className="text-right flex-shrink-0">
                      {check.lastChecked && (
                        <p className="text-[10px]" style={{ color: "rgb(var(--text-muted))" }}>
                          Vérifié le {new Date(check.lastChecked).toLocaleDateString("fr-BE")}
                        </p>
                      )}
                      {check.expiresAt && (
                        <p className={clsx(
                          "text-[10px] font-medium",
                          new Date(check.expiresAt) < new Date() ? "text-red-500" : "text-green-500"
                        )}>
                          Expire le {new Date(check.expiresAt).toLocaleDateString("fr-BE")}
                        </p>
                      )}
                    </div>
                  </div>

                  <p className="text-xs mt-2 leading-relaxed" style={{ color: "rgb(var(--text-secondary))" }}>
                    {check.details}
                  </p>
                </div>

                <button
                  className="p-2 rounded-lg hover:bg-slate-100 transition-colors opacity-0 group-hover:opacity-100"
                  title="Revérifier"
                >
                  <RefreshCw className="w-4 h-4" style={{ color: "rgb(var(--text-muted))" }} />
                </button>
              </div>
            </div>
          );
        })}

        {filteredChecks.length === 0 && (
          <div
            className="rounded-2xl border p-12 text-center"
            style={{
              backgroundColor: "rgb(var(--bg-secondary))",
              borderColor: "rgb(var(--border-color))",
            }}
          >
            <Shield className="w-12 h-12 mx-auto mb-3" style={{ color: "rgb(var(--text-muted))" }} />
            <h3 className="text-sm font-semibold mb-1" style={{ color: "rgb(var(--text-primary))" }}>
              Aucune vérification trouvée
            </h3>
            <p className="text-xs" style={{ color: "rgb(var(--text-muted))" }}>
              Lancez une vérification pour contrôler la conformité d&apos;un sous-traitant
            </p>
          </div>
        )}
      </div>

      {/* Verify Modal */}
      {showVerifyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
          <div
            className="w-full max-w-lg rounded-2xl border shadow-xl p-6"
            style={{
              backgroundColor: "rgb(var(--bg-secondary))",
              borderColor: "rgb(var(--border-color))",
            }}
          >
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-lg font-bold" style={{ color: "rgb(var(--text-primary))" }}>
                Nouvelle vérification
              </h2>
              <button onClick={() => setShowVerifyModal(false)} className="p-1 rounded-lg hover:bg-slate-100">
                <XCircle className="w-5 h-5" style={{ color: "rgb(var(--text-muted))" }} />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="text-xs font-medium mb-1.5 block" style={{ color: "rgb(var(--text-secondary))" }}>
                  Type de vérification
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {Object.entries(TYPE_CONFIG).slice(0, 3).map(([key, config]) => {
                    const TypeIcon = config.icon;
                    return (
                      <button
                        key={key}
                        className="flex items-center gap-2 p-3 rounded-xl border text-xs font-medium transition-all hover:border-blue-400"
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
                  Numéro d&apos;entreprise (BCE)
                </label>
                <input
                  type="text"
                  className="input-field"
                  placeholder="0XXX.XXX.XXX"
                />
              </div>

              <div>
                <label className="text-xs font-medium mb-1.5 block" style={{ color: "rgb(var(--text-secondary))" }}>
                  Nom de l&apos;entreprise
                </label>
                <input
                  type="text"
                  className="input-field"
                  placeholder="Nom du sous-traitant"
                />
              </div>

              <div>
                <label className="text-xs font-medium mb-1.5 block" style={{ color: "rgb(var(--text-secondary))" }}>
                  Chantier associé (optionnel)
                </label>
                <select className="input-field">
                  <option value="">Aucun chantier</option>
                  <option>Villa Moderno</option>
                  <option>Résidence Panorama</option>
                </select>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 mt-6 pt-4 border-t" style={{ borderColor: "rgb(var(--border-color))" }}>
              <button onClick={() => setShowVerifyModal(false)} className="btn-secondary">
                Annuler
              </button>
              <button className="btn-primary">
                <Search className="w-4 h-4" />
                Lancer la vérification
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
