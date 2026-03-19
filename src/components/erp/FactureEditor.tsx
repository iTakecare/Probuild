"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  Plus,
  Trash2,
  Save,
  Eye,
  ArrowLeft,
  Loader2,
  Send,
  Download,
  ShieldCheck,
  FileCode2,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { clsx } from "clsx";
import { useAuth } from "@/lib/hooks/useAuth";
import { useClients } from "@/lib/hooks/useClients";
import { useProjects } from "@/lib/hooks/useChantiers";
import { useArchitectPortals } from "@/lib/hooks/useArchitectPortals";
import {
  useFacture,
  useCreateFacture,
  useUpdateFacture,
} from "@/lib/hooks/useFactures";
import { formatCurrency } from "@/lib/utils/format";
import {
  calculateDocumentTotals,
  generateStructuredCommunication,
} from "@/lib/utils/belgian-utils";
import { createClient } from "@/lib/supabase/client";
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

const FACTURE_TYPES = [
  { value: "facture", label: "Facture" },
  { value: "acompte", label: "Facture d'acompte" },
  { value: "avoir", label: "Note de cr\u00E9dit" },
  { value: "proforma", label: "Facture proforma" },
];

interface FactureEditorProps {
  factureId?: string;
}

export default function FactureEditor({ factureId }: FactureEditorProps) {
  const router = useRouter();
  const { companyId, user } = useAuth();
  const { data: clientsData } = useClients({ limit: 200 });
  const { data: projectsData, isLoading: loadingProjects } = useProjects({ limit: 200 });
  const { data: architectPortals = [], isLoading: loadingArchitectPortals } = useArchitectPortals();
  const { data: existingFacture, isLoading: loadingFacture } = useFacture(factureId);
  const supabase = createClient();

  const createFacture = useCreateFacture();
  const updateFacture = useUpdateFacture();

  const clients = clientsData?.data || [];
  const isEditMode = !!factureId;

  // Form state
  const [factureType, setFactureType] = useState("facture");
  const [clientId, setClientId] = useState<string>("");
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [tvaRate, setTvaRate] = useState(21);
  const [discountPercent, setDiscountPercent] = useState(0);
  const [paymentDays, setPaymentDays] = useState(30);
  const [notes, setNotes] = useState("");
  const [conditions, setConditions] = useState("");
  const [internalNotes, setInternalNotes] = useState("");
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [projectId, setProjectId] = useState<string>("");

  // Architect validation (gating email/peppol)
  const [architectRequired, setArchitectRequired] = useState(false);
  const [architectPortalId, setArchitectPortalId] = useState<string>("");
  const [architectStatus, setArchitectStatus] = useState<string>("none");
  const [architectValidatedBy, setArchitectValidatedBy] = useState<string>("");
  const [architectValidatedAt, setArchitectValidatedAt] = useState<string>("");
  const [architectComment, setArchitectComment] = useState<string>("");

  // Line items
  const [items, setItems] = useState<LineItem[]>([
    { position: 1, category: "", description: "", quantity: 1, unit: "pce", unit_price: 0, isNew: true },
  ]);

  const [saving, setSaving] = useState(false);
  const [sendingPeppol, setSendingPeppol] = useState(false);

  // Load existing facture data
  useEffect(() => {
    if (existingFacture && isEditMode) {
      const f = existingFacture as any;
      setFactureType(f.type || "facture");
      setClientId(f.client_id || "");
      setProjectId(f.project_id || "");
      setSubject(f.subject || "");
      setDescription(f.description || "");
      setTvaRate(f.tva_rate ?? 21);
      setDiscountPercent(f.discount_percent ?? 0);
      setNotes(f.notes || "");
      setConditions(f.conditions || "");
      setInternalNotes(f.internal_notes || "");

      setArchitectRequired(!!f.architect_required);
      setArchitectPortalId(f.architect_portal_id || "");
      setArchitectStatus(f.architect_status || (f.architect_required ? "pending" : "none"));
      setArchitectValidatedBy(f.architect_validated_by || "");
      setArchitectValidatedAt(f.architect_validated_at || "");
      setArchitectComment(f.architect_comment || "");

      if (f.items && f.items.length > 0) {
        const sortedItems = [...f.items].sort((a: any, b: any) => a.position - b.position);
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
  }, [existingFacture, isEditMode]);

  // Calculate totals
  const totals = calculateDocumentTotals(
    items.map((i) => ({ quantity: i.quantity, unit_price: i.unit_price })),
    tvaRate,
    discountPercent
  );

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

  const removeLine = useCallback((index: number) => {
    setItems((prev) => {
      const updated = prev.filter((_, i) => i !== index);
      return updated.map((item, i) => ({ ...item, position: i + 1 }));
    });
  }, []);

  const updateLine = useCallback(
    (index: number, field: keyof LineItem, value: string | number) => {
      setItems((prev) =>
        prev.map((item, i) => (i === index ? { ...item, [field]: value } : item))
      );
    },
    []
  );

  const generateReference = () => {
    const year = new Date().getFullYear();
    const num = Math.floor(Math.random() * 900) + 100;
    return `FAC-${year}-${num}`;
  };

  const handleSave = async (status: string = "brouillon") => {
    if (!companyId) return;
    if (!subject.trim()) {
      toast.error("L'objet de la facture est requis");
      return;
    }
    if (architectRequired && !architectPortalId) {
      toast.error("Sélectionnez un portail architecte (validation requise)");
      return;
    }

    setSaving(true);
    try {
      const issueDate = new Date().toISOString().split("T")[0];
      const dueDate = new Date(Date.now() + paymentDays * 24 * 60 * 60 * 1000)
        .toISOString()
        .split("T")[0];

      // Generate structured communication
      const commNum = Math.floor(Math.random() * 9000000000) + 1000000000;
      const structuredComm = generateStructuredCommunication(commNum);

      if (isEditMode && factureId) {
        // Update existing facture
        await updateFacture.mutateAsync({
          id: factureId,
          data: {
            client_id: clientId || null,
            project_id: projectId || null,
            type: factureType,
            subject,
            description: description || null,
            status,
            due_date: dueDate,
            subtotal: totals.subtotal,
            discount_percent: discountPercent,
            discount_amount: totals.discountAmount,
            tva_rate: tvaRate,
            tva_amount: totals.tvaAmount,
            total_ttc: totals.total,
            amount_remaining: totals.total - ((existingFacture as any)?.amount_paid || 0),
            notes: notes || null,
            conditions: conditions || null,
            internal_notes: internalNotes || null,

            architect_required: architectRequired,
            architect_portal_id: architectRequired ? (architectPortalId || null) : null,
            architect_status: architectRequired ? (architectStatus && architectStatus !== "none" ? architectStatus : "pending") : "none",
            architect_validated_at: architectRequired && (architectStatus === "approved" || architectStatus === "rejected") ? (architectValidatedAt || null) : null,
            architect_validated_by: architectRequired && (architectStatus === "approved" || architectStatus === "rejected") ? (architectValidatedBy || null) : null,
            architect_comment: architectRequired && (architectStatus === "approved" || architectStatus === "rejected") ? (architectComment || null) : null,
          },
        });

        // Handle items
        const existingItems = (existingFacture as any)?.items || [];
        const currentIds = new Set(items.filter((i) => i.id).map((i) => i.id));

        for (const existing of existingItems) {
          if (!currentIds.has(existing.id)) {
            await supabase.from("facture_items").delete().eq("id", existing.id);
          }
        }

        for (const item of items) {
          if (item.id && !item.isNew) {
            await supabase
              .from("facture_items")
              .update({
                position: item.position,
                category: item.category || null,
                description: item.description,
                quantity: item.quantity,
                unit: item.unit,
                unit_price: item.unit_price,
              })
              .eq("id", item.id);
          } else if (item.description.trim()) {
            await supabase.from("facture_items").insert({
              facture_id: factureId,
              position: item.position,
              category: item.category || null,
              description: item.description,
              quantity: item.quantity,
              unit: item.unit || "pce",
              unit_price: item.unit_price,
            });
          }
        }

        toast.success("Facture mise \u00E0 jour");
      } else {
        // Create new facture
        const reference = generateReference();
        const newFacture = await createFacture.mutateAsync({
          company_id: companyId,
          reference,
          client_id: clientId || null,
          project_id: projectId || null,
          type: factureType,
          subject,
          description: description || null,
          status,
          issue_date: issueDate,
          due_date: dueDate,
          subtotal: totals.subtotal,
          discount_percent: discountPercent,
          discount_amount: totals.discountAmount,
          tva_rate: tvaRate,
          tva_amount: totals.tvaAmount,
          total_ttc: totals.total,
          amount_paid: 0,
          amount_remaining: totals.total,
          structured_communication: structuredComm,
          notes: notes || null,
          conditions: conditions || null,
          internal_notes: internalNotes || null,
          created_by: user?.id || null,

          architect_required: architectRequired,
          architect_portal_id: architectRequired ? (architectPortalId || null) : null,
          architect_status: architectRequired ? "pending" : "none",
        });

        // Add line items
        for (const item of items) {
          if (item.description.trim()) {
            await supabase.from("facture_items").insert({
              facture_id: newFacture.id,
              position: item.position,
              category: item.category || null,
              description: item.description,
              quantity: item.quantity,
              unit: item.unit || "pce",
              unit_price: item.unit_price,
            });
          }
        }

        toast.success("Facture cr\u00E9\u00E9e avec succ\u00E8s");
        router.push(`/factures/${newFacture.id}`);
        return;
      }

      router.push("/factures");
    } catch (error: any) {
      console.error("Save error:", error);
      toast.error(error.message || "Erreur lors de la sauvegarde");
    } finally {
      setSaving(false);
    }
  };

  if (isEditMode && loadingFacture) {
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
          onClick={() => router.push("/factures")}
          className="flex items-center gap-2 text-sm text-slate-400 hover:text-white transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Retour aux factures
        </button>
        <div className="flex items-center gap-2">
          {isEditMode && factureId && (
            <>
              <button
                onClick={() => window.open(`/api/pdf/facture/${factureId}`, "_blank")}
                className="btn-secondary text-sm"
              >
                <Eye className="w-4 h-4" />
                Aper\u00E7u PDF
              </button>
              <button
                onClick={() =>
                  window.open(`/api/pdf/facture/${factureId}?download=true`, "_blank")
                }
                className="btn-secondary text-sm"
              >
                <Download className="w-4 h-4" />
                T\u00E9l\u00E9charger
              </button>
              <button
                onClick={() => window.open(`/api/peppol/facture/${factureId}/xml?download=true`, "_blank")}
                className="btn-secondary text-sm"
                title="Exporter UBL (XML)"
              >
                <FileCode2 className="w-4 h-4" />
                Exporter UBL
              </button>
              <button
                onClick={async () => {
                  setSendingPeppol(true);
                  try {
                    const res = await fetch(`/api/peppol/facture/${factureId}/send`, { method: "POST" });
                    const json = await res.json();
                    if (!res.ok) throw new Error(json.error || "Erreur");
                    toast.success("Transmission Peppol envoyee (mock)");
                  } catch (e: any) {
                    toast.error(e?.message || "Erreur Peppol");
                  } finally {
                    setSendingPeppol(false);
                  }
                }}
                className={clsx("btn-primary text-sm", sendingPeppol ? "opacity-80" : "")}
                disabled={sendingPeppol}
                title="Envoyer via Peppol (provider mock)"
              >
                {sendingPeppol ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                Envoyer Peppol
              </button>
            </>
          )}
          <button
            onClick={() => handleSave("brouillon")}
            disabled={saving}
            className="btn-secondary text-sm"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            Sauvegarder brouillon
          </button>
          <button
            onClick={() => handleSave("envoyee")}
            disabled={saving}
            className="btn-primary text-sm"
          >
            <Send className="w-4 h-4" />
            Enregistrer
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
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1.5">
                  Type de document
                </label>
                <select
                  value={factureType}
                  onChange={(e) => setFactureType(e.target.value)}
                  className="input-field w-full"
                >
                  {FACTURE_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>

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

              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1.5">
                  Chantier (optionnel)
                </label>
                {loadingProjects ? (
                  <div className="h-10 rounded-xl bg-dashboard-card border border-dashboard-border animate-pulse" />
                ) : (
                  <select
                    value={projectId}
                    onChange={(e) => setProjectId(e.target.value)}
                    className="input-field w-full"
                  >
                    <option value="">Aucun chantier</option>
                    {(projectsData?.data || []).map((p: any) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>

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

              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1.5">
                  D\u00E9lai de paiement
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    value={paymentDays}
                    onChange={(e) => setPaymentDays(parseInt(e.target.value) || 30)}
                    min={1}
                    className="input-field w-24"
                  />
                  <span className="text-xs text-slate-500">jours</span>
                </div>
              </div>

              <div className="col-span-2">
                <label className="block text-xs font-medium text-slate-400 mb-1.5">
                  Objet de la facture *
                </label>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Ex: Travaux de r\u00E9novation — Phase 1"
                  className="input-field w-full"
                />
              </div>

              <div className="col-span-2">
                <label className="block text-xs font-medium text-slate-400 mb-1.5">
                  Description
                </label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={2}
                  className="input-field w-full resize-none"
                  placeholder="Description d\u00E9taill\u00E9e..."
                />
              </div>
            </div>
          </div>

          {/* Architect validation */}
          <div className="glass-card p-6">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-accent-blue/10 flex items-center justify-center">
                  <ShieldCheck className="w-5 h-5 text-accent-blue" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-white">Validation architecte</h3>
                  <p className="text-xs text-slate-500 mt-1">
                    Option: bloquer l&apos;envoi email et l&apos;envoi Peppol tant que l&apos;architecte n&apos;a pas approuve la facture.
                  </p>
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={architectRequired}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setArchitectRequired(checked);
                    if (!checked) {
                      setArchitectStatus("none");
                      setArchitectPortalId("");
                      setArchitectValidatedAt("");
                      setArchitectValidatedBy("");
                      setArchitectComment("");
                    } else {
                      if (!architectStatus || architectStatus === "none") setArchitectStatus("pending");
                    }
                  }}
                />
                Validation requise
              </label>
            </div>

            {architectRequired ? (
              <div className="mt-4 grid grid-cols-1 lg:grid-cols-3 gap-4 items-end">
                <div className="lg:col-span-2">
                  <label className="block text-xs font-medium text-slate-400 mb-1.5">Portail architecte</label>
                  {loadingArchitectPortals ? (
                    <div className="h-10 rounded-xl bg-dashboard-card border border-dashboard-border animate-pulse" />
                  ) : (
                    <select
                      value={architectPortalId}
                      onChange={(e) => {
                        const next = e.target.value;
                        setArchitectPortalId(next);
                        // Any change should re-trigger validation
                        if (next && architectStatus !== "pending") {
                          setArchitectStatus("pending");
                          setArchitectValidatedAt("");
                          setArchitectValidatedBy("");
                          setArchitectComment("");
                        }
                      }}
                      className="input-field w-full"
                    >
                      <option value="">Selectionner...</option>
                      {(architectPortals as any[]).map((p: any) => (
                        <option key={p.id} value={p.id}>
                          {p.architect_name || "Architecte"}{p.project?.name ? ` • ${p.project.name}` : ""}
                        </option>
                      ))}
                    </select>
                  )}
                  <p className="text-[10px] text-slate-600 mt-1">
                    Conseil: creez un portail dans &quot;Portail Architecte&quot; et assignez-le ici.
                  </p>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1.5">Statut</label>
                  <div className="flex items-center gap-2">
                    <span
                      className={clsx(
                        "text-xs font-bold px-2 py-1 rounded-full",
                        architectStatus === "approved"
                          ? "bg-green-500/10 text-green-400"
                          : architectStatus === "rejected"
                          ? "bg-red-500/10 text-red-400"
                          : architectStatus === "pending"
                          ? "bg-orange-500/10 text-orange-400"
                          : "bg-slate-500/10 text-slate-400"
                      )}
                    >
                      {architectStatus === "approved"
                        ? "Approuvee"
                        : architectStatus === "rejected"
                        ? "Rejetee"
                        : architectStatus === "pending"
                        ? "En attente"
                        : "Aucune"}
                    </span>
                    {architectPortalId ? (
                      <button
                        className="btn-secondary text-xs"
                        type="button"
                        onClick={() => {
                          const portal = (architectPortals as any[]).find((p: any) => p.id === architectPortalId);
                          const token = portal?.access_token;
                          if (!token) {
                            toast.error("Token du portail introuvable");
                            return;
                          }
                          window.open(`/portal/architecte/${token}`, "_blank");
                        }}
                      >
                        Ouvrir portail
                      </button>
                    ) : null}
                  </div>
                  {architectComment ? (
                    <p className="text-[11px] text-slate-500 mt-2">
                      Commentaire: <span className="text-slate-300">{architectComment}</span>
                    </p>
                  ) : null}
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-600 mt-4">Aucune validation requise.</p>
            )}
          </div>

          {/* Line items — same structure as devis */}
          <div className="glass-card p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-white">Lignes de facture</h3>
              <button onClick={addLine} className="btn-secondary text-xs">
                <Plus className="w-3.5 h-3.5" />
                Ajouter une ligne
              </button>
            </div>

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

            <div className="space-y-1">
              {items.map((item, index) => (
                <div
                  key={index}
                  className="grid grid-cols-[40px_120px_1fr_80px_90px_110px_110px_40px] gap-2 items-center p-2 rounded-lg hover:bg-dashboard-card/50 group"
                >
                  <span className="text-xs text-slate-500 text-center">{item.position}</span>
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
                    onChange={(e) => updateLine(index, "description", e.target.value)}
                    placeholder="Description du poste..."
                    className="input-field-sm text-xs"
                  />
                  <input
                    type="number"
                    value={item.quantity}
                    onChange={(e) => updateLine(index, "quantity", parseFloat(e.target.value) || 0)}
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
                      <option key={u.value} value={u.value}>{u.label}</option>
                    ))}
                  </select>
                  <input
                    type="number"
                    value={item.unit_price}
                    onChange={(e) => updateLine(index, "unit_price", parseFloat(e.target.value) || 0)}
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
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <button
              onClick={addLine}
              className="w-full mt-3 py-2.5 border border-dashed border-dashboard-border rounded-lg text-xs text-slate-500 hover:text-accent-blue hover:border-accent-blue transition-colors"
            >
              + Ajouter une ligne
            </button>
          </div>

          {/* Notes */}
          <div className="glass-card p-6">
            <button
              onClick={() => setShowAdvanced(!showAdvanced)}
              className="flex items-center gap-2 text-sm font-medium text-slate-400 hover:text-white transition-colors w-full"
            >
              {showAdvanced ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              Notes et conditions
            </button>
            {showAdvanced && (
              <div className="mt-4 space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1.5">Notes</label>
                  <textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    rows={3}
                    className="input-field w-full resize-none"
                    placeholder="Notes pour le client..."
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1.5">Conditions</label>
                  <textarea
                    value={conditions}
                    onChange={(e) => setConditions(e.target.value)}
                    rows={3}
                    className="input-field w-full resize-none"
                    placeholder="Conditions de paiement..."
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1.5">Notes internes</label>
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
          <div className="glass-card p-6 sticky top-6">
            <h3 className="text-sm font-semibold text-white mb-4">R\u00E9sum\u00E9</h3>

            <div className="space-y-3">
              <div className="flex justify-between text-sm">
                <span className="text-slate-400">Sous-total HTVA</span>
                <span className="text-white font-medium">{formatCurrency(totals.subtotal)}</span>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-sm text-slate-400 flex-shrink-0">Remise</span>
                <input
                  type="number"
                  value={discountPercent}
                  onChange={(e) => setDiscountPercent(parseFloat(e.target.value) || 0)}
                  min={0}
                  max={100}
                  step={0.5}
                  className="input-field-sm text-xs w-16 text-center"
                />
                <span className="text-xs text-slate-500">%</span>
                <span className="text-sm text-red-400 font-medium ml-auto">
                  {discountPercent > 0 ? `-${formatCurrency(totals.discountAmount)}` : "\u2014"}
                </span>
              </div>

              {discountPercent > 0 && (
                <div className="flex justify-between text-sm">
                  <span className="text-slate-400">Apr\u00E8s remise</span>
                  <span className="text-white font-medium">{formatCurrency(totals.subtotalAfterDiscount)}</span>
                </div>
              )}

              <div className="flex justify-between text-sm">
                <span className="text-slate-400">TVA ({tvaRate}%)</span>
                <span className="text-white font-medium">{formatCurrency(totals.tvaAmount)}</span>
              </div>

              <div className="border-t border-dashboard-border pt-3 mt-3">
                <div className="flex justify-between">
                  <span className="text-lg font-bold text-white">Total TTC</span>
                  <span className="text-lg font-bold text-accent-blue">{formatCurrency(totals.total)}</span>
                </div>
              </div>
            </div>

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
