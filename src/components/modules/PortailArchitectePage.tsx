"use client";

import React from "react";
import Link from "next/link";
import { CheckCircle2, FileText, ShieldCheck, Euro } from "lucide-react";

export default function PortailArchitectePage() {
  return (
    <div className="space-y-6 animate-fadeIn">
      <div className="glass-card p-6">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-xl bg-accent-blue/10 flex items-center justify-center">
            <ShieldCheck className="w-5 h-5 text-accent-blue" />
          </div>
          <div className="flex-1">
            <h2 className="text-sm font-semibold text-white">Validation independante</h2>
            <p className="text-xs text-slate-400 mt-1 max-w-3xl">
              Objectif: permettre a l&apos;architecte de valider l&apos;etat d&apos;avancement, approuver les factures/etats, et tracer
              les validations qui debloquent la facturation.
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="glass-card p-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-dashboard-card border border-dashboard-border flex items-center justify-center">
              <CheckCircle2 className="w-5 h-5 text-slate-300" />
            </div>
            <div>
              <p className="text-sm font-semibold text-white">Approbations</p>
              <p className="text-xs text-slate-500 mt-0.5">Validation etat / tranche</p>
            </div>
          </div>
        </div>
        <div className="glass-card p-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-dashboard-card border border-dashboard-border flex items-center justify-center">
              <Euro className="w-5 h-5 text-slate-300" />
            </div>
            <div>
              <p className="text-sm font-semibold text-white">Deblocage facturation</p>
              <p className="text-xs text-slate-500 mt-0.5">Controle avant emission / paiement</p>
            </div>
          </div>
        </div>
        <div className="glass-card p-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-dashboard-card border border-dashboard-border flex items-center justify-center">
              <FileText className="w-5 h-5 text-slate-300" />
            </div>
            <div>
              <p className="text-sm font-semibold text-white">Traçabilite</p>
              <p className="text-xs text-slate-500 mt-0.5">Historique des validations</p>
            </div>
          </div>
        </div>
      </div>

      <div className="glass-card p-6">
        <h3 className="text-sm font-semibold text-white">Raccordements prevus</h3>
        <p className="text-xs text-slate-500 mt-2">
          Ce portail est connecte aux factures (validation avant envoi/peppol), au budget client et au suivi d&apos;avancement.
          Une fois active, la validation sera visible dans le Dashboard global.
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <Link className="btn-primary text-sm" href="/devis">
            Ouvrir Devis & Factures
          </Link>
          <Link className="btn-secondary text-sm" href="/marge">
            Ouvrir Marge
          </Link>
        </div>

        <div className="mt-4 text-xs text-slate-600">
          Acces externe (mode public): <span className="font-mono">/portal/architecte/&lt;token&gt;</span>
        </div>
      </div>
    </div>
  );
}
