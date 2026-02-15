"use client";

import React, { useState, useEffect } from "react";
import Header from "@/components/layout/Header";
import { Building2, Save, Loader2, Upload, Image as ImageIcon } from "lucide-react";
import { useAuth } from "@/lib/hooks/useAuth";
import { createClient } from "@/lib/supabase/client";
import toast from "react-hot-toast";

export default function EntrepriseRoute() {
  const { company, companyId } = useAuth();
  const supabase = createClient();
  const [saving, setSaving] = useState(false);
  const [formData, setFormData] = useState({
    name: "",
    tva_number: "",
    address: "",
    city: "",
    postal_code: "",
    phone: "",
    email: "",
    iban: "",
    tva_rate: 21,
    payment_terms: "30 jours date de facture",
  });

  useEffect(() => {
    if (company) {
      setFormData({
        name: company.name || "",
        tva_number: (company as any).tva_number || "",
        address: (company as any).address || "",
        city: (company as any).city || "",
        postal_code: (company as any).postal_code || "",
        phone: (company as any).phone || "",
        email: (company as any).email || "",
        iban: (company as any).iban || "",
        tva_rate: (company as any).tva_rate || 21,
        payment_terms: (company as any).payment_terms || "30 jours date de facture",
      });
    }
  }, [company]);

  const handleSave = async () => {
    if (!companyId) return;
    setSaving(true);
    try {
      const { error } = await supabase
        .from("companies")
        .update(formData)
        .eq("id", companyId);

      if (error) throw error;
      toast.success("Paramètres sauvegardés");
    } catch (err: any) {
      toast.error(err.message || "Erreur lors de la sauvegarde");
    } finally {
      setSaving(false);
    }
  };

  const updateField = (field: string, value: string | number) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  return (
    <>
      <Header title="Entreprise" subtitle="Profil de l'entreprise" />
      <div className="p-6 lg:p-8">
        <div className="space-y-6 animate-fadeIn">
          {/* Logo Section */}
          <div className="glass-card p-6">
            <h3 className="text-sm font-semibold text-white mb-4 flex items-center gap-2">
              <ImageIcon className="w-4 h-4 text-accent-blue" />
              Logo de l&apos;entreprise
            </h3>
            <div className="flex items-center gap-6">
              <div className="w-24 h-24 rounded-xl bg-dashboard-bg border-2 border-dashed border-dashboard-border flex items-center justify-center">
                <Upload className="w-8 h-8 text-slate-600" />
              </div>
              <div>
                <button className="btn-secondary text-xs">
                  <Upload className="w-4 h-4" />
                  Télécharger un logo
                </button>
                <p className="text-[10px] text-slate-600 mt-2">PNG ou SVG, max 2 Mo</p>
              </div>
            </div>
          </div>

          {/* Company Info */}
          <div className="glass-card p-6">
            <h3 className="text-sm font-semibold text-white mb-6 flex items-center gap-2">
              <Building2 className="w-4 h-4 text-accent-blue" />
              Informations de l&apos;entreprise
            </h3>
            <div className="grid grid-cols-2 gap-6">
              <div>
                <label className="text-xs font-medium text-slate-400 mb-1.5 block">Nom de l&apos;entreprise</label>
                <input type="text" className="input-field" value={formData.name} onChange={(e) => updateField("name", e.target.value)} placeholder="Nom de l'entreprise" />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-400 mb-1.5 block">N° TVA</label>
                <input type="text" className="input-field" value={formData.tva_number} onChange={(e) => updateField("tva_number", e.target.value)} placeholder="BE0XXX.XXX.XXX" />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-400 mb-1.5 block">Adresse</label>
                <input type="text" className="input-field" value={formData.address} onChange={(e) => updateField("address", e.target.value)} placeholder="Rue et numéro" />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-400 mb-1.5 block">Ville</label>
                <input type="text" className="input-field" value={formData.city} onChange={(e) => updateField("city", e.target.value)} placeholder="Ville" />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-400 mb-1.5 block">Code postal</label>
                <input type="text" className="input-field" value={formData.postal_code} onChange={(e) => updateField("postal_code", e.target.value)} placeholder="1000" maxLength={4} />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-400 mb-1.5 block">Téléphone</label>
                <input type="text" className="input-field" value={formData.phone} onChange={(e) => updateField("phone", e.target.value)} placeholder="+32 XXX XX XX XX" />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-400 mb-1.5 block">Email</label>
                <input type="email" className="input-field" value={formData.email} onChange={(e) => updateField("email", e.target.value)} placeholder="contact@entreprise.be" />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-400 mb-1.5 block">IBAN</label>
                <input type="text" className="input-field" value={formData.iban} onChange={(e) => updateField("iban", e.target.value)} placeholder="BE00 0000 0000 0000" />
              </div>
            </div>
          </div>

          {/* Billing Settings */}
          <div className="glass-card p-6">
            <h3 className="text-sm font-semibold text-white mb-6 flex items-center gap-2">
              <Building2 className="w-4 h-4 text-accent-blue" />
              Paramètres de facturation
            </h3>
            <div className="grid grid-cols-2 gap-6">
              <div>
                <label className="text-xs font-medium text-slate-400 mb-1.5 block">Taux de TVA par défaut</label>
                <select className="input-field" value={formData.tva_rate} onChange={(e) => updateField("tva_rate", Number(e.target.value))}>
                  <option value={21}>21% (standard)</option>
                  <option value={6}>6% (rénovation)</option>
                  <option value={0}>0% (exonéré)</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-slate-400 mb-1.5 block">Conditions de paiement</label>
                <input type="text" className="input-field" value={formData.payment_terms} onChange={(e) => updateField("payment_terms", e.target.value)} placeholder="30 jours date de facture" />
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <button className="btn-primary" onClick={handleSave} disabled={saving}>
              {saving ? <><Loader2 className="w-4 h-4 animate-spin" /> Sauvegarde...</> : <><Save className="w-4 h-4" /> Sauvegarder les modifications</>}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
