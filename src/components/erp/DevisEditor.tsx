"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  Plus,
  Trash2,
  Save,
  Eye,
  GripVertical,
  FileText,
  ArrowLeft,
  Loader2,
  Send,
  Download,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { clsx } from "clsx";
import { useAuth } from "@/lib/hooks/useAuth";
import { useClients } from "@/lib/hooks/useClients";
import {
  useDevis,
  useCreateDevis,
  useUpdateDevis,
  useAddDevisItem,
  useUpdateDevisItem,
  useDeleteDevisItem,
} from "@/lib/hooks/useDevis";
import { formatCurrency } from "@/lib/utils/format";
import { calculateDocumentTotals } from "@/lib/utils/belgian-utils";
import toast from "react-hot-toast";

interface LineItem {
  id?: string;
  position: number;
  category: string;
  description: string;
  quantity: number;
  unit: string;
  unit_price: number;
  isNew?: boolean;
}

const UNIT_OPTIONS = [
  { value: "pce", label: "Pce" },
  { value: "m2", label: "m\u00B2" },
  { value: "m3", label: "m\u00B3" },
  { value: "ml", label: "ml" },
  { value: "kg", label: "kg" },
  { value: "h", label: "Heure" },
  { value: "forfait", label: "Forfait" },
  { value: "lot", label: "Lot" },
  { value: "jour", label: "Jour" },
];

const TVA_OPTIONS = [
  { value: 21, label: "21% (standard)" },
  { value: 6, label: "6% (r\u00E9novation)" },
  { value: 0, label: "0% (exon\u00E9r\u00E9)" },
];

interface DevisEditorProps {
  devisId?: string; // If provided, edit mode
}

