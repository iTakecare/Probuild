import Link from "next/link";
import { ArrowRight, Blocks, Link2, Target } from "lucide-react";
import Reveal from "@/components/marketing/Reveal";

type ModuleSpec = {
  id: string;
  title: string;
  role: string;
  usage: string[];
  connections: string[];
  does: string[];
};

const specs: ModuleSpec[] = [
  {
    id: "01",
    title: "Dashboard Global",
    role: "Centre de pilotage stratégique.",
    usage: ["Voir les KPI", "Voir les retards", "Voir la marge globale", "Accéder rapidement aux projets"],
    connections: [
      "Lit les données financières (ERP / marge)",
      "Lit le planning",
      "Lit les validations architecte",
      "Lit les alertes et réponses sous-traitants",
    ],
    does: ["Recalcule la marge globale en temps réel", "Affiche les projets à risque", "Centralise les actions urgentes"],
  },
  {
    id: "02",
    title: "Gestion des Chantiers",
    role: "Créer et structurer un projet.",
    usage: ["Créer un chantier", "Modifier budget", "Assigner intervenants", "Clôturer"],
    connections: [
      "Déclenche la structure des lots",
      "Initialise le module Métré IA",
      "Active le module Planning",
      "Prépare les sous-traitants (consultations)",
    ],
    does: ["Génère une architecture complète", "Crée une base financière initiale", "Active les modules liés"],
  },
  {
    id: "03",
    title: "Métré IA (assisté)",
    role: "Analyser les plans et calculer les quantités.",
    usage: ["Importer un plan", "Valider l'échelle", "Générer surfaces/volumes", "Exporter les quantités"],
    connections: [
      "Alimente les lots automatiquement",
      "Alimente le module Sous-traitant",
      "Pré-remplit les estimations financières",
    ],
    does: ["Calcule m², m³, ml", "Arrondit au supérieur", "Détecte incohérences (assisté)"],
  },
  {
    id: "04",
    title: "Structure des Lots",
    role: "Organiser les corps de métier.",
    usage: ["Ajouter un lot", "Modifier un lot", "Ajouter tâches", "Structurer le budget"],
    connections: ["Relié au Métré IA", "Relié au Planning", "Relié aux Sous-traitants", "Relié au module Marge"],
    does: ["Structure la maison par corps de métier", "Permet consultation ciblée", "Sert de base budgétaire"],
  },
  {
    id: "05",
    title: "Consultation Sous-traitants",
    role: "Envoyer les dossiers aux entreprises.",
    usage: ["Sélectionner un lot", "Ajouter documents", "Envoyer lien sécurisé", "Tracer les réponses"],
    connections: ["Lit les plans", "Lit fiches techniques", "Lit cahier des charges", "Envoie vers portail sous-traitant"],
    does: ["Génère un dossier complet", "Crée un lien sécurisé", "Centralise offres et échanges"],
  },
  {
    id: "06",
    title: "Analyse Automatique des Devis",
    role: "Comparer intelligemment les offres.",
    usage: ["Importer PDF", "Comparatif automatique", "Sélectionner un gagnant"],
    connections: ["Met à jour la marge", "Met à jour le budget chantier", "Active planning lot"],
    does: ["Classe automatiquement", "Calcule l'impact financier", "Prépare questions/risques (IA assistée)"],
  },
  {
    id: "07",
    title: "Simulation Marge & Rentabilité",
    role: "Piloter la rentabilité.",
    usage: ["Modifier % marge", "Simuler scénarios", "Voir marge brute globale"],
    connections: ["Relié aux devis", "Relié au budget client", "Relié aux avenants"],
    does: ["Calcule marge par lot", "Calcule marge globale", "Simule impact avenant"],
  },
  {
    id: "08",
    title: "Planning Chantier",
    role: "Organiser le temps.",
    usage: ["Voir Gantt", "Modifier dates", "Voir dépendances (option)"],
    connections: ["Relié aux lots", "Relié aux sous-traitants", "Relié aux retards dashboard"],
    does: ["Ajuste planning (manuel ou chaîné)", "Déclenche alertes retard"],
  },
  {
    id: "09",
    title: "Portail Sous-traitant",
    role: "Interface externe limitée.",
    usage: ["Voir son lot", "Upload documents", "Mettre à jour avancement"],
    connections: ["Met à jour planning", "Met à jour finances", "Met à jour état d'avancement"],
    does: ["Sécurise l'accès", "Trace interventions", "Centralise pièces et offres"],
  },
  {
    id: "10",
    title: "Portail Architecte",
    role: "Validation indépendante.",
    usage: ["Valider état", "Voir avenants", "Approuver factures"],
    connections: ["Débloque facturation", "Met à jour budget client"],
    does: ["Sécurise paiement", "Trace validations"],
  },
  {
    id: "11",
    title: "Portail Client",
    role: "Transparence totale.",
    usage: ["Voir budget", "Voir avenants", "Voir décompte", "Poser questions"],
    connections: ["Relié finances", "Relié planning", "Relié avenants"],
    does: ["Affiche solde restant", "Affiche échéances", "Centralise échanges"],
  },
  {
    id: "12",
    title: "Réception",
    role: "Clôturer proprement.",
    usage: ["Générer PV", "Ajouter réserves", "Signature in-app"],
    connections: ["Met à jour statut chantier", "Prépare DIU"],
    does: ["Formalise réserves", "Produit un PDF", "Prépare le dossier final"],
  },
  {
    id: "13",
    title: "DIU Automatique",
    role: "Compilation finale.",
    usage: ["Générer dossier complet", "Exporter PDF"],
    connections: ["Récupère plans", "Récupère fiches techniques", "Récupère attestations"],
    does: ["Regroupe et structure les documents", "Aide à produire un livrable final propre"],
  },
  {
    id: "14",
    title: "Facturation & Peppol",
    role: "Conformité légale (Belgique).",
    usage: ["Générer facture", "Générer UBL", "Envoyer (mock)"],
    connections: ["Relié validation architecte", "Relié budget client", "Relié marge"],
    does: ["Automatise la facturation", "Garantit une sortie UBL", "Trace le workflow"],
  },
];

