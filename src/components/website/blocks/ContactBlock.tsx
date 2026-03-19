"use client";

import React, { useState } from "react";
import { Loader2, Send } from "lucide-react";

export default function ContactBlock({
  companyId,
  sourcePage,
  heading,
  description,
  submitLabel,
}: {
  companyId: string;
  sourcePage: string;
  heading?: string;
  description?: string;
  submitLabel?: string;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setError(null);
    if (!name.trim()) {
      setError("Votre nom est requis.");
      return;
    }
    if (!message.trim()) {
      setError("Votre message est requis.");
      return;
    }

    setSending(true);
    try {
      const res = await fetch("/api/site/lead", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company_id: companyId,
          name: name.trim(),
          email: email.trim() || null,
          phone: phone.trim() || null,
          message: message.trim(),
          source_page: sourcePage,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Erreur");
      setSent(true);
      setName("");
      setEmail("");
      setPhone("");
      setMessage("");
    } catch (e: any) {
      setError(e?.message || "Erreur lors de l'envoi");
    } finally {
      setSending(false);
    }
  };

  return (
    <section id="contact" className="py-16">
      <div className="max-w-5xl mx-auto px-4">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 items-start">
          <div>
            <h2 className="text-2xl md:text-3xl font-extrabold tracking-tight text-white">
              {heading || "Contact"}
            </h2>
            {description && (
              <p className="text-sm text-slate-300 mt-3 leading-relaxed">
                {description}
              </p>
            )}
            <p className="text-xs text-slate-500 mt-4">
              Réponse sous 24-48h ouvrées.
            </p>
          </div>

          <div className="rounded-3xl border border-white/10 bg-white/5 backdrop-blur-xl p-6">
            {sent && (
              <div className="mb-4 rounded-2xl bg-green-500/10 border border-green-500/20 p-4 text-sm text-green-200">
                Message envoyé. Merci, nous revenons vers vous rapidement.
              </div>
            )}
            {error && (
              <div className="mb-4 rounded-2xl bg-red-500/10 border border-red-500/20 p-4 text-sm text-red-200">
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="md:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-300 mb-1.5">Nom *</label>
                <input
                  className="w-full px-4 py-3 rounded-2xl bg-black/20 border border-white/10 text-white placeholder-slate-500 text-sm focus:outline-none focus:border-accent-blue/50 focus:ring-2 focus:ring-accent-blue/20"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Votre nom"
                  disabled={sending}
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1.5">Email</label>
                <input
                  type="email"
                  className="w-full px-4 py-3 rounded-2xl bg-black/20 border border-white/10 text-white placeholder-slate-500 text-sm focus:outline-none focus:border-accent-blue/50 focus:ring-2 focus:ring-accent-blue/20"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="vous@email.be"
                  disabled={sending}
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1.5">Téléphone</label>
                <input
                  className="w-full px-4 py-3 rounded-2xl bg-black/20 border border-white/10 text-white placeholder-slate-500 text-sm focus:outline-none focus:border-accent-blue/50 focus:ring-2 focus:ring-accent-blue/20"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="04xx xx xx xx"
                  disabled={sending}
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-300 mb-1.5">Message *</label>
                <textarea
                  className="w-full px-4 py-3 rounded-2xl bg-black/20 border border-white/10 text-white placeholder-slate-500 text-sm focus:outline-none focus:border-accent-blue/50 focus:ring-2 focus:ring-accent-blue/20 resize-none"
                  rows={5}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Décrivez votre projet, délais, localisation, contraintes..."
                  disabled={sending}
                />
              </div>
            </div>

            <div className="mt-4 flex items-center justify-end">
              <button
                type="button"
                onClick={() => void submit()}
                disabled={sending}
                className="px-5 py-3 rounded-2xl bg-gradient-to-r from-accent-blue to-accent-purple text-white font-semibold text-sm flex items-center gap-2 hover:opacity-95 disabled:opacity-60"
              >
                {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                {submitLabel || "Envoyer"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

