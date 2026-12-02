import type { Metadata } from "next";
import Link from "next/link";
import Reveal from "@/components/marketing/Reveal";

export const metadata: Metadata = {
  title: "Mentions légales | BuildFlow",
  description: "Mentions légales du site BuildFlow (modèle à compléter avec les informations de l'éditeur).",
};

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-slate-200/70 bg-white/70 p-4">
      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600">{label}</p>
      <p className="mt-1 text-sm text-slate-800">{value}</p>
    </div>
  );
}

export default function MentionsLegalesPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12 md:py-16">
      <Reveal>
        <div className="max-w-2xl">
          <p className="text-[11px] font-bold tracking-wider uppercase text-slate-600">Légal</p>
          <h1 className="pb-display mt-2 text-3xl md:text-5xl font-extrabold tracking-tight text-slate-950">
            Mentions légales
          </h1>
          <p className="mt-4 text-sm text-slate-700 leading-relaxed">
            Cette page est un <span className="font-semibold">modèle</span>. Remplacez les champs ci-dessous par vos
            informations (éditeur, BCE/TVA, adresse, hébergeur, contact).
          </p>
        </div>
      </Reveal>

      <div className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-3">
        <Reveal delayMs={60}>
          <Field label="Éditeur" value="(À compléter) Nom / Raison sociale" />
        </Reveal>
        <Reveal delayMs={80}>
          <Field label="Siège social" value="(À compléter) Adresse complète" />
        </Reveal>
        <Reveal delayMs={100}>
          <Field label="BCE / TVA" value="(À compléter) Numéro BCE et/ou TVA (BE…)" />
        </Reveal>
        <Reveal delayMs={120}>
          <Field label="Contact" value="(À compléter) Email + téléphone" />
        </Reveal>
        <Reveal delayMs={140}>
          <Field label="Responsable de publication" value="(À compléter) Nom et fonction" />
        </Reveal>
        <Reveal delayMs={160}>
          <Field label="Hébergeur" value="(À compléter) Nom de l'hébergeur + adresse (ex: Vercel, OVH, …)" />
        </Reveal>
      </div>

      <div className="mt-8 rounded-3xl border border-slate-200/70 bg-white/70 backdrop-blur-xl p-6 shadow-sm">
        <p className="pb-display text-lg font-extrabold tracking-tight text-slate-950">Propriété intellectuelle</p>
        <p className="mt-2 text-sm text-slate-700 leading-relaxed">
          Les contenus (textes, logos, éléments graphiques) sont protégés. Toute reproduction ou utilisation sans
          autorisation est interdite, sauf mention contraire.
        </p>
      </div>

      <div className="mt-4 rounded-3xl border border-slate-200/70 bg-white/70 backdrop-blur-xl p-6 shadow-sm">
        <p className="pb-display text-lg font-extrabold tracking-tight text-slate-950">Données & confidentialité</p>
        <p className="mt-2 text-sm text-slate-700 leading-relaxed">
          Pour les informations sur le traitement des données et les droits (accès, suppression, opposition), consultez
          la page{" "}
          <Link className="underline underline-offset-2 hover:text-slate-950" href="/buildflow/confidentialite">
            Confidentialité
          </Link>
          .
        </p>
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

