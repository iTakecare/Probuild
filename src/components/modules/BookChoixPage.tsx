"use client";

import React, { useState, useMemo } from "react";
import {
  Palette,
  Armchair,
  Bath,
  Zap,
  Flame,
  DoorOpen,
  MoreHorizontal,
  Plus,
  Search,
  Filter,
  ChevronDown,
  ChevronRight,
  Check,
  Clock,
  Package,
  Truck,
  Eye,
  Edit3,
  Trash2,
  X,
  ImageIcon,
  Upload,
  MessageSquare,
  Layers,
} from "lucide-react";
import { clsx } from "clsx";

// Types
interface ChoixItem {
  id: string;
  category: string;
  subcategory: string;
  label: string;
  description: string;
  reference: string;
  supplier: string;
  price: number;
  status: "en_attente" | "propose" | "valide" | "commande" | "livre";
  imageUrl?: string;
  notes: string;
  room?: string;
  projectId?: string;
  projectName?: string;
  updatedAt: string;
}

const STATUS_CONFIG = {
  en_attente: { label: "En attente", color: "bg-slate-100 text-slate-600 border-slate-200", icon: Clock, dotColor: "bg-slate-400" },
  propose: { label: "Proposé", color: "bg-blue-50 text-blue-600 border-blue-200", icon: Eye, dotColor: "bg-blue-500" },
  valide: { label: "Validé", color: "bg-green-50 text-green-600 border-green-200", icon: Check, dotColor: "bg-green-500" },
  commande: { label: "Commandé", color: "bg-orange-50 text-orange-600 border-orange-200", icon: Package, dotColor: "bg-orange-500" },
  livre: { label: "Livré", color: "bg-purple-50 text-purple-600 border-purple-200", icon: Truck, dotColor: "bg-purple-500" },
};

const CATEGORIES = [
  { id: "sol", label: "Sol", icon: Layers, color: "from-amber-500 to-orange-500" },
  { id: "mur", label: "Mur & Peinture", icon: Palette, color: "from-blue-500 to-indigo-500" },
  { id: "cuisine", label: "Cuisine", icon: Armchair, color: "from-emerald-500 to-teal-500" },
  { id: "sdb", label: "Salle de bain", icon: Bath, color: "from-cyan-500 to-blue-500" },
  { id: "electricite", label: "Électricité", icon: Zap, color: "from-yellow-500 to-amber-500" },
  { id: "chauffage", label: "Chauffage", icon: Flame, color: "from-red-500 to-orange-500" },
  { id: "menuiserie", label: "Menuiserie", icon: DoorOpen, color: "from-stone-500 to-stone-600" },
  { id: "divers", label: "Divers", icon: MoreHorizontal, color: "from-violet-500 to-purple-500" },
];

