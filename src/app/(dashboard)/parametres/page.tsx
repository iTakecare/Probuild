"use client";

import Header from "@/components/layout/Header";
import { Settings, Building2, Users, Mail, CreditCard, Bell, Palette, Shield } from "lucide-react";
import Link from "next/link";
import { clsx } from "clsx";

const settingsSections = [
  {
    title: "Entreprise",
    description: "Profil, adresse, logo et coordonnées",
    icon: Building2,
    href: "/parametres/entreprise",
    color: "text-blue-400 bg-blue-500/10",
  },
  {
    title: "Utilisateurs",
    description: "Gestion de l'équipe et des rôles",
    icon: Users,
    href: "/parametres/utilisateurs",
    color: "text-green-400 bg-green-500/10",
  },
  {
    title: "Facturation",
    description: "TVA, conditions de paiement, IBAN",
    icon: CreditCard,
    href: "/parametres/entreprise",
    color: "text-purple-400 bg-purple-500/10",
  },
  {
    title: "Notifications",
    description: "Préférences d'alertes et rappels",
    icon: Bell,
    href: "/parametres",
    color: "text-orange-400 bg-orange-500/10",
  },
  {
    title: "Emails",
    description: "Templates et configuration email",
    icon: Mail,
    href: "/parametres",
    color: "text-cyan-400 bg-cyan-500/10",
  },
  {
    title: "Apparence",
    description: "Thème et personnalisation",
    icon: Palette,
    href: "/parametres",
    color: "text-pink-400 bg-pink-500/10",
  },
];

export default function ParametresRoute() {
  return (
    <>
      <Header title="Paramètres" subtitle="Configuration de la plateforme" />
      <div className="p-6 lg:p-8">
        <div className="grid grid-cols-3 gap-4 animate-fadeIn">
          {settingsSections.map((section) => (
            <Link
              key={section.title}
              href={section.href}
              className="glass-card p-6 hover:bg-dashboard-cardHover transition-all group"
            >
              <div className={clsx("w-12 h-12 rounded-xl flex items-center justify-center mb-4", section.color)}>
                <section.icon className="w-6 h-6" />
              </div>
              <h3 className="text-sm font-semibold text-white group-hover:text-accent-blue transition-colors">
                {section.title}
              </h3>
              <p className="text-xs text-slate-500 mt-1">{section.description}</p>
            </Link>
          ))}
        </div>
      </div>
    </>
  );
}
