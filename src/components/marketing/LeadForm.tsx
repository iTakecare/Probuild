"use client";

import React, { useMemo, useState } from "react";
import { Loader2, ArrowRight, CheckCircle2 } from "lucide-react";
import { clsx } from "clsx";

type LeadFormState = {
  name: string;
  company: string;
  email: string;
  phone: string;
  message: string;
};

export default function LeadForm({
  className,
  compact,
}: {
  className?: string;
  compact?: boolean;
}) {
  const [form, setForm] = useState<LeadFormState>({
    name: "",
    company: "",
    email: "",
    phone: "",
    message: "",
  });
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sourcePage = useMemo(() => {
    if (typeof window === "undefined") return null;
    return `${window.location.pathname}${window.location.search}${window.location.hash}`;
  }, []);

  const disabled = sending || sent;

  const submit = async () => {
    setError(null);
    if (!form.name.trim()) {
      setError("Votre nom est requis.");
      return;
    }
    if (!form.email.trim()) {
      setError("Votre email est requis.");
      return;
    }

    setSending(true);
    try {
      const res = await fetch("/api/marketing/lead", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name.trim(),
          company: form.company.trim() || null,
          email: form.email.trim(),
          phone: form.phone.trim() || null,
          message: form.message.trim() || null,
          source_page: sourcePage,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Erreur");
      setSent(true);
    } catch (e: any) {
      setError(e?.message || "Erreur lors de l'envoi");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className={clsx("rounded-3xl border border-slate-200/70 bg-white/70 backdrop-blur-xl p-6 shadow-sm", className)}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="pb-display text-lg font-semibold tracking-tight text-slate-950">Demander une démo</p>
          <p className="text-xs text-slate-600 mt-1">
            Réponse rapide. On vous montre le flux complet: devis → chantier → sous-traitants → facturation.
          </p>
        </div>
        {sent ? <CheckCircle2 className="w-5 h-5 text-green-600 flex-shrink-0 mt-1" /> : null}
      </div>

      {sent ? (
        <div className="mt-4 rounded-2xl border border-green-200 bg-green-50 p-4 text-sm text-green-800">
          Merci. Votre demande a été envoyée. On revient vers vous très vite.
        </div>
      ) : null}

      {error ? (
        <div className="mt-4 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </div>
      ) : null}

      <div className={clsx("mt-5 grid grid-cols-1 gap-3", compact ? "md:grid-cols-2" : "md:grid-cols-2")}>
        <div className="md:col-span-1">
          <label className="block text-[11px] font-semibold text-slate-700 mb-1.5">Nom *</label>
          <input
            className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 placeholder-slate-400 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-200 disabled:opacity-60"
            value={form.name}
            onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
            placeholder="Votre nom"
            disabled={disabled}
          />
        </div>
        <div className="md:col-span-1">
          <label className="block text-[11px] font-semibold text-slate-700 mb-1.5">Entreprise</label>
          <input
            className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 placeholder-slate-400 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-200 disabled:opacity-60"
            value={form.company}
            onChange={(e) => setForm((p) => ({ ...p, company: e.target.value }))}
            placeholder="Nom de société (optionnel)"
            disabled={disabled}
          />
        </div>
        <div className="md:col-span-1">
          <label className="block text-[11px] font-semibold text-slate-700 mb-1.5">Email *</label>
          <input
            type="email"
            className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 placeholder-slate-400 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-200 disabled:opacity-60"
            value={form.email}
            onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
            placeholder="vous@entreprise.be"
            disabled={disabled}
          />
        </div>
        <div className="md:col-span-1">
          <label className="block text-[11px] font-semibold text-slate-700 mb-1.5">Téléphone</label>
          <input
            className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 placeholder-slate-400 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-200 disabled:opacity-60"
            value={form.phone}
            onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
            placeholder="+32 ..."
            disabled={disabled}
          />
        </div>
        <div className="md:col-span-2">
          <label className="block text-[11px] font-semibold text-slate-700 mb-1.5">Message</label>
          <textarea
            className="w-full min-h-[120px] resize-none rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 placeholder-slate-400 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-200 disabled:opacity-60"
            value={form.message}
            onChange={(e) => setForm((p) => ({ ...p, message: e.target.value }))}
            placeholder="Type de projets, nombre de chantiers/mois, contraintes (Peppol, sous-traitants, planning...)"
            disabled={disabled}
          />
        </div>
      </div>

      <div className="mt-4 flex items-center justify-end gap-3">
        <button
          type="button"
          className="inline-flex items-center justify-center gap-2 rounded-2xl px-5 py-3 text-sm font-semibold text-white shadow-sm transition-opacity disabled:opacity-60"
          style={{
            background:
              "linear-gradient(90deg, rgba(37,99,235,1) 0%, rgba(249,115,22,1) 100%)",
          }}
          onClick={() => void submit()}
          disabled={disabled}
        >
          {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />}
          {sending ? "Envoi..." : "Envoyer"}
        </button>
      </div>
    </div>
  );
}

