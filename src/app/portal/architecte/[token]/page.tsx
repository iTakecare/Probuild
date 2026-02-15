"use client";

import React from "react";
import { useParams } from "next/navigation";
import { ShieldCheck, Info } from "lucide-react";

export default function ArchitectPortalTokenPage() {
  const params = useParams();
  const token = params.token as string;

  return (
    <div className="min-h-screen bg-dashboard-bg text-slate-200">
      <div className="max-w-3xl mx-auto px-4 py-10 space-y-6">
        <div className="glass-card p-6">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-accent-blue to-accent-purple flex items-center justify-center">
              <ShieldCheck className="w-5 h-5 text-white" />
            </div>
            <div className="flex-1">
              <h1 className="text-lg font-bold text-white">Portail Architecte</h1>
              <p className="text-xs text-slate-500 mt-1">
                Validation independante (factures / etats / avenants).
              </p>
            </div>
            <div className="text-right text-[10px] text-slate-600 font-mono">
              {token?.slice(0, 8)}...
            </div>
          </div>
        </div>

        <div className="glass-card p-8 text-center">
          <Info className="w-10 h-10 mx-auto mb-3 text-slate-600" />
          <p className="text-sm text-slate-300 font-semibold">Module en cours d&apos;integration</p>
          <p className="text-xs text-slate-500 mt-2">
            Ce portail permettra: valider l&apos;etat d&apos;avancement, approuver des factures, et tracer les validations qui
            debloquent la facturation.
          </p>
        </div>
      </div>
    </div>
  );
}
