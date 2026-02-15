"use client";

import React from "react";
import Link from "next/link";
import { HardHat, Upload, CheckCircle2, Shield } from "lucide-react";

export default function PortailSousTraitantPage() {
  return (
    <div className="space-y-6 animate-fadeIn">
      <div className="glass-card p-6">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-xl bg-accent-blue/10 flex items-center justify-center">
            <HardHat className="w-5 h-5 text-accent-blue" />
          </div>
          <div className="flex-1">
            <h2 className="text-sm font-semibold text-white">Interface externe limitee</h2>
            <p className="text-xs text-slate-400 mt-1 max-w-3xl">
              Objectif: donner a chaque sous-traitant un acces securise a son lot (documents + depot de devis + validation
              de tranche), sans donner acces au reste de l&apos;ERP.
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="glass-card p-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-dashboard-card border border-dashboard-border flex items-center justify-center">
              <Shield className="w-5 h-5 text-slate-300" />
            </div>
            <div>
              <p className="text-sm font-semibold text-white">Securise</p>
              <p className="text-xs text-slate-500 mt-0.5">Lien par token, acces limite au lot</p>
            </div>
          </div>
        </div>
        <div className="glass-card p-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-dashboard-card border border-dashboard-border flex items-center justify-center">
              <Upload className="w-5 h-5 text-slate-300" />
            </div>
            <div>
              <p className="text-sm font-semibold text-white">Depot documents</p>
              <p className="text-xs text-slate-500 mt-0.5">Devis PDF, attestations, photos</p>
            </div>
          </div>
        </div>
        <div className="glass-card p-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-dashboard-card border border-dashboard-border flex items-center justify-center">
              <CheckCircle2 className="w-5 h-5 text-slate-300" />
            </div>
            <div>
              <p className="text-sm font-semibold text-white">Validation tranche</p>
              <p className="text-xs text-slate-500 mt-0.5">Mise a jour avancement / planning</p>
            </div>
          </div>
        </div>
      </div>

      <div className="glass-card p-6">
        <h3 className="text-sm font-semibold text-white">Ou le configurer</h3>
        <p className="text-xs text-slate-500 mt-2">
          Les liens et consultations se gerent depuis le module <span className="text-slate-300 font-medium">Sous-traitants</span>.
          L&apos;analyse et la selection de l&apos;offre gagnante se fait dans <span className="text-slate-300 font-medium">Analyse devis</span>.
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <Link className="btn-primary text-sm" href="/sous-traitants">
            Ouvrir Sous-traitants
          </Link>
          <Link className="btn-secondary text-sm" href="/analyse-devis">
            Ouvrir Analyse devis
          </Link>
        </div>

        <div className="mt-4 text-xs text-slate-600">
          Acces externe (mode public): <span className="font-mono">/portal/st/&lt;token&gt;</span>
        </div>
      </div>
    </div>
  );
}