// Demo data
const DEMO_ITEMS: ChoixItem[] = [
  {
    id: "1", category: "sol", subcategory: "Carrelage", label: "Carrelage grès cérame 60x60",
    description: "Carrelage effet béton, finition mate, antidérapant R10", reference: "GC-6060-BETON",
    supplier: "Porcelanosa", price: 42.50, status: "valide", room: "Séjour",
    projectName: "Villa Moderno", notes: "Client préfère le coloris gris clair", updatedAt: "2026-03-18",
  },
  {
    id: "2", category: "sol", subcategory: "Parquet", label: "Parquet chêne massif",
    description: "Chêne européen, largeur 140mm, huilé naturel", reference: "PM-CH140-NAT",
    supplier: "Quick-Step", price: 78.00, status: "commande", room: "Chambres",
    projectName: "Villa Moderno", notes: "Livraison prévue semaine 14", updatedAt: "2026-03-15",
  },
  {
    id: "3", category: "cuisine", subcategory: "Plan de travail", label: "Plan de travail Dekton",
    description: "Dekton Kelya, épaisseur 12mm, finition ultra-mate", reference: "DK-KELYA-12",
    supplier: "Cosentino", price: 320.00, status: "propose", room: "Cuisine",
    projectName: "Résidence Panorama", notes: "Alternative en quartz proposée aussi", updatedAt: "2026-03-17",
  },
  {
    id: "4", category: "sdb", subcategory: "Robinetterie", label: "Robinetterie Grohe Essence",
    description: "Mitigeur lavabo, bec haut, chrome brossé", reference: "GR-ESSENCE-CH",
    supplier: "Grohe", price: 285.00, status: "valide", room: "SDB Master",
    projectName: "Villa Moderno", notes: "", updatedAt: "2026-03-16",
  },
  {
    id: "5", category: "electricite", subcategory: "Interrupteurs", label: "Gamme Niko Intense",
    description: "Interrupteurs et prises, finition anthracite", reference: "NK-INT-ANTH",
    supplier: "Niko", price: 18.50, status: "en_attente", room: "Tous",
    projectName: "Résidence Panorama", notes: "En attente catalogue complet", updatedAt: "2026-03-14",
  },
  {
    id: "6", category: "chauffage", subcategory: "Radiateur", label: "Radiateur design Vasco Beams",
    description: "Radiateur vertical, blanc, 1800x320mm, 1200W", reference: "VS-BEAMS-1800",
    supplier: "Vasco", price: 890.00, status: "commande", room: "Séjour",
    projectName: "Villa Moderno", notes: "Délai 6 semaines", updatedAt: "2026-03-12",
  },
  {
    id: "7", category: "menuiserie", subcategory: "Portes intérieures", label: "Porte affleurante blanche",
    description: "Porte sans chambranle, finition laque blanc mat, hauteur plafond", reference: "PI-AFFL-BL",
    supplier: "Xinnix", price: 650.00, status: "valide", room: "Tous",
    projectName: "Villa Moderno", notes: "14 portes au total", updatedAt: "2026-03-10",
  },
  {
    id: "8", category: "mur", subcategory: "Peinture", label: "Peinture Farrow & Ball",
    description: "Couleur Elephant's Breath No.229, finition Estate Emulsion", reference: "FB-229-EE",
    supplier: "Farrow & Ball", price: 95.00, status: "livre", room: "Séjour + Couloir",
    projectName: "Villa Moderno", notes: "3 pots livrés le 08/03", updatedAt: "2026-03-08",
  },
  {
    id: "9", category: "divers", subcategory: "Domotique", label: "Système KNX Schneider",
    description: "Contrôle éclairage + volets + chauffage", reference: "KNX-SCH-PACK",
    supplier: "Schneider Electric", price: 4500.00, status: "propose", room: "Maison entière",
    projectName: "Villa Moderno", notes: "Devis détaillé en cours", updatedAt: "2026-03-19",
  },
  {
    id: "10", category: "sdb", subcategory: "Carrelage", label: "Mosaïque Bisazza",
    description: "Mosaïque verre, collection Blends, coloris Nuvola", reference: "BZ-BL-NUV",
    supplier: "Bisazza", price: 180.00, status: "en_attente", room: "SDB Invités",
    projectName: "Résidence Panorama", notes: "", updatedAt: "2026-03-13",
  },
];

