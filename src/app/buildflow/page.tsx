import Link from "next/link";
import { ArrowRight, BarChart3, CalendarClock, Coins, ShieldCheck, Workflow, Wand2 } from "lucide-react";
import Reveal from "@/components/marketing/Reveal";
import LeadForm from "@/components/marketing/LeadForm";
import { clsx } from "clsx";

const valueProps = [
  {
    icon: Workflow,
    title: "Une chaîne continue",
    desc: "Chaque module lit les données des autres et alimente le suivant. Fin de la double saisie.",
  },
  {
    icon: Coins,
    title: "Marge pilotée en temps réel",
    desc: "Budget lots, offres sous-traitants, dépenses et factures se répercutent sur vos indicateurs.",
  },
  {
    icon: CalendarClock,
    title: "Planning connecté",
    desc: "Calendrier + Gantt lots, alertes retards, portails externes pour suivre l'avancement.",
  },
  {
    icon: ShieldCheck,
    title: "Conformité (Belgique)",
    desc: "Facturation structurée + UBL/Peppol (envoi mock possible) et traçabilité des validations.",
  },
];

const flow = [
  { k: "Dashboard", v: "KPI, retards, marge" },
  { k: "Chantier", v: "Projet, budget, équipe" },
  { k: "Métré IA", v: "Quantités assistées" },
  { k: "Lots", v: "Corps de métier" },
  { k: "Sous-traitants", v: "Consultations" },
  { k: "Devis", v: "Analyse & choix" },
  { k: "Marge", v: "Simulation" },
  { k: "Planning", v: "Dates & dépendances" },
  { k: "Facturation", v: "PDF + UBL" },
  { k: "Réception", v: "PV + réserves" },
  { k: "DIU", v: "Dossier final" },
];

const modules = [
  { id: "01", title: "Dashboard Global", desc: "Centre de pilotage: KPI, retards, marge, projets à risque." },
  { id: "02", title: "Gestion des Chantiers", desc: "Créer/structurer un chantier, budget, intervenants, clôture." },
  { id: "03", title: "Métré IA (assisté)", desc: "Importer un plan, valider l'échelle, générer m²/m³/ml, arrondis." },
  { id: "04", title: "Structure des Lots", desc: "Corps de métier, tâches, base budgétaire et planning." },
  { id: "05", title: "Consultation Sous-traitants", desc: "Dossier complet, lien sécurisé, suivi des réponses." },
  { id: "06", title: "Analyse Devis", desc: "Comparatif intelligent, synthèse, impact budget/marge, sélection." },
  { id: "07", title: "Marge & Rentabilité", desc: "Marge par lot, marge globale, scénarios et avenants." },
  { id: "08", title: "Planning Chantier", desc: "Calendrier + Gantt lots, mode manuel ou chaîné." },
  { id: "09", title: "Portail Sous-traitant", desc: "Upload documents, progression, traçabilité des interventions." },
  { id: "10", title: "Portail Architecte", desc: "Validation indépendante: factures, avenants, déblocage paiements." },
  { id: "11", title: "Portail Client", desc: "Transparence: budget, factures, échéances, échanges." },
  { id: "12", title: "Réception", desc: "PV, réserves, signature simple in-app, export PDF." },
  { id: "13", title: "DIU Automatique", desc: "Compilation finale: plans, fiches, attestations, export." },
  { id: "14", title: "Facturation & Peppol", desc: "UBL, workflow de validation, conformité Belgique." },
];

function SectionTitle({ eyebrow, title, desc }: { eyebrow: string; title: string; desc?: string }) {
  return (
    <div className="max-w-2xl">
      <p className="text-[11px] font-bold tracking-wider uppercase text-slate-600">{eyebrow}</p>
      <h2 className="pb-display mt-2 text-2xl md:text-3xl font-extrabold tracking-tight text-slate-950">{title}</h2>
      {desc ? <p className="mt-3 text-sm text-slate-700 leading-relaxed">{desc}</p> : null}
    </div>
  );
}

