import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Check, Clock, Layers3, ShieldCheck, Users2 } from "lucide-react";
import Reveal from "@/components/marketing/Reveal";
import { clsx } from "clsx";

export const metadata: Metadata = {
  title: "Tarifs | BuildFlow",
  description:
    "Tarification BuildFlow: une plateforme connectée (CRM, ERP, chantier, lots, sous-traitants, planning, portails, DIU, UBL/Peppol) adaptée à votre taille et vos modules activés.",
};

type Plan = {
  name: string;
  tagline: string;
  price: string;
  highlight?: boolean;
  features: string[];
  idealFor: string[];
};

const plans: Plan[] = [
  {
    name: "Essentiel",
    tagline: "Démarrer vite, structurer les données clés.",
    price: "Sur devis",
    features: [
      "CRM (pipeline, interactions, suivi)",
      "ERP devis/factures + PDF",
      "Documents (upload, recherche, dossiers)",
      "Rapports de base (indicateurs financiers)",
      "Onboarding guidé",
    ],
    idealFor: ["Artisans et petites équipes", "Besoin de centraliser devis/factures", "Structurer avant le chantier"],
  },
  {
    name: "Chantier",
    tagline: "Connecter le terrain à la marge et au planning.",
    price: "Sur devis",
    highlight: true,
    features: [
      "Tout Essentiel",
      "Gestion chantier + lots",
      "Métré IA assisté (m²/m³/ml, arrondis)",
      "Consultations sous-traitants + comparatif",
      "Marge & rentabilité (par lot + globale)",
      "Planning (manuel ou chaîné) + alertes retards",
      "Réception (PV + réserves + signature in-app)",
      "DIU automatique (compilation documents)",
    ],
    idealFor: [
      "PME qui gèrent plusieurs chantiers",
      "Sous-traitants + lots par corps de métier",
      "Pilotage marge/retards en continu",
    ],
  },
  {
    name: "Entreprise",
    tagline: "Gouvernance, portails, conformité et flux avancés.",
    price: "Sur devis",
    features: [
      "Tout Chantier",
      "Portail client (transparence budget/échéances)",
      "Portail sous-traitant (documents/progression)",
      "Portail architecte (validations, déblocage facturation)",
      "UBL + Peppol (mock acceptable) + workflow traçable",
      "Paramétrage avancé (process, statuts, modèles)",
      "Support prioritaire",
    ],
    idealFor: [
      "Structures multi-projets / multi-rôles",
      "Besoin de portails externes",
      "Conformité et traçabilité renforcées",
    ],
  },
];

function SectionTitle({
  eyebrow,
  title,
  desc,
}: {
  eyebrow: string;
  title: string;
  desc?: string;
}) {
  return (
    <div className="max-w-2xl">
      <p className="text-[11px] font-bold tracking-wider uppercase text-slate-600">{eyebrow}</p>
      <h1 className="pb-display mt-2 text-3xl md:text-5xl font-extrabold tracking-tight text-slate-950">{title}</h1>
      {desc ? <p className="mt-4 text-base text-slate-700 leading-relaxed">{desc}</p> : null}
    </div>
  );
}