export default function BookChoixPage() {
  const [items] = useState<ChoixItem[]>(DEMO_ITEMS);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [selectedStatus, setSelectedStatus] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [expandedCategories, setExpandedCategories] = useState<Set<string>>(new Set(CATEGORIES.map(c => c.id)));
  const [showAddModal, setShowAddModal] = useState(false);
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (selectedCategory && item.category !== selectedCategory) return false;
      if (selectedStatus && item.status !== selectedStatus) return false;
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        return (
          item.label.toLowerCase().includes(q) ||
          item.supplier.toLowerCase().includes(q) ||
          item.reference.toLowerCase().includes(q) ||
          item.room?.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [items, selectedCategory, selectedStatus, searchQuery]);

  const stats = useMemo(() => {
    const total = items.length;
    const byStatus = Object.keys(STATUS_CONFIG).reduce((acc, key) => {
      acc[key] = items.filter((i) => i.status === key).length;
      return acc;
    }, {} as Record<string, number>);
    const totalValue = items.reduce((sum, i) => sum + i.price, 0);
    return { total, byStatus, totalValue };
  }, [items]);

  const toggleCategory = (catId: string) => {
    setExpandedCategories((prev) => {
      const next = new Set(prev);
      if (next.has(catId)) next.delete(catId);
      else next.add(catId);
      return next;
    });
  };

  const getCategoryItems = (catId: string) => filteredItems.filter((i) => i.category === catId);

  return (
    <div className="space-y-6">
      {/* Stats Bar */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        {Object.entries(STATUS_CONFIG).map(([key, config]) => {
          const StatusIcon = config.icon;
          return (
            <button
              key={key}
              onClick={() => setSelectedStatus(selectedStatus === key ? null : key)}
              className={clsx(
                "rounded-xl border p-3 text-left transition-all duration-200",
                selectedStatus === key
                  ? "ring-2 ring-blue-500 border-blue-300 shadow-md"
                  : "hover:shadow-sm"
              )}
              style={{
                backgroundColor: "rgb(var(--bg-secondary))",
                borderColor: selectedStatus === key ? undefined : "rgb(var(--border-color))",
              }}
            >
              <div className="flex items-center gap-2 mb-1">
                <StatusIcon className="w-3.5 h-3.5" style={{ color: "rgb(var(--text-muted))" }} />
                <span className="text-xs font-medium" style={{ color: "rgb(var(--text-muted))" }}>
                  {config.label}
                </span>
              </div>
              <p className="text-xl font-bold" style={{ color: "rgb(var(--text-primary))" }}>
                {stats.byStatus[key] || 0}
              </p>
            </button>
          );
        })}
        <div
          className="rounded-xl border p-3"
          style={{
            backgroundColor: "rgb(var(--bg-secondary))",
            borderColor: "rgb(var(--border-color))",
          }}
        >
          <div className="flex items-center gap-2 mb-1">
            <Package className="w-3.5 h-3.5" style={{ color: "rgb(var(--text-muted))" }} />
            <span className="text-xs font-medium" style={{ color: "rgb(var(--text-muted))" }}>
              Total
            </span>
          </div>
          <p className="text-xl font-bold" style={{ color: "rgb(var(--text-primary))" }}>
            {stats.total}
          </p>
        </div>
      </div>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4" style={{ color: "rgb(var(--text-muted))" }} />
          <input
            type="text"
            placeholder="Rechercher un choix, fournisseur, référence..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="input-field pl-10"
          />
        </div>

        <div className="flex items-center gap-1 rounded-xl border p-1" style={{ borderColor: "rgb(var(--border-color))" }}>
          {CATEGORIES.map((cat) => {
            const CatIcon = cat.icon;
            return (
              <button
                key={cat.id}
                onClick={() => setSelectedCategory(selectedCategory === cat.id ? null : cat.id)}
                className={clsx(
                  "p-2 rounded-lg transition-all duration-200",
                  selectedCategory === cat.id
                    ? "bg-blue-500 text-white shadow-sm"
                    : "hover:bg-slate-100"
                )}
                title={cat.label}
              >
                <CatIcon className="w-4 h-4" />
              </button>
            );
          })}
        </div>

        <button
          onClick={() => setShowAddModal(true)}
          className="btn-primary"
        >
          <Plus className="w-4 h-4" />
          Ajouter un choix
        </button>
      </div>

      {/* Category Sections */}
      <div className="space-y-4">
        {CATEGORIES.map((cat) => {
          const catItems = getCategoryItems(cat.id);
          if (selectedCategory && selectedCategory !== cat.id) return null;
          if (catItems.length === 0 && selectedCategory !== cat.id) return null;

          const CatIcon = cat.icon;
          const isExpanded = expandedCategories.has(cat.id);

          return (
            <div
              key={cat.id}
              className="rounded-2xl border overflow-hidden"
              style={{
                backgroundColor: "rgb(var(--bg-secondary))",
                borderColor: "rgb(var(--border-color))",
              }}
            >
              {/* Category Header */}
              <button
                onClick={() => toggleCategory(cat.id)}
                className="w-full flex items-center gap-3 px-5 py-4 hover:bg-slate-50 transition-colors"
              >
                <div className={clsx("w-8 h-8 rounded-lg bg-gradient-to-br flex items-center justify-center", cat.color)}>
                  <CatIcon className="w-4 h-4 text-white" />
                </div>
                <div className="flex-1 text-left">
                  <h3 className="text-sm font-semibold" style={{ color: "rgb(var(--text-primary))" }}>
                    {cat.label}
                  </h3>
                  <p className="text-xs" style={{ color: "rgb(var(--text-muted))" }}>
                    {catItems.length} élément{catItems.length > 1 ? "s" : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {Object.entries(STATUS_CONFIG).map(([statusKey, statusConfig]) => {
                    const count = catItems.filter((i) => i.status === statusKey).length;
                    if (count === 0) return null;
                    return (
                      <span
                        key={statusKey}
                        className={clsx("text-[10px] font-bold px-2 py-0.5 rounded-full border", statusConfig.color)}
                      >
                        {count}
                      </span>
                    );
                  })}
                  {isExpanded ? (
                    <ChevronDown className="w-4 h-4" style={{ color: "rgb(var(--text-muted))" }} />
                  ) : (
                    <ChevronRight className="w-4 h-4" style={{ color: "rgb(var(--text-muted))" }} />
                  )}
                </div>
              </button>

              {/* Category Items */}
              {isExpanded && catItems.length > 0 && (
                <div className="px-5 pb-4 space-y-3">
                  {catItems.map((item) => {
                    const statusConf = STATUS_CONFIG[item.status];
                    const StatusIcon = statusConf.icon;
                    return (
                      <div
                        key={item.id}
                        className="rounded-xl border p-4 hover:shadow-sm transition-all duration-200 group"
                        style={{ borderColor: "rgb(var(--border-color))" }}
                      >
                        <div className="flex items-start gap-4">
                          {/* Image placeholder */}
                          <div
                            className="w-16 h-16 rounded-lg flex items-center justify-center flex-shrink-0"
                            style={{ backgroundColor: "rgb(var(--bg-primary))" }}
                          >
                            <ImageIcon className="w-6 h-6" style={{ color: "rgb(var(--text-muted))" }} />
                          </div>

                          {/* Content */}
                          <div className="flex-1 min-w-0">
                            <div className="flex items-start justify-between gap-3">
                              <div>
                                <h4 className="text-sm font-semibold" style={{ color: "rgb(var(--text-primary))" }}>
                                  {item.label}
                                </h4>
                                <p className="text-xs mt-0.5" style={{ color: "rgb(var(--text-muted))" }}>
                                  {item.description}
                                </p>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className={clsx("inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1 rounded-lg border", statusConf.color)}>
                                  <StatusIcon className="w-3 h-3" />
                                  {statusConf.label}
                                </span>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-4 mt-3 text-xs" style={{ color: "rgb(var(--text-muted))" }}>
                              <span className="flex items-center gap-1">
                                <Package className="w-3 h-3" />
                                {item.supplier}
                              </span>
                              <span>Réf: {item.reference}</span>
                              {item.room && <span>Pièce: {item.room}</span>}
                              {item.projectName && (
                                <span className="text-blue-500">{item.projectName}</span>
                              )}
                              <span className="font-semibold" style={{ color: "rgb(var(--text-primary))" }}>
                                {item.price.toFixed(2)} €/m²
                              </span>
                            </div>

                            {item.notes && (
                              <div className="flex items-start gap-1.5 mt-2">
                                <MessageSquare className="w-3 h-3 mt-0.5 flex-shrink-0" style={{ color: "rgb(var(--text-muted))" }} />
                                <p className="text-xs italic" style={{ color: "rgb(var(--text-muted))" }}>
                                  {item.notes}
                                </p>
                              </div>
                            )}
                          </div>

                          {/* Actions */}
                          <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                            <button className="p-1.5 rounded-lg hover:bg-slate-100 transition-colors" title="Modifier">
                              <Edit3 className="w-3.5 h-3.5" style={{ color: "rgb(var(--text-muted))" }} />
                            </button>
                            <button className="p-1.5 rounded-lg hover:bg-red-50 transition-colors" title="Supprimer">
                              <Trash2 className="w-3.5 h-3.5 text-red-400" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {isExpanded && catItems.length === 0 && (
                <div className="px-5 pb-4">
                  <div className="text-center py-6 rounded-xl" style={{ backgroundColor: "rgb(var(--bg-primary))" }}>
                    <CatIcon className="w-8 h-8 mx-auto mb-2" style={{ color: "rgb(var(--text-muted))" }} />
                    <p className="text-sm" style={{ color: "rgb(var(--text-muted))" }}>
                      Aucun choix dans cette catégorie
                    </p>
                    <button
                      onClick={() => setShowAddModal(true)}
                      className="mt-2 text-xs text-blue-500 hover:text-blue-600 font-medium"
                    >
                      + Ajouter un choix
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Add Modal */}
      {showAddModal && (
        <AddChoixModal onClose={() => setShowAddModal(false)} />
      )}
    </div>
  );
}

function AddChoixModal({ onClose }: { onClose: () => void }) {
  const [formData, setFormData] = useState({
    category: "sol",
    subcategory: "",
    label: "",
    description: "",
    reference: "",
    supplier: "",
    price: "",
    room: "",
    notes: "",
  });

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
            Nouveau choix client
          </h2>
          <button onClick={onClose} className="p-1 rounded-lg hover:bg-slate-100">
            <X className="w-5 h-5" style={{ color: "rgb(var(--text-muted))" }} />
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <label className="text-xs font-medium mb-1.5 block" style={{ color: "rgb(var(--text-secondary))" }}>
              Catégorie
            </label>
            <div className="grid grid-cols-4 gap-2">
              {CATEGORIES.map((cat) => {
                const CatIcon = cat.icon;
                return (
                  <button
                    key={cat.id}
                    onClick={() => setFormData({ ...formData, category: cat.id })}
                    className={clsx(
                      "flex flex-col items-center gap-1 p-2 rounded-xl border text-xs transition-all",
                      formData.category === cat.id
                        ? "border-blue-400 bg-blue-50 text-blue-600"
                        : "hover:bg-slate-50"
                    )}
                    style={{
                      borderColor: formData.category === cat.id ? undefined : "rgb(var(--border-color))",
                    }}
                  >
                    <CatIcon className="w-4 h-4" />
                    {cat.label.split(" ")[0]}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium mb-1.5 block" style={{ color: "rgb(var(--text-secondary))" }}>
                Désignation *
              </label>
              <input
                type="text"
                className="input-field"
                placeholder="ex: Carrelage grès cérame"
                value={formData.label}
                onChange={(e) => setFormData({ ...formData, label: e.target.value })}
              />
            </div>
            <div>
              <label className="text-xs font-medium mb-1.5 block" style={{ color: "rgb(var(--text-secondary))" }}>
                Sous-catégorie
              </label>
              <input
                type="text"
                className="input-field"
                placeholder="ex: Carrelage, Parquet..."
                value={formData.subcategory}
                onChange={(e) => setFormData({ ...formData, subcategory: e.target.value })}
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-medium mb-1.5 block" style={{ color: "rgb(var(--text-secondary))" }}>
              Description
            </label>
            <textarea
              className="input-field"
              rows={2}
              placeholder="Détails du produit..."
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="text-xs font-medium mb-1.5 block" style={{ color: "rgb(var(--text-secondary))" }}>
                Fournisseur
              </label>
              <input
                type="text"
                className="input-field"
                placeholder="Nom fournisseur"
                value={formData.supplier}
                onChange={(e) => setFormData({ ...formData, supplier: e.target.value })}
              />
            </div>
            <div>
              <label className="text-xs font-medium mb-1.5 block" style={{ color: "rgb(var(--text-secondary))" }}>
                Référence
              </label>
              <input
                type="text"
                className="input-field"
                placeholder="Réf produit"
                value={formData.reference}
                onChange={(e) => setFormData({ ...formData, reference: e.target.value })}
              />
            </div>
            <div>
              <label className="text-xs font-medium mb-1.5 block" style={{ color: "rgb(var(--text-secondary))" }}>
                Prix unitaire
              </label>
              <input
                type="number"
                className="input-field"
                placeholder="0.00"
                value={formData.price}
                onChange={(e) => setFormData({ ...formData, price: e.target.value })}
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-medium mb-1.5 block" style={{ color: "rgb(var(--text-secondary))" }}>
              Pièce / Local
            </label>
            <input
              type="text"
              className="input-field"
              placeholder="ex: Séjour, Chambre 1, SDB..."
              value={formData.room}
              onChange={(e) => setFormData({ ...formData, room: e.target.value })}
            />
          </div>

          <div>
            <label className="text-xs font-medium mb-1.5 block" style={{ color: "rgb(var(--text-secondary))" }}>
              Image / Photo
            </label>
            <div
              className="border-2 border-dashed rounded-xl p-4 text-center cursor-pointer hover:border-blue-400 transition-colors"
              style={{ borderColor: "rgb(var(--border-color))" }}
            >
              <Upload className="w-6 h-6 mx-auto mb-1" style={{ color: "rgb(var(--text-muted))" }} />
              <p className="text-xs" style={{ color: "rgb(var(--text-muted))" }}>
                Glissez une image ou cliquez pour sélectionner
              </p>
            </div>
          </div>

          <div>
            <label className="text-xs font-medium mb-1.5 block" style={{ color: "rgb(var(--text-secondary))" }}>
              Notes
            </label>
            <textarea
              className="input-field"
              rows={2}
              placeholder="Remarques, préférences du client..."
              value={formData.notes}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 mt-6 pt-4 border-t" style={{ borderColor: "rgb(var(--border-color))" }}>
          <button onClick={onClose} className="btn-secondary">
            Annuler
          </button>
          <button className="btn-primary">
            <Plus className="w-4 h-4" />
            Créer le choix
          </button>
        </div>
      </div>
    </div>
  );
}