export default function BuildflowLandingPage() {
  return (
    <>
      {/* Hero */}
      <section className="relative">
        <div className="mx-auto max-w-6xl px-4 pt-14 pb-10 md:pt-20 md:pb-16">
          <Reveal>
            <div className="inline-flex items-center gap-2 rounded-full border border-slate-200/70 bg-white/70 px-3 py-1 text-[11px] font-semibold text-slate-700">
              <Wand2 className="w-3.5 h-3.5 text-blue-700" />
              BuildFlow: CRM + ERP + Chantier, connectés de bout en bout.
            </div>
          </Reveal>

          <div className="mt-5 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
            <div className="lg:col-span-7">
              <Reveal delayMs={80}>
                <h1 className="pb-display text-4xl md:text-6xl font-extrabold tracking-tight text-slate-950">
                  Pilotez vos chantiers{" "}
                  <span className="relative">
                    comme une chaîne continue
                    <span className="absolute -bottom-1 left-0 right-0 h-2 bg-orange-300/60 -z-10" />
                  </span>
                  .
                </h1>
              </Reveal>

              <Reveal delayMs={140}>
                <p className="mt-5 text-base md:text-lg text-slate-700 leading-relaxed max-w-xl">
                  BuildFlow relie vos données <span className="font-semibold">commerciales</span>,{" "}
                  <span className="font-semibold">financières</span> et{" "}
                  <span className="font-semibold">terrain</span> pour suivre la marge, éviter les retards et
                  industrialiser les documents.
                </p>
              </Reveal>

              <Reveal delayMs={190}>
                <div className="mt-7 flex flex-col sm:flex-row gap-3">
                  <Link
                    href="/buildflow#contact"
                    className="inline-flex items-center justify-center gap-2 rounded-2xl px-6 py-3 text-sm font-semibold text-white shadow-sm"
                    style={{
                      background:
                        "linear-gradient(90deg, rgba(37,99,235,1) 0%, rgba(249,115,22,1) 100%)",
                    }}
                  >
                    Demander une démo <ArrowRight className="w-4 h-4" />
                  </Link>
                  <Link
                    href="/buildflow/modules"
                    className="inline-flex items-center justify-center gap-2 rounded-2xl px-6 py-3 text-sm font-semibold border border-slate-200/70 bg-white/70 hover:bg-white transition-colors text-slate-900"
                  >
                    Voir les modules
                  </Link>
                </div>
              </Reveal>

              <Reveal delayMs={240}>
                <div className="mt-8 grid grid-cols-2 md:grid-cols-4 gap-3">
                  {valueProps.map((p) => (
                    <div
                      key={p.title}
                      className="rounded-3xl border border-slate-200/70 bg-white/70 backdrop-blur-xl p-4 shadow-sm"
                    >
                      <div className="w-10 h-10 rounded-2xl bg-slate-950 text-white flex items-center justify-center">
                        <p.icon className="w-5 h-5" />
                      </div>
                      <p className="mt-3 text-sm font-semibold text-slate-950">{p.title}</p>
                      <p className="mt-1 text-[11px] text-slate-600 leading-relaxed">{p.desc}</p>
                    </div>
                  ))}
                </div>
              </Reveal>
            </div>

            {/* Product preview */}
            <div className="lg:col-span-5">
              <Reveal delayMs={120}>
                <div className="rounded-[28px] border border-slate-200/70 bg-white/70 backdrop-blur-xl shadow-sm overflow-hidden">
                  <div className="flex items-center gap-2 px-4 py-3 border-b border-slate-200/70">
                    <span className="h-2.5 w-2.5 rounded-full bg-red-400/80" />
                    <span className="h-2.5 w-2.5 rounded-full bg-yellow-400/80" />
                    <span className="h-2.5 w-2.5 rounded-full bg-green-400/80" />
                    <span className="ml-2 text-[11px] font-semibold text-slate-600">Aperçu</span>
                  </div>
                  <div className="p-5">
                    <div className="grid grid-cols-2 gap-3">
                      {[
                        { k: "Marge", v: "+/− par lot", icon: Coins, c: "bg-blue-500/10 text-blue-700" },
                        { k: "Retards", v: "alertes", icon: CalendarClock, c: "bg-orange-500/10 text-orange-700" },
                        { k: "Sous-traitants", v: "consultations", icon: Workflow, c: "bg-slate-950/5 text-slate-800" },
                        { k: "KPI", v: "dashboard", icon: BarChart3, c: "bg-blue-500/10 text-blue-700" },
                      ].map((x) => (
                        <div key={x.k} className="rounded-3xl border border-slate-200/70 bg-white/70 p-4">
                          <div className={clsx("w-10 h-10 rounded-2xl flex items-center justify-center", x.c)}>
                            <x.icon className="w-5 h-5" />
                          </div>
                          <p className="mt-3 text-sm font-semibold text-slate-950">{x.k}</p>
                          <p className="mt-1 text-[11px] text-slate-600">{x.v}</p>
                        </div>
                      ))}
                    </div>
                    <div className="mt-4 rounded-3xl border border-slate-200/70 bg-gradient-to-r from-blue-600 to-orange-500 p-[1px]">
                      <div className="rounded-3xl bg-white/90 p-4">
                        <p className="text-xs font-semibold text-slate-900">Ce qui change</p>
                        <p className="mt-1 text-[11px] text-slate-600 leading-relaxed">
                          Un devis accepté déclenche un chantier, les lots structurent le budget, les offres sous-traitants
                          mettent à jour la dépense, le planning suit l&apos;avancement, la facturation est conforme.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </Reveal>
            </div>
          </div>
        </div>
      </section>

      {/* Architecture */}
      <section id="architecture" className="mx-auto max-w-6xl px-4 py-14 md:py-18">
        <Reveal>
          <SectionTitle
            eyebrow="Architecture globale"
            title="Tout est connecté, sans ressaisie"
            desc="BuildFlow fonctionne comme un écosystème: chaque étape reprend les données existantes, recalcule les indicateurs et prépare la suivante."
          />
        </Reveal>

        <Reveal delayMs={80}>
          <div className="mt-6 rounded-3xl border border-slate-200/70 bg-white/70 backdrop-blur-xl p-6 shadow-sm">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <p className="text-xs font-semibold text-slate-700">Flux logique (exemple)</p>
              <p className="text-[11px] text-slate-600">
                Du pilotage stratégique jusqu&apos;au DIU. Même donnée, plusieurs usages.
              </p>
            </div>
            <div className="mt-5 overflow-x-auto pb-2">
              <div className="min-w-[960px] flex items-center gap-3">
                {flow.map((s, idx) => (
                  <div key={s.k} className="flex items-center gap-3">
                    <div className="rounded-2xl border border-slate-200/70 bg-white px-4 py-3">
                      <p className="text-xs font-extrabold text-slate-900">{s.k}</p>
                      <p className="text-[11px] text-slate-600 mt-0.5">{s.v}</p>
                    </div>
                    {idx < flow.length - 1 ? (
                      <div className="h-[2px] w-8 bg-gradient-to-r from-blue-600 to-orange-500 opacity-70" />
                    ) : null}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </Reveal>
      </section>

      {/* Modules */}
      <section className="mx-auto max-w-6xl px-4 py-14 md:py-18">
        <Reveal>
          <SectionTitle
            eyebrow="Modules"
            title="Une plateforme, 14 briques qui s'enchaînent"
            desc="Vous pouvez démarrer petit (CRM/ERP) puis activer le chantier, les lots, les portails et l'automatisation documentaire."
          />
        </Reveal>

        <div className="mt-7 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {modules.map((m, i) => (
            <Reveal key={m.id} delayMs={40 + i * 20}>
              <div className="rounded-3xl border border-slate-200/70 bg-white/70 backdrop-blur-xl p-5 shadow-sm h-full">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-bold text-slate-600">Module {m.id}</p>
                    <p className="pb-display mt-1 text-base font-extrabold tracking-tight text-slate-950">
                      {m.title}
                    </p>
                  </div>
                  <div className="w-10 h-10 rounded-2xl bg-slate-950 text-white flex items-center justify-center">
                    <span className="text-xs font-extrabold">{m.id}</span>
                  </div>
                </div>
                <p className="mt-3 text-sm text-slate-700 leading-relaxed">{m.desc}</p>
              </div>
            </Reveal>
          ))}
        </div>

        <Reveal delayMs={80}>
          <div className="mt-7 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 rounded-3xl border border-slate-200/70 bg-white/70 backdrop-blur-xl p-6 shadow-sm">
            <div>
              <p className="pb-display text-base font-extrabold text-slate-950">Vous voulez la vue détaillée ?</p>
              <p className="text-sm text-slate-700 mt-1">
                Connexions, rôles, données lues/écrites, automatisations.
              </p>
            </div>
            <Link
              href="/buildflow/modules"
              className="inline-flex items-center justify-center gap-2 rounded-2xl px-5 py-3 text-sm font-semibold border border-slate-200/70 bg-white hover:bg-slate-50 transition-colors text-slate-900"
            >
              Explorer les modules <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </Reveal>
      </section>

      {/* FAQ + Contact */}
      <section id="faq" className="mx-auto max-w-6xl px-4 py-14 md:py-18">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-6">
            <Reveal>
              <SectionTitle
                eyebrow="FAQ"
                title="Questions fréquentes"
                desc="On répond aux points qui bloquent généralement une mise en place."
              />
            </Reveal>

            <div className="mt-6 space-y-3">
              {[
                {
                  q: "BuildFlow remplace-t-il Excel et les outils existants ?",
                  a: "L'objectif est de centraliser les données clés (devis, lots, planning, documents, facturation). Vous pouvez démarrer par un périmètre (ex: devis/factures) puis étendre au chantier.",
                },
                {
                  q: "Est-ce adapté si je travaille avec beaucoup de sous-traitants ?",
                  a: "Oui: consultations par lot, liens sécurisés, dépôt des documents/offres, suivi de réponse et mise à jour du budget lot lors de la sélection.",
                },
                {
                  q: "Le métrê IA est-il 100% automatique ?",
                  a: "Non: il est conçu pour être assisté (import plan, validation échelle, génération/arrondis). L'objectif est la vitesse + contrôle, pas la magie opaque.",
                },
                {
                  q: "Peppol est-il obligatoire ?",
                  a: "En Belgique, la conformité peut être un sujet. BuildFlow génère un UBL (et peut simuler l'envoi via mock). Le workflow de validation (architecte) est traçable.",
                },
              ].map((it) => (
                <Reveal key={it.q}>
                  <details className="group rounded-3xl border border-slate-200/70 bg-white/70 backdrop-blur-xl p-5 shadow-sm">
                    <summary className="cursor-pointer list-none flex items-center justify-between gap-3">
                      <span className="pb-display text-sm font-extrabold text-slate-950">{it.q}</span>
                      <span className="text-slate-500 group-open:rotate-180 transition-transform">▾</span>
                    </summary>
                    <p className="mt-3 text-sm text-slate-700 leading-relaxed">{it.a}</p>
                  </details>
                </Reveal>
              ))}
            </div>
          </div>

          <div id="contact" className="lg:col-span-6">
            <Reveal delayMs={80}>
              <LeadForm />
              <div className="mt-3 text-[11px] text-slate-600">
                Ou créez un compte et explorez l&apos;app:{" "}
                <Link className="underline underline-offset-2 hover:text-slate-950" href="/register">
                  /register
                </Link>
                .
              </div>
            </Reveal>
          </div>
        </div>
      </section>
    </>
  );
}

