"use client";

import React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { clientSchema, type ClientFormData } from "@/lib/utils/validators";
import Select from "@/components/ui/Select";
import type { Client } from "@/lib/types";

interface ClientFormProps {
  client?: Client | null;
  onSubmit: (data: ClientFormData) => void;
  onCancel: () => void;
  isLoading?: boolean;
}

export default function ClientForm({ client, onSubmit, onCancel, isLoading }: ClientFormProps) {
  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors },
  } = useForm<ClientFormData>({
    resolver: zodResolver(clientSchema),
    defaultValues: client
      ? {
          first_name: client.first_name,
          last_name: client.last_name,
          company_name: client.company_name || "",
          email: client.email || "",
          phone: client.phone || "",
          mobile: client.mobile || "",
          address: client.address || "",
          postal_code: client.postal_code || "",
          city: client.city || "",
          tva_number: client.tva_number || "",
          status: client.status as ClientFormData["status"],
          pipeline_stage: client.pipeline_stage as ClientFormData["pipeline_stage"],
          source: (client.source as ClientFormData["source"]) || undefined,
          notes: client.notes || "",
        }
      : {
          status: "prospect",
          pipeline_stage: "nouveau",
        },
  });

  const status = watch("status");
  const pipelineStage = watch("pipeline_stage");

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="text-xs font-medium text-slate-400 mb-1.5 block">Prénom *</label>
          <input {...register("first_name")} className="input-field" placeholder="Jean" />
          {errors.first_name && <p className="text-xs text-red-400 mt-1">{errors.first_name.message}</p>}
        </div>
        <div>
          <label className="text-xs font-medium text-slate-400 mb-1.5 block">Nom *</label>
          <input {...register("last_name")} className="input-field" placeholder="Dupont" />
          {errors.last_name && <p className="text-xs text-red-400 mt-1">{errors.last_name.message}</p>}
        </div>
      </div>

      <div>
        <label className="text-xs font-medium text-slate-400 mb-1.5 block">Entreprise</label>
        <input {...register("company_name")} className="input-field" placeholder="Construction Martin SA" />
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="text-xs font-medium text-slate-400 mb-1.5 block">Email</label>
          <input {...register("email")} type="email" className="input-field" placeholder="jean@email.be" />
          {errors.email && <p className="text-xs text-red-400 mt-1">{errors.email.message}</p>}
        </div>
        <div>
          <label className="text-xs font-medium text-slate-400 mb-1.5 block">Téléphone</label>
          <input {...register("phone")} className="input-field" placeholder="+32 2 123 45 67" />
        </div>
      </div>

      <div>
        <label className="text-xs font-medium text-slate-400 mb-1.5 block">Mobile</label>
        <input {...register("mobile")} className="input-field" placeholder="+32 470 12 34 56" />
      </div>

      <div>
        <label className="text-xs font-medium text-slate-400 mb-1.5 block">Adresse</label>
        <input {...register("address")} className="input-field" placeholder="Rue de la Construction 42" />
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="text-xs font-medium text-slate-400 mb-1.5 block">Code postal</label>
          <input {...register("postal_code")} className="input-field" placeholder="1000" maxLength={4} />
          {errors.postal_code && <p className="text-xs text-red-400 mt-1">{errors.postal_code.message}</p>}
        </div>
        <div>
          <label className="text-xs font-medium text-slate-400 mb-1.5 block">Ville</label>
          <input {...register("city")} className="input-field" placeholder="Bruxelles" />
        </div>
      </div>

      <div>
        <label className="text-xs font-medium text-slate-400 mb-1.5 block">N° TVA</label>
        <input {...register("tva_number")} className="input-field" placeholder="BE0xxx.xxx.xxx" />
      </div>

      <div className="grid grid-cols-2 gap-4">
        <Select
          label="Statut"
          value={status || "prospect"}
          onChange={(val) => setValue("status", val as ClientFormData["status"])}
          options={[
            { value: "prospect", label: "Prospect" },
            { value: "client", label: "Client" },
            { value: "vip", label: "VIP" },
            { value: "inactif", label: "Inactif" },
          ]}
        />
        <Select
          label="Pipeline"
          value={pipelineStage || "nouveau"}
          onChange={(val) => setValue("pipeline_stage", val as ClientFormData["pipeline_stage"])}
          options={[
            { value: "nouveau", label: "Nouveau" },
            { value: "contacte", label: "Contacté" },
            { value: "devis_envoye", label: "Devis envoyé" },
            { value: "negociation", label: "Négociation" },
            { value: "gagne", label: "Gagné" },
            { value: "perdu", label: "Perdu" },
          ]}
        />
      </div>

      <div>
        <label className="text-xs font-medium text-slate-400 mb-1.5 block">Notes</label>
        <textarea
          {...register("notes")}
          className="input-field min-h-[80px] resize-y"
          placeholder="Notes internes..."
        />
      </div>

      <div className="flex items-center gap-3 pt-4 border-t border-dashboard-border">
        <button type="button" onClick={onCancel} className="btn-secondary flex-1 justify-center">
          Annuler
        </button>
        <button type="submit" disabled={isLoading} className="btn-primary flex-1 justify-center">
          {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : client ? "Modifier" : "Créer"}
        </button>
      </div>
    </form>
  );
}