function PlanCard({ plan }: { plan: Plan }) {
  return (
    <div
      className={clsx(
        "rounded-[28px] p-[1px] h-full",
        plan.highlight
          ? "bg-gradient-to-r from-blue-600 to-orange-500 shadow-sm"
          : "bg-transparent"
      )}
    >
      <div
        className={clsx(
          "rounded-[27px] border border-slate-200/70 bg-white/70 backdrop-blur-xl p-6 shadow-sm h-full",
          plan.highlight ? "border-transparent" : ""
        )}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="pb-display text-lg font-extrabold tracking-tight text-slate-950">{plan.name}</p>
            <p className="mt-1 text-sm text-slate-700">{plan.tagline}</p>
          </div>
          <div className="flex-shrink-0 text-right">
            <p className="text-[11px] font-semibold text-slate-600">Tarif</p>
            <p className="pb-display text-xl font-extrabold text-slate-950">{plan.price}</p>
          </div>
        </div>

        <div className="mt-5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600">Inclus</p>
          <ul className="mt-3 space-y-2 text-sm text-slate-800">
            {plan.features.map((f) => (
              <li key={f} className="flex gap-2">
                <Check className="w-4 h-4 text-blue-700 mt-0.5 flex-shrink-0" />
                <span>{f}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="mt-5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600">Idéal pour</p>
          <ul className="mt-3 space-y-1 text-sm text-slate-700">
            {plan.idealFor.map((x) => (
              <li key={x} className="flex gap-2">
                <span className="text-slate-400">•</span>
                <span>{x}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="mt-6">
          <Link
            href="/buildflow#contact"
            className={clsx(
              "inline-flex w-full items-center justify-center gap-2 rounded-2xl px-5 py-3 text-sm font-semibold shadow-sm transition-colors",
              plan.highlight
                ? "text-white"
                : "text-slate-900 border border-slate-200/70 bg-white hover:bg-slate-50"
            )}
            style={
              plan.highlight
                ? { background: "linear-gradient(90deg, rgba(37,99,235,1) 0%, rgba(249,115,22,1) 100%)" }
                : undefined
            }
          >
            Demander une démo <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function BuildflowPricingPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-12 md:py-16">
      <Reveal>
        <SectionTitle
          eyebrow="Tarifs"
          title="Un prix aligné sur votre flux, pas sur des cases."
          desc="BuildFlow est modulaire. Le tarif dépend principalement du nombre d'utilisateurs, des modules activés, et du volume de chantiers. On démarre avec un périmètre clair, puis on active le reste quand les données sont prêtes."
        />
      </Reveal>

      <div className="mt-8 grid grid-cols-1 lg:grid-cols-3 gap-4">
        {plans.map((p, idx) => (
          <Reveal key={p.name} delayMs={60 + idx * 40}>
            <PlanCard plan={p} />
          </Reveal>
        ))}
      </div>

      <div className="mt-10 grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Reveal>
          <div className="lg:col-span-7 rounded-3xl border border-slate-200/70 bg-white/70 backdrop-blur-xl p-6 shadow-sm">
            <p className="pb-display text-lg font-extrabold tracking-tight text-slate-950">Comment on facture</p>
            <p className="mt-2 text-sm text-slate-700 leading-relaxed">
              La plupart des équipes choisissent un modèle simple: <span className="font-semibold">utilisateurs</span>{" "}
              + <span className="font-semibold">modules</span> activés. Le but est d&apos;aligner le coût sur la valeur
              créée: moins de ressaisie, moins de retards, marge mieux protégée.
            </p>
            <div className="mt-5 grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                { icon: Users2, t: "Utilisateurs", d: "Rôles, droits, équipes" },
                { icon: Layers3, t: "Modules", d: "CRM, ERP, chantier, portails…" },
                { icon: Clock, t: "Volume", d: "Chantiers, lots, documents" },
              ].map((x) => (
                <div key={x.t} className="rounded-3xl border border-slate-200/70 bg-white/70 p-4">
                  <div className="w-10 h-10 rounded-2xl bg-slate-950 text-white flex items-center justify-center">
                    <x.icon className="w-5 h-5" />
                  </div>
                  <p className="mt-3 text-sm font-semibold text-slate-950">{x.t}</p>
                  <p className="mt-1 text-[11px] text-slate-600">{x.d}</p>
                </div>
              ))}
            </div>
          </div>
        </Reveal>

        <Reveal delayMs={80}>
          <div className="lg:col-span-5 rounded-3xl border border-slate-200/70 bg-white/70 backdrop-blur-xl p-6 shadow-sm">
            <p className="pb-display text-lg font-extrabold tracking-tight text-slate-950">Ce que vous obtenez</p>
            <ul className="mt-4 space-y-3 text-sm text-slate-700">
              {[
                "Une architecture connectée: chaque module lit/écrit sans double saisie.",
                "Des indicateurs qui se recalculent au fil des offres, factures, dépenses et avancement.",
                "Des livrables structurés (PDF, DIU) et un flux Peppol via UBL (mock).",
                "Un planning qui peut rester manuel ou devenir chaîné (dépendances lots).",
              ].map((x) => (
                <li key={x} className="flex gap-2">
                  <ShieldCheck className="w-4 h-4 text-orange-700 mt-0.5 flex-shrink-0" />
                  <span>{x}</span>
                </li>
              ))}
            </ul>
            <div className="mt-6 rounded-3xl border border-slate-200/70 bg-gradient-to-r from-blue-600 to-orange-500 p-[1px]">
              <div className="rounded-3xl bg-white/90 p-5">
                <p className="text-xs font-semibold text-slate-900">Vous voulez un chiffrage exact ?</p>
                <p className="mt-1 text-[11px] text-slate-600 leading-relaxed">
                  Envoyez 2 infos: nombre d&apos;utilisateurs, nombre de chantiers actifs, modules prioritaires. On vous
                  propose une configuration et un plan de déploiement.
                </p>
                <Link
                  href="/buildflow#contact"
                  className="mt-4 inline-flex items-center justify-center gap-2 rounded-2xl px-5 py-3 text-sm font-semibold text-white shadow-sm"
                  style={{
                    background: "linear-gradient(90deg, rgba(37,99,235,1) 0%, rgba(249,115,22,1) 100%)",
                  }}
                >
                  Demander une démo <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          </div>
        </Reveal>
      </div>
    </div>
  );
}