function Chip({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center rounded-full border border-slate-200/70 bg-white/70 px-3 py-1 text-[11px] font-semibold text-slate-700">
      {children}
    </span>
  );
}

export default function BuildflowModulesPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-12 md:py-16">
      <Reveal>
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div className="max-w-2xl">
            <div className="flex items-center gap-2">
              <Chip>
                <Blocks className="w-3.5 h-3.5 mr-2 text-blue-700" />
                Modules BuildFlow
              </Chip>
              <Chip>
                <Link2 className="w-3.5 h-3.5 mr-2 text-orange-700" />
                Connexions natives
              </Chip>
            </div>
            <h1 className="pb-display mt-5 text-3xl md:text-5xl font-extrabold tracking-tight text-slate-950">
              14 modules qui s&apos;enchaînent, sans ressaisie.
            </h1>
            <p className="mt-4 text-base text-slate-700 leading-relaxed">
              BuildFlow fonctionne comme un écosystème connecté: les données circulent, les indicateurs se mettent à jour,
              et chaque étape prépare la suivante.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/buildflow#contact"
              className="inline-flex items-center justify-center gap-2 rounded-2xl px-5 py-3 text-sm font-semibold text-white shadow-sm"
              style={{
                background: "linear-gradient(90deg, rgba(37,99,235,1) 0%, rgba(249,115,22,1) 100%)",
              }}
            >
              Demander une démo <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </Reveal>

      <Reveal delayMs={80}>
        <div className="mt-10 rounded-3xl border border-slate-200/70 bg-white/70 backdrop-blur-xl p-6 shadow-sm">
          <p className="text-xs font-semibold text-slate-700 flex items-center gap-2">
            <Target className="w-4 h-4 text-slate-800" />
            Flux logique (résumé)
          </p>
          <p className="mt-2 text-sm text-slate-700 leading-relaxed">
            Dashboard → Chantier → Métré IA → Lots → Sous-traitants → Devis → Marge → Planning → Facturation → Réception
            → DIU.
          </p>
        </div>
      </Reveal>

      <div className="mt-8 grid grid-cols-1 lg:grid-cols-2 gap-4">
        {specs.map((m, idx) => (
          <Reveal key={m.id} delayMs={60 + idx * 20}>
            <article className="rounded-3xl border border-slate-200/70 bg-white/70 backdrop-blur-xl p-6 shadow-sm h-full">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-slate-600">Module {m.id}</p>
                  <h2 className="pb-display mt-1 text-xl font-extrabold tracking-tight text-slate-950 truncate">
                    {m.title}
                  </h2>
                  <p className="mt-2 text-sm text-slate-700">{m.role}</p>
                </div>
                <div className="w-10 h-10 rounded-2xl bg-slate-950 text-white flex items-center justify-center flex-shrink-0">
                  <span className="text-xs font-extrabold">{m.id}</span>
                </div>
              </div>

              <div className="mt-5 grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600">Utilisation</p>
                  <ul className="mt-2 space-y-1 text-sm text-slate-700">
                    {m.usage.map((x) => (
                      <li key={x} className="flex gap-2">
                        <span className="text-slate-400">•</span>
                        <span>{x}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600">Connexions</p>
                  <ul className="mt-2 space-y-1 text-sm text-slate-700">
                    {m.connections.map((x) => (
                      <li key={x} className="flex gap-2">
                        <span className="text-slate-400">•</span>
                        <span>{x}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600">Ce que ça fait</p>
                  <ul className="mt-2 space-y-1 text-sm text-slate-700">
                    {m.does.map((x) => (
                      <li key={x} className="flex gap-2">
                        <span className="text-slate-400">•</span>
                        <span>{x}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </article>
          </Reveal>
        ))}
      </div>
    </div>
  );
}
