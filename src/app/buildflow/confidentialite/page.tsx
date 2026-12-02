import type { Metadata } from "next";
import Link from "next/link";
import Reveal from "@/components/marketing/Reveal";

export const metadata: Metadata = {
  title: "Confidentialité | BuildFlow",
  description:
    "Politique de confidentialité BuildFlow: données collectées via le formulaire de démo, finalités, conservation, droits et contact.",
};

function H2({ children }: { children: React.ReactNode }) {
  return <h2 className="pb-display mt-8 text-xl md:text-2xl font-extrabold tracking-tight text-slate-950">{children}</h2>;
}

function P({ children }: { children: React.ReactNode }) {
  return <p className="mt-3 text-sm text-slate-700 leading-relaxed">{children}</p>;
}

function Li({ children }: { children: React.ReactNode }) {
  return (
    <li className="flex gap-2 text-sm text-slate-700">
      <span className="text-slate-400">•</span>
      <span>{children}</span>
    </li>
  );
}

export default function ConfidentialitePage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12 md:py-16">
      <Reveal>
        <div className="max-w-2xl">
          <p className="text-[11px] font-bold tracking-wider uppercase text-slate-600">Données personnelles</p>
          <h1 className="pb-display mt-2 text-3xl md:text-5xl font-extrabold tracking-tight text-slate-950">
            Politique de confidentialité
          </h1>
          <p className="mt-4 text-sm text-slate-700 leading-relaxed">
            Cette page décrit comment BuildFlow traite vos données lorsque vous demandez une démo ou utilisez les portails
            publics. Elle peut être adaptée selon votre société et vos obligations.
          </p>
        </div>
      </Reveal>

      <div className="mt-8 rounded-3xl border border-slate-200/70 bg-white/70 backdrop-blur-xl p-6 shadow-sm">
        <H2>Responsable du traitement</H2>
        <P>
          <span className="font-semibold">(À compléter)</span> Nom / raison sociale, adresse et email de contact.
        </P>

        <H2>Données collectées</H2>
        <P>
          Lorsque vous remplissez le formulaire « Demander une démo », nous pouvons collecter:
        </P>
        <ul className="mt-3 space-y-1">
          <Li>Nom, entreprise (optionnel), email, téléphone (optionnel)</Li>
          <Li>Message libre (optionnel)</Li>
          <Li>Page source (URL/fragment) associée à la demande</Li>
          <Li>Données techniques (logs) nécessaires à la sécurité et au fonctionnement</Li>
        </ul>

        <H2>Finalités</H2>
        <ul className="mt-3 space-y-1">
          <Li>Répondre à votre demande de démo, vous recontacter et qualifier le besoin</Li>
          <Li>Améliorer le produit et la documentation (sur la base de retours agrégés)</Li>
          <Li>Sécuriser le service (prévention abus, diagnostic)</Li>
        </ul>

        <H2>Base légale</H2>
        <ul className="mt-3 space-y-1">
          <Li>Votre consentement (demande explicite via formulaire)</Li>
          <Li>Notre intérêt légitime (sécurité, prévention de fraude, amélioration)</Li>
        </ul>

        <H2>Durée de conservation</H2>
        <P>
          <span className="font-semibold">(À compléter)</span> Exemple: conservation des demandes pendant{" "}
          <span className="font-semibold">24 mois</span> maximum, ou suppression plus tôt sur demande.
        </P>

        <H2>Destinataires</H2>
        <P>
          Les données peuvent être accessibles aux membres autorisés de l&apos;équipe et à nos sous-traitants techniques
          (hébergement, base de données, emailing, etc.) strictement pour opérer le service.
        </P>

        <H2>Sécurité</H2>
        <P>
          Nous mettons en place des mesures techniques et organisationnelles raisonnables (contrôle d&apos;accès, clés
          d&apos;API, journalisation, chiffrement en transit) pour protéger les données.
        </P>

        <H2>Vos droits</H2>
        <P>Selon la réglementation applicable, vous pouvez demander:</P>
        <ul className="mt-3 space-y-1">
          <Li>Accès, rectification, suppression</Li>
          <Li>Opposition ou limitation du traitement</Li>
          <Li>Retrait du consentement (si applicable)</Li>
        </ul>
        <P>
          Pour exercer vos droits: <span className="font-semibold">(À compléter)</span> email de contact (ex:
          privacy@votre-domaine.be).
        </P>

        <H2>Cookies</H2>
        <P>
          Le site marketing peut fonctionner sans cookies non essentiels. L&apos;application (authentification) utilise
          des cookies nécessaires au maintien de session et à la sécurité.
        </P>

        <H2>Modifications</H2>
        <P>Nous pouvons mettre à jour cette politique. La date de mise à jour peut être ajoutée ici.</P>
      </div>

      <div className="mt-8 flex items-center justify-between gap-3 flex-wrap">
        <Link className="text-sm text-slate-700 hover:text-slate-950 underline underline-offset-2" href="/buildflow">
          Retour au site
        </Link>
        <Link
          href="/buildflow#contact"
          className="inline-flex items-center justify-center gap-2 rounded-2xl px-5 py-3 text-sm font-semibold text-white shadow-sm"
          style={{
            background: "linear-gradient(90deg, rgba(37,99,235,1) 0%, rgba(249,115,22,1) 100%)",
          }}
        >
          Demander une démo
        </Link>
      </div>
    </div>
  );
}