export default function DevisEditor({ devisId }: DevisEditorProps) {
  const router = useRouter();
  const { companyId, user } = useAuth();
  const { data: clientsData } = useClients({ limit: 200 });
  const { data: existingDevis, isLoading: loadingDevis } = useDevis(devisId);

  const createDevis = useCreateDevis();
  const updateDevis = useUpdateDevis();
  const addDevisItem = useAddDevisItem();
  const updateDevisItemMut = useUpdateDevisItem();
  const deleteDevisItem = useDeleteDevisItem();

  const clients = clientsData?.data || [];
  const isEditMode = !!devisId;

  // Form state
  const [clientId, setClientId] = useState<string>("");
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [tvaRate, setTvaRate] = useState(21);
  const [discountPercent, setDiscountPercent] = useState(0);
  const [validityDays, setValidityDays] = useState(30);
  const [notes, setNotes] = useState("");
  const [conditions, setConditions] = useState("");
  const [internalNotes, setInternalNotes] = useState("");
  const [showAdvanced, setShowAdvanced] = useState(false);

  // Line items
  const [items, setItems] = useState<LineItem[]>([
    { position: 1, category: "", description: "", quantity: 1, unit: "pce", unit_price: 0, isNew: true },
  ]);

  // Saving state
  const [saving, setSaving] = useState(false);

  // Prefill client on create (e.g. from CRM client detail)
  useEffect(() => {
    if (isEditMode) return;
    if (typeof window === "undefined") return;
    const cid = new URLSearchParams(window.location.search).get("client_id");
    if (cid && !clientId) setClientId(cid);
  }, [isEditMode, clientId]);

  // Load existing devis data
  useEffect(() => {
    if (existingDevis && isEditMode) {
      const d = existingDevis as any;
      setClientId(d.client_id || "");
      setSubject(d.subject || "");
      setDescription(d.description || "");
      setTvaRate(d.tva_rate ?? 21);
      setDiscountPercent(d.discount_percent ?? 0);
      setNotes(d.notes || "");
      setConditions(d.conditions || "");
      setInternalNotes(d.internal_notes || "");

      if (d.items && d.items.length > 0) {
        const sortedItems = [...d.items].sort((a: any, b: any) => a.position - b.position);
        setItems(
          sortedItems.map((item: any) => ({
            id: item.id,
            position: item.position,
            category: item.category || "",
            description: item.description,
            quantity: item.quantity,
            unit: item.unit,
            unit_price: item.unit_price,
          }))
        );
      }
    }
  }, [existingDevis, isEditMode]);

  // Calculate totals
  const totals = calculateDocumentTotals(
    items.map((i) => ({ quantity: i.quantity, unit_price: i.unit_price })),
    tvaRate,
    discountPercent
  );

  // Add new line
  const addLine = useCallback(() => {
    setItems((prev) => [
      ...prev,
      {
        position: prev.length + 1,
        category: prev[prev.length - 1]?.category || "",
        description: "",
        quantity: 1,
        unit: "pce",
        unit_price: 0,
        isNew: true,
      },
    ]);
  }, []);

  // Remove line
  const removeLine = useCallback((index: number) => {
    setItems((prev) => {
      const updated = prev.filter((_, i) => i !== index);
      return updated.map((item, i) => ({ ...item, position: i + 1 }));
    });
  }, []);

  // Update line
  const updateLine = useCallback(
    (index: number, field: keyof LineItem, value: string | number) => {
      setItems((prev) =>
        prev.map((item, i) => (i === index ? { ...item, [field]: value } : item))
      );
    },
    []
  );

  // Generate reference number
  const generateReference = () => {
    const year = new Date().getFullYear();
    const num = Math.floor(Math.random() * 900) + 100;
    return `DEV-${year}-${num}`;
  };

  // Save
  const handleSave = async (status: string = "brouillon") => {
    if (!companyId) return;
    if (!subject.trim()) {
      toast.error("L'objet du devis est requis");
      return;
    }

    setSaving(true);
    try {
      const issueDate = new Date().toISOString().split("T")[0];
      const validityDate = new Date(
        Date.now() + validityDays * 24 * 60 * 60 * 1000
      )
        .toISOString()
        .split("T")[0];

      if (isEditMode && devisId) {
        // Update existing devis
        await updateDevis.mutateAsync({
          id: devisId,
          data: {
            client_id: clientId || null,
            subject,
            description: description || null,
            status,
            validity_date: validityDate,
            subtotal: totals.subtotal,
            discount_percent: discountPercent,
            discount_amount: totals.discountAmount,
            tva_rate: tvaRate,
            tva_amount: totals.tvaAmount,
            total_ttc: totals.total,
            notes: notes || null,
            conditions: conditions || null,
            internal_notes: internalNotes || null,
          },
        });

        // Handle items: delete removed, update existing, add new
        const existingItems = (existingDevis as any)?.items || [];
        const existingIds = new Set(items.filter((i) => i.id).map((i) => i.id));

        // Delete removed items
        for (const existing of existingItems) {
          if (!existingIds.has(existing.id)) {
            await deleteDevisItem.mutateAsync(existing.id);
          }
        }

        // Update/Add items
        for (const item of items) {
          if (item.id && !item.isNew) {
            await updateDevisItemMut.mutateAsync({
              id: item.id,
              data: {
                position: item.position,
                category: item.category || null,
                description: item.description,
                quantity: item.quantity,
                unit: item.unit,
                unit_price: item.unit_price,
              },
            });
          } else {
            await addDevisItem.mutateAsync({
              devis_id: devisId,
              position: item.position,
              category: item.category || null,
              description: item.description || "Poste",
              quantity: item.quantity,
              unit: item.unit || "pce",
              unit_price: item.unit_price,
            });
          }
        }

        toast.success("Devis mis \u00E0 jour");
      } else {
        // Create new devis
        const reference = generateReference();
        const newDevis = await createDevis.mutateAsync({
          company_id: companyId,
          reference,
          client_id: clientId || null,
          subject,
          description: description || null,
          status,
          issue_date: issueDate,
          validity_date: validityDate,
          subtotal: totals.subtotal,
          discount_percent: discountPercent,
          discount_amount: totals.discountAmount,
          tva_rate: tvaRate,
          tva_amount: totals.tvaAmount,
          total_ttc: totals.total,
          notes: notes || null,
          conditions: conditions || null,
          internal_notes: internalNotes || null,
          created_by: user?.id || null,
        });

        // Add line items
        for (const item of items) {
          if (item.description.trim()) {
            await addDevisItem.mutateAsync({
              devis_id: newDevis.id,
              position: item.position,
              category: item.category || null,
              description: item.description,
              quantity: item.quantity,
              unit: item.unit || "pce",
              unit_price: item.unit_price,
            });
          }
        }

        toast.success("Devis cr\u00E9\u00E9 avec succ\u00E8s");
        router.push(`/devis/${newDevis.id}`);
        return;
      }

      router.push("/devis");
    } catch (error: any) {
      console.error("Save error:", error);
      toast.error(error.message || "Erreur lors de la sauvegarde");
    } finally {
      setSaving(false);
    }
  };

  if (isEditMode && loadingDevis) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 text-accent-blue animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Top bar */}
      <div className="flex items-center justify-between">
        <button
          onClick={() => router.push("/devis")}
          className="flex items-center gap-2 text-sm text-slate-400 hover:text-white transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Retour aux devis
        </button>
        <div className="flex items-center gap-2">
          {isEditMode && devisId && (
            <>
              <button
                onClick={() => window.open(`/api/pdf/devis/${devisId}`, "_blank")}
                className="btn-secondary text-sm"
              >
                <Eye className="w-4 h-4" />
                Aper\u00E7u PDF
              </button>
              <button
                onClick={() =>
                  window.open(`/api/pdf/devis/${devisId}?download=true`, "_blank")
                }
                className="btn-secondary text-sm"
              >
                <Download className="w-4 h-4" />
                T\u00E9l\u00E9charger
              </button>
            </>
          )}
          <button
            onClick={() => handleSave("brouillon")}
            disabled={saving}
            className="btn-secondary text-sm"
          >
            {saving ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            Sauvegarder brouillon
          </button>
          <button
            onClick={() => handleSave("envoye")}
            disabled={saving}
            className="btn-primary text-sm"
          >
            <Send className="w-4 h-4" />
            Enregistrer et envoyer
          </button>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-6">
        {/* Left: Form */}
        <div className="col-span-2 space-y-6">
          {/* General info */}
          <div className="glass-card p-6">
            <h3 className="text-sm font-semibold text-white mb-4">
              Informations g\u00E9n\u00E9rales
            </h3>
            <div className="grid grid-cols-2 gap-4">
              {/* Client select */}
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1.5">
                  Client
                </label>
                <select
                  value={clientId}
                  onChange={(e) => setClientId(e.target.value)}
                  className="input-field w-full"
                >
                  <option value="">S\u00E9lectionner un client...</option>
                  {clients.map((client: any) => (
                    <option key={client.id} value={client.id}>
                      {client.first_name} {client.last_name}
                      {client.company_name ? ` (${client.company_name})` : ""}
                    </option>
                  ))}
                </select>
              </div>

              {/* TVA rate */}
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1.5">
                  Taux de TVA
                </label>
                <select
                  value={tvaRate}
                  onChange={(e) => setTvaRate(Number(e.target.value))}
                  className="input-field w-full"
                >
                  {TVA_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Subject */}
              <div className="col-span-2">
                <label className="block text-xs font-medium text-slate-400 mb-1.5">
                  Objet du devis *
                </label>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Ex: R\u00E9novation salle de bain"
                  className="input-field w-full"
                />
              </div>

              {/* Description */}
              <div className="col-span-2">
                <label className="block text-xs font-medium text-slate-400 mb-1.5">
                  Description
                </label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Description d\u00E9taill\u00E9e du projet..."
                  rows={2}
                  className="input-field w-full resize-none"
                />
              </div>
            </div>
          </div>

          {/* Line items */}
          <div className="glass-card p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-white">
                Lignes du devis
              </h3>
              <button onClick={addLine} className="btn-secondary text-xs">
                <Plus className="w-3.5 h-3.5" />
                Ajouter une ligne
              </button>
            </div>

            {/* Table header */}
            <div className="grid grid-cols-[40px_120px_1fr_80px_90px_110px_110px_40px] gap-2 mb-2 px-2">
              <span className="text-[10px] font-semibold text-slate-500 uppercase">#</span>
              <span className="text-[10px] font-semibold text-slate-500 uppercase">Cat\u00E9gorie</span>
              <span className="text-[10px] font-semibold text-slate-500 uppercase">Description</span>
              <span className="text-[10px] font-semibold text-slate-500 uppercase">Qt\u00E9</span>
              <span className="text-[10px] font-semibold text-slate-500 uppercase">Unit\u00E9</span>
              <span className="text-[10px] font-semibold text-slate-500 uppercase">P.U. HTVA</span>
              <span className="text-[10px] font-semibold text-slate-500 uppercase text-right">Total</span>
              <span></span>
            </div>

            {/* Lines */}
            <div className="space-y-1">
              {items.map((item, index) => (
                <div
                  key={index}
                  className="grid grid-cols-[40px_120px_1fr_80px_90px_110px_110px_40px] gap-2 items-center p-2 rounded-lg hover:bg-dashboard-card/50 group"
                >
                  <span className="text-xs text-slate-500 text-center">
                    {item.position}
                  </span>
                  <input
                    type="text"
                    value={item.category}
                    onChange={(e) => updateLine(index, "category", e.target.value)}
                    placeholder="Lot"
                    className="input-field-sm text-xs"
                  />
                  <input
                    type="text"
                    value={item.description}
                    onChange={(e) =>
                      updateLine(index, "description", e.target.value)
                    }
                    placeholder="Description du poste..."
                    className="input-field-sm text-xs"
                  />
                  <input
                    type="number"
                    value={item.quantity}
                    onChange={(e) =>
                      updateLine(index, "quantity", parseFloat(e.target.value) || 0)
                    }
                    min={0}
                    step={0.01}
                    className="input-field-sm text-xs text-center"
                  />
                  <select
                    value={item.unit}
                    onChange={(e) => updateLine(index, "unit", e.target.value)}
                    className="input-field-sm text-xs"
                  >
                    {UNIT_OPTIONS.map((u) => (
                      <option key={u.value} value={u.value}>
                        {u.label}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    value={item.unit_price}
                    onChange={(e) =>
                      updateLine(
                        index,
                        "unit_price",
                        parseFloat(e.target.value) || 0
                      )
                    }
                    min={0}
                    step={0.01}
                    className="input-field-sm text-xs text-right"
                    placeholder="0,00"
                  />
                  <span className="text-xs font-semibold text-white text-right">
                    {formatCurrency(item.quantity * item.unit_price)}
                  </span>
                  <button
                    onClick={() => removeLine(index)}
                    className="p-1 rounded-lg text-slate-600 hover:text-red-400 hover:bg-red-500/10 opacity-0 group-hover:opacity-100 transition-all"
                    title="Supprimer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            {/* Add line button */}
            <button
              onClick={addLine}
              className="w-full mt-3 py-2.5 border border-dashed border-dashboard-border rounded-lg text-xs text-slate-500 hover:text-accent-blue hover:border-accent-blue transition-colors"
            >
              + Ajouter une ligne
            </button>
          </div>

          {/* Advanced options */}
          <div className="glass-card p-6">
            <button
              onClick={() => setShowAdvanced(!showAdvanced)}
              className="flex items-center gap-2 text-sm font-medium text-slate-400 hover:text-white transition-colors w-full"
            >
              {showAdvanced ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
              Notes et conditions
            </button>
            {showAdvanced && (
              <div className="mt-4 space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1.5">
                    Notes (visibles sur le PDF)
                  </label>
                  <textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    rows={3}
                    className="input-field w-full resize-none"
                    placeholder="Notes pour le client..."
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1.5">
                    Conditions particuli\u00E8res
                  </label>
                  <textarea
                    value={conditions}
                    onChange={(e) => setConditions(e.target.value)}
                    rows={3}
                    className="input-field w-full resize-none"
                    placeholder="Conditions sp\u00E9cifiques..."
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1.5">
                    Notes internes (non visibles)
                  </label>
                  <textarea
                    value={internalNotes}
                    onChange={(e) => setInternalNotes(e.target.value)}
                    rows={2}
                    className="input-field w-full resize-none"
                    placeholder="Notes internes..."
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right: Summary */}
        <div className="space-y-6">
          {/* Totals card */}
          <div className="glass-card p-6 sticky top-6">
            <h3 className="text-sm font-semibold text-white mb-4">R\u00E9sum\u00E9</h3>

            <div className="space-y-3">
              <div className="flex justify-between text-sm">
                <span className="text-slate-400">Sous-total HTVA</span>
                <span className="text-white font-medium">
                  {formatCurrency(totals.subtotal)}
                </span>
              </div>

              {/* Discount */}
              <div className="flex items-center gap-2">
                <span className="text-sm text-slate-400 flex-shrink-0">
                  Remise
                </span>
                <input
                  type="number"
                  value={discountPercent}
                  onChange={(e) =>
                    setDiscountPercent(parseFloat(e.target.value) || 0)
                  }
                  min={0}
                  max={100}
                  step={0.5}
                  className="input-field-sm text-xs w-16 text-center"
                />
                <span className="text-xs text-slate-500">%</span>
                <span className="text-sm text-red-400 font-medium ml-auto">
                  {discountPercent > 0
                    ? `-${formatCurrency(totals.discountAmount)}`
                    : "—"}
                </span>
              </div>

              {discountPercent > 0 && (
                <div className="flex justify-between text-sm">
                  <span className="text-slate-400">Sous-total apr\u00E8s remise</span>
                  <span className="text-white font-medium">
                    {formatCurrency(totals.subtotalAfterDiscount)}
                  </span>
                </div>
              )}

              <div className="flex justify-between text-sm">
                <span className="text-slate-400">TVA ({tvaRate}%)</span>
                <span className="text-white font-medium">
                  {formatCurrency(totals.tvaAmount)}
                </span>
              </div>

              <div className="border-t border-dashboard-border pt-3 mt-3">
                <div className="flex justify-between">
                  <span className="text-lg font-bold text-white">
                    Total TTC
                  </span>
                  <span className="text-lg font-bold text-accent-blue">
                    {formatCurrency(totals.total)}
                  </span>
                </div>
              </div>
            </div>

            {/* Validity */}
            <div className="mt-6 pt-4 border-t border-dashboard-border">
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                Validit\u00E9 du devis
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  value={validityDays}
                  onChange={(e) =>
                    setValidityDays(parseInt(e.target.value) || 30)
                  }
                  min={1}
                  className="input-field-sm text-xs w-16 text-center"
                />
                <span className="text-xs text-slate-500">jours</span>
              </div>
            </div>

            {/* Item count */}
            <div className="mt-4 text-xs text-slate-500">
              {items.filter((i) => i.description.trim()).length} poste
              {items.filter((i) => i.description.trim()).length > 1 ? "s" : ""}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
