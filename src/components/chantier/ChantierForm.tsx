"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Save,
  Loader2,
  MapPin,
  Calendar,
  Euro,
  Users,
} from "lucide-react";
import { useAuth } from "@/lib/hooks/useAuth";
import { useClients } from "@/lib/hooks/useClients";
import { useCreateProject } from "@/lib/hooks/useChantiers";
import { createClient } from "@/lib/supabase/client";
import toast from "react-hot-toast";

const STATUS_OPTIONS = [
  { value: "planification", label: "Planification" },
  { value: "en_cours", label: "En cours" },
  { value: "pause", label: "En pause" },
  { value: "termine", label: "Termin\u00E9" },
];

const PRIORITY_OPTIONS = [
  { value: "basse", label: "Basse" },
  { value: "moyenne", label: "Moyenne" },
  { value: "haute", label: "Haute" },
];

export default function ChantierForm() {
  const router = useRouter();
  const { companyId } = useAuth();
  const { data: clientsData } = useClients({ limit: 200 });
  const createProject = useCreateProject();
  const supabase = createClient();

  const clients = clientsData?.data || [];

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [clientId, setClientId] = useState("");
  const [address, setAddress] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [city, setCity] = useState("");
  const [status, setStatus] = useState("planification");
  const [priority, setPriority] = useState("moyenne");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [budget, setBudget] = useState(0);
  const [saving, setSaving] = useState(false);

  // Prefill client on create (e.g. from CRM client detail)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const cid = new URLSearchParams(window.location.search).get("client_id");
    if (cid && !clientId) setClientId(cid);
  }, [clientId]);

  const handleSave = async () => {
    if (!companyId) return;
    if (!name.trim()) {
      toast.error("Le nom du chantier est requis");
      return;
    }

    setSaving(true);
    try {
      const newProject = await createProject.mutateAsync({
        company_id: companyId,
        name,
        description: description || null,
        client_id: clientId || null,
        address: address || null,
        postal_code: postalCode || null,
        city: city || null,
        status,
        priority,
        start_date: startDate || null,
        end_date: endDate || null,
        budget: budget || 0,
      });

      // Initialize default lots (project_phases) to avoid double-saisie later
      const defaultLots = [
        "Gros œuvre",
        "Toiture",
        "Menuiserie",
        "Électricité",
        "Plomberie",
        "Finitions",
      ].map((name, idx) => ({
        project_id: newProject.id,
        name,
        order_index: idx,
        status: "pending",
        progress: 0,
        budget: 0,
        spent: 0,
      }));

      // Best-effort: do not block project creation if lots init fails
      const { error: lotsError } = await supabase.from("project_phases").insert(defaultLots);
      if (lotsError) {
        console.warn("Default lots init failed:", lotsError);
      }

      toast.success("Chantier cr\u00E9\u00E9 avec succ\u00E8s");
      router.push(`/chantiers/${newProject.id}`);
    } catch (error: any) {
      console.error("Save error:", error);
      toast.error(error.message || "Erreur lors de la cr\u00E9ation");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 animate-fadeIn max-w-3xl">
      {/* Top bar */}
      <div className="flex items-center justify-between">
        <button
          onClick={() => router.push("/chantiers")}
          className="flex items-center gap-2 text-sm text-slate-400 hover:text-white transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Retour aux chantiers
        </button>
        <button
          onClick={handleSave}
          disabled={saving}
          className="btn-primary text-sm"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          Cr\u00E9er le chantier
        </button>
      </div>

      {/* Form */}
      <div className="glass-card p-6">
        <h3 className="text-sm font-semibold text-white mb-4">Informations du chantier</h3>
        <div className="grid grid-cols-2 gap-4">
          <div className="col-span-2">
            <label className="block text-xs font-medium text-slate-400 mb-1.5">
              Nom du chantier *
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: R\u00E9novation Villa Lambert"
              className="input-field w-full"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">Client</label>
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
            <label className="block text-xs font-medium text-slate-400 mb-1.5">Statut</label>
            <select value={status} onChange={(e) => setStatus(e.target.value)} className="input-field w-full">
              {STATUS_OPTIONS.map((s) => (
                <option key={s.value} value={s.value}>{s.label}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">Priorit\u00E9</label>
            <select value={priority} onChange={(e) => setPriority(e.target.value)} className="input-field w-full">
              {PRIORITY_OPTIONS.map((p) => (
                <option key={p.value} value={p.value}>{p.label}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">Budget</label>
            <div className="flex items-center gap-2">
              <Euro className="w-4 h-4 text-slate-500" />
              <input
                type="number"
                value={budget || ""}
                onChange={(e) => setBudget(parseFloat(e.target.value) || 0)}
                placeholder="0"
                min={0}
                className="input-field w-full"
              />
            </div>
          </div>

          <div className="col-span-2">
            <label className="block text-xs font-medium text-slate-400 mb-1.5">Description</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              className="input-field w-full resize-none"
              placeholder="Description du chantier..."
            />
          </div>
        </div>
      </div>

      {/* Address */}
      <div className="glass-card p-6">
        <h3 className="text-sm font-semibold text-white mb-4 flex items-center gap-2">
          <MapPin className="w-4 h-4 text-accent-blue" />
          Localisation
        </h3>
        <div className="grid grid-cols-2 gap-4">
          <div className="col-span-2">
            <label className="block text-xs font-medium text-slate-400 mb-1.5">Adresse</label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Rue, num\u00E9ro"
              className="input-field w-full"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">Code postal</label>
            <input
              type="text"
              value={postalCode}
              onChange={(e) => setPostalCode(e.target.value)}
              placeholder="1000"
              maxLength={4}
              className="input-field w-full"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">Ville</label>
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="Bruxelles"
              className="input-field w-full"
            />
          </div>
        </div>
      </div>

      {/* Dates */}
      <div className="glass-card p-6">
        <h3 className="text-sm font-semibold text-white mb-4 flex items-center gap-2">
          <Calendar className="w-4 h-4 text-accent-blue" />
          Planning
        </h3>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">Date de d\u00E9but</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="input-field w-full"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">Date de fin pr\u00E9vue</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="input-field w-full"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
