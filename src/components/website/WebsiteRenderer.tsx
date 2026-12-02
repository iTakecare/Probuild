"use client";

import React, { useMemo } from "react";
import { ArrowRight, CheckCircle2, Sparkles } from "lucide-react";
import ContactBlock from "./blocks/ContactBlock";
import { clsx } from "clsx";

type WebsiteBlock =
  | { id: string; type: "hero"; data: { title?: string; subtitle?: string; cta_text?: string; cta_href?: string } }
  | { id: string; type: "text"; data: { heading?: string; body?: string } }
  | { id: string; type: "features"; data: { heading?: string; items?: Array<{ title: string; description?: string }> } }
  | { id: string; type: "gallery"; data: { heading?: string; images?: Array<{ url: string; caption?: string }> } }
  | { id: string; type: "contact"; data: { heading?: string; description?: string; submit_label?: string } };

function normalizeBlocks(input: any): WebsiteBlock[] {
  if (!Array.isArray(input)) return [];
  return input
    .map((b) => {
      if (!b || typeof b !== "object") return null;
      if (!b.id || !b.type) return null;
      return b as WebsiteBlock;
    })
    .filter(Boolean) as WebsiteBlock[];
}

export default function WebsiteRenderer({
  company,
  companyId,
  pageSlug,
  blocks,
}: {
  company?: { name?: string; logo_url?: string | null; phone?: string | null; email?: string | null };
  companyId: string;
  pageSlug: string;
  blocks: any;
}) {
  const normalized = useMemo(() => normalizeBlocks(blocks), [blocks]);

  const companyName = company?.name || "Entreprise";
  const headerLinks = normalized
    .map((b) => (b.type === "contact" ? { id: "contact", label: "Contact" } : null))
    .filter(Boolean) as Array<{ id: string; label: string }>;

  return (
    <div className="pb-website min-h-screen bg-[#0b0d13] text-slate-100">
      {/* Ambient background */}
      <div className="pointer-events-none fixed inset-0 -z-10">
        <div className="absolute -top-40 left-1/2 h-[520px] w-[820px] -translate-x-1/2 rounded-full bg-gradient-to-r from-accent-blue/25 via-accent-purple/15 to-transparent blur-3xl" />
        <div className="absolute top-64 -left-40 h-[420px] w-[420px] rounded-full bg-accent-blue/10 blur-3xl" />
        <div className="absolute bottom-0 right-0 h-[520px] w-[520px] rounded-full bg-accent-purple/10 blur-3xl" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_10%,rgba(255,255,255,0.06),transparent_40%),radial-gradient(circle_at_80%_0%,rgba(255,255,255,0.04),transparent_35%)]" />
      </div>

      {/* Header */}
      <header className="sticky top-0 z-20 border-b border-white/10 bg-black/30 backdrop-blur-xl">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center overflow-hidden">
              {company?.logo_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={company.logo_url} alt={companyName} className="w-full h-full object-cover" />
              ) : (
                <Sparkles className="w-4 h-4 text-accent-blue" />
              )}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-extrabold tracking-tight text-white truncate">{companyName}</p>
              <p className="text-[11px] text-slate-400 truncate">BuildFlow Website</p>
            </div>
          </div>

          <nav className="hidden md:flex items-center gap-2">
            {headerLinks.map((l) => (
              <a
                key={l.id}
                href={`#${l.id}`}
                className="px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-200 hover:bg-white/5 border border-transparent hover:border-white/10 transition-colors"
              >
                {l.label}
              </a>
            ))}
          </nav>
        </div>
      </header>

      {/* Content */}
      <main>
        {normalized.length === 0 ? (
          <section className="py-20">
            <div className="max-w-5xl mx-auto px-4 text-center">
              <h1 className="text-3xl md:text-5xl font-extrabold tracking-tight text-white">
                Page vide
              </h1>
              <p className="text-sm text-slate-400 mt-4">
                Cette page n&apos;a pas encore de blocs de contenu.
              </p>
            </div>
          </section>
        ) : (
          normalized.map((b) => {
            if (b.type === "hero") {
              const title = b.data?.title || companyName;
              const subtitle = b.data?.subtitle || "Construction, rénovation et suivi de chantier en Belgique.";
              const ctaText = b.data?.cta_text || "Demander un devis";
              const ctaHref = b.data?.cta_href || "#contact";
              return (
                <section key={b.id} className="py-20 md:py-28">
                  <div className="max-w-6xl mx-auto px-4">
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
                      <div className="lg:col-span-7">
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/5 border border-white/10 text-[11px] text-slate-300">
                          <CheckCircle2 className="w-3.5 h-3.5 text-green-400" />
                          Devis, planning, suivi et transparence.
                        </div>
                        <h1 className="mt-4 text-4xl md:text-6xl font-extrabold tracking-tight text-white">
                          {title}
                        </h1>
                        <p className="mt-4 text-base md:text-lg text-slate-300 leading-relaxed max-w-2xl">
                          {subtitle}
                        </p>
                        <div className="mt-8 flex flex-col sm:flex-row gap-3">
                          <a
                            href={ctaHref}
                            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-2xl bg-gradient-to-r from-accent-blue to-accent-purple text-white font-semibold"
                          >
                            {ctaText}
                            <ArrowRight className="w-4 h-4" />
                          </a>
                          <a
                            href="#contact"
                            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-2xl bg-white/5 border border-white/10 text-slate-200 font-semibold hover:bg-white/10"
                          >
                            Contact rapide
                          </a>
                        </div>
                      </div>

                      <div className="lg:col-span-5">
                        <div className="rounded-3xl border border-white/10 bg-gradient-to-br from-white/10 to-white/5 p-6 backdrop-blur-xl">
                          <div className="grid grid-cols-2 gap-3">
                            {[
                              { k: "Chantiers", v: "Suivi temps réel" },
                              { k: "Lots", v: "Marge par corps de métier" },
                              { k: "Sous-traitants", v: "Consultations + offres" },
                              { k: "Facturation", v: "PDF + Peppol" },
                            ].map((x) => (
                              <div key={x.k} className="rounded-2xl bg-black/20 border border-white/10 p-4">
                                <p className="text-xs text-slate-400">{x.k}</p>
                                <p className="text-sm font-bold text-white mt-1">{x.v}</p>
                              </div>
                            ))}
                          </div>
                          <p className="text-[11px] text-slate-500 mt-4">
                            Site généré depuis BuildFlow (blocs de contenu).
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                </section>
              );
            }

            if (b.type === "text") {
              return (
                <section key={b.id} className="py-14">
                  <div className="max-w-5xl mx-auto px-4">
                    {b.data?.heading && (
                      <h2 className="text-2xl md:text-3xl font-extrabold tracking-tight text-white">
                        {b.data.heading}
                      </h2>
                    )}
                    {b.data?.body && (
                      <p className="text-sm md:text-base text-slate-300 leading-relaxed mt-4 whitespace-pre-line">
                        {b.data.body}
                      </p>
                    )}
                  </div>
                </section>
              );
            }

            if (b.type === "features") {
              const items = Array.isArray(b.data?.items) ? b.data.items : [];
              return (
                <section key={b.id} className="py-14">
                  <div className="max-w-6xl mx-auto px-4">
                    <div className="flex items-end justify-between gap-4">
                      <div>
                        <h2 className="text-2xl md:text-3xl font-extrabold tracking-tight text-white">
                          {b.data?.heading || "Nos services"}
                        </h2>
                        <p className="text-sm text-slate-400 mt-2 max-w-2xl">
                          Une approche structurée: lots, planning, marge, documents, portails.
                        </p>
                      </div>
                    </div>

                    <div className="mt-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {items.length === 0 ? (
                        <div className="text-sm text-slate-400">Aucune fonctionnalité définie.</div>
                      ) : (
                        items.map((it, idx) => (
                          <div key={idx} className="rounded-3xl border border-white/10 bg-white/5 backdrop-blur-xl p-6">
                            <p className="text-base font-extrabold text-white">{it.title}</p>
                            {it.description && <p className="text-sm text-slate-300 mt-2 leading-relaxed">{it.description}</p>}
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </section>
              );
            }

            if (b.type === "gallery") {
              const images = Array.isArray(b.data?.images) ? b.data.images : [];
              return (
                <section key={b.id} className="py-14">
                  <div className="max-w-6xl mx-auto px-4">
                    <h2 className="text-2xl md:text-3xl font-extrabold tracking-tight text-white">
                      {b.data?.heading || "Réalisations"}
                    </h2>
                    <div className="mt-8 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                      {images.length === 0 ? (
                        <div className="text-sm text-slate-400">Galerie vide.</div>
                      ) : (
                        images.map((img, idx) => (
                          <div key={idx} className="rounded-3xl overflow-hidden border border-white/10 bg-white/5">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={img.url} alt={img.caption || "Image"} className="w-full h-40 object-cover" loading="lazy" />
                            {img.caption && (
                              <div className="p-3 text-[11px] text-slate-300">{img.caption}</div>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 mt-3">
                      Astuce: utilisez des URLs publiques d&apos;images (ou un CDN).
                    </p>
                  </div>
                </section>
              );
            }

            if (b.type === "contact") {
              return (
                <ContactBlock
                  key={b.id}
                  companyId={companyId}
                  sourcePage={`/site/${companyId}/${pageSlug}`}
                  heading={b.data?.heading}
                  description={b.data?.description}
                  submitLabel={b.data?.submit_label}
                />
              );
            }

            return null;
          })
        )}
      </main>

      <footer className="border-t border-white/10 bg-black/30 backdrop-blur-xl">
        <div className="max-w-6xl mx-auto px-4 py-10 grid grid-cols-1 md:grid-cols-3 gap-6">
          <div>
            <p className="text-sm font-extrabold text-white">{companyName}</p>
            <p className="text-xs text-slate-500 mt-2">Site propulsé par BuildFlow.</p>
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-300">Contact</p>
            <div className="text-xs text-slate-400 mt-2 space-y-1">
              {company?.email && <p>{company.email}</p>}
              {company?.phone && <p>{company.phone}</p>}
              {!company?.email && !company?.phone && <p>Contactez-nous via le formulaire.</p>}
            </div>
          </div>
          <div className="md:text-right">
            <a
              href="#contact"
              className={clsx(
                "inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl",
                "bg-white/5 border border-white/10 text-slate-200 font-semibold hover:bg-white/10"
              )}
            >
              Démarrer un projet
              <ArrowRight className="w-4 h-4" />
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
