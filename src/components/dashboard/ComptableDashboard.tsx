"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Euro,
  FileText,
  TrendingUp,
  Clock,
  AlertTriangle,
  Download,
  Receipt,
  CreditCard,
  Calendar,
} from "lucide-react";
import { useAuth } from "@/lib/hooks/useAuth";
import { createClient } from "@/lib/supabase/client";

interface FinancialData {
  totalFacture: number;
  totalPaye: number;
  totalEnAttente: number;
  totalEnRetard: number;
  tvaCollectee: number;
  facturesCount: number;
  facturesEnRetard: number;
  facturesRecentes: Array<{
    id: string;
    reference: string;
    subject: string;
    total_ttc: number;
    status: string;
    due_date: string;
    client_name: string;
  }>;
}

export default function ComptableDashboard() {
  const { fullName, profile } = useAuth();
  const [data, setData] = useState<FinancialData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [periode, setPeriode] = useState<"mois" | "trimestre" | "annee">("mois");

  useEffect(() => {
    async function fetchData() {
      const supabase = createClient();
      const companyId = profile?.company_id;
      if (!companyId) return;

      const now = new Date();
      let startDate: Date;
      if (periode === "mois") {
        startDate = new Date(now.getFullYear(), now.getMonth(), 1);
      } else if (periode === "trimestre") {
        const q = Math.floor(now.getMonth() / 3) * 3;
        startDate = new Date(now.getFullYear(), q, 1);
      } else {
        startDate = new Date(now.getFullYear(), 0, 1);
      }

      const { data: factures } = await supabase
        .from("factures")
        .select("id, reference, subject, total_ttc, tva_amount, status, due_date, amount_paid, amount_remaining, client_id, issue_date")
        .eq("company_id", companyId)
        .gte("issue_date", startDate.toISOString().split("T")[0])
        .order("issue_date", { ascending: false });

      const { data: clients } = await supabase
        .from("clients")
        .select("id, first_name, last_name")
        .eq("company_id", companyId);

      const clientMap = new Map(
        (clients || []).map((c) => [c.id, `${c.first_name} ${c.last_name}`])
      );

      const allFactures = factures || [];
      const totalFacture = allFactures.reduce((sum, f) => sum + (parseFloat(String(f.total_ttc)) || 0), 0);
      const totalPaye = allFactures.reduce((sum, f) => sum + (parseFloat(String(f.amount_paid)) || 0), 0);
      const totalEnAttente = allFactures.filter((f) => f.status === "envoyee").reduce((sum, f) => sum + (parseFloat(String(f.amount_remaining)) || 0), 0);
      const enRetard = allFactures.filter((f) => f.status === "envoyee" && f.due_date && new Date(f.due_date) < now);
      const totalEnRetard = enRetard.reduce((sum, f) => sum + (parseFloat(String(f.amount_remaining)) || 0), 0);
      const tvaCollectee = allFactures.filter((f) => ["payee", "envoyee"].includes(f.status)).reduce((sum, f) => sum + (parseFloat(String(f.tva_amount)) || 0), 0);

      setData({
        totalFacture,
        totalPaye,
        totalEnAttente,
        totalEnRetard,
        tvaCollectee,
        facturesCount: allFactures.length,
        facturesEnRetard: enRetard.length,
        facturesRecentes: allFactures.slice(0, 10).map((f) => ({
          id: f.id,
          reference: f.reference || "—",
          subject: f.subject || "—",
          total_ttc: parseFloat(String(f.total_ttc)) || 0,
          status: f.status,
          due_date: f.due_date,
          client_name: clientMap.get(f.client_id) || "—",
        })),
      });
      setIsLoading(false);
    }
    fetchData();
  }, [profile?.company_id, periode]);

  const formatMoney = (amount: number) =>
    new Intl.NumberFormat("fr-BE", { style: "currency", currency: "EUR" }).format(amount);

  const statusLabel: Record<string, { label: string; color: string }> = {
    brouillon: { label: "Brouillon", color: "bg-slate-500/10 text-slate-400" },
    envoyee: { label: "Envoyée", color: "bg-blue-500/10 text-blue-400" },
    payee: { label: "Payée", color: "bg-green-500/10 text-green-400" },
    en_retard: { label: "En retard", color: "bg-red-500/10 text-red-400" },
    annulee: { label: "Annulée", color: "bg-slate-500/10 text-slate-500" },
  };

  const isOverdue = (f: { status: string; due_date: string }) =>
    f.status === "envoyee" && f.due_date && new Date(f.due_date) < new Date();

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Header */}
      <div className="glass-card p-6 bg-gradient-to-r from-green-500/5 via-blue-500/5 to-transparent">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold text-white">
              Bonjour, {fullName || "Comptable"}
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              Tableau de bord financier
              {data && data.facturesEnRetard > 0 && (
                <span className="text-red-400 font-semibold ml-2">
                  — {data.facturesEnRetard} facture{data.facturesEnRetard > 1 ? "s" : ""} en retard
                </span>
              )}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {(["mois", "trimestre", "annee"] as const).map((p) => (
              <button
                key={p}
                onClick={() => setPeriode(p)}
                className={`text-xs px-3 py-1.5 rounded-lg font-medium transition-colors ${
                  periode === p
                    ? "bg-accent-blue text-white"
                    : "bg-dashboard-card text-slate-400 hover:text-white"
                }`}
              >
                {p === "mois" ? "Ce mois" : p === "trimestre" ? "Ce trimestre" : "Cette année"}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* KPIs */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="glass-card p-5 animate-pulse">
              <div className="h-10 w-10 bg-slate-700/50 rounded-xl mb-3" />
              <div className="h-7 w-24 bg-slate-700/50 rounded mb-2" />
              <div className="h-4 w-16 bg-slate-700/30 rounded" />
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="glass-card p-5">
            <div className="w-10 h-10 rounded-xl bg-blue-500/10 flex items-center justify-center mb-3">
              <Euro className="w-5 h-5 text-blue-400" />
            </div>
            <p className="text-xl font-bold text-white">{formatMoney(data?.totalFacture || 0)}</p>
            <p className="text-xs text-slate-500 mt-1">Total facturé</p>
          </div>
          <div className="glass-card p-5">
            <div className="w-10 h-10 rounded-xl bg-green-500/10 flex items-center justify-center mb-3">
              <CreditCard className="w-5 h-5 text-green-400" />
            </div>
            <p className="text-xl font-bold text-green-400">{formatMoney(data?.totalPaye || 0)}</p>
            <p className="text-xs text-slate-500 mt-1">Encaissé</p>
          </div>
          <div className="glass-card p-5">
            <div className="w-10 h-10 rounded-xl bg-orange-500/10 flex items-center justify-center mb-3">
              <Clock className="w-5 h-5 text-orange-400" />
            </div>
            <p className="text-xl font-bold text-orange-400">{formatMoney(data?.totalEnAttente || 0)}</p>
            <p className="text-xs text-slate-500 mt-1">En attente</p>
          </div>
          <div className="glass-card p-5">
            <div className="w-10 h-10 rounded-xl bg-red-500/10 flex items-center justify-center mb-3">
              <AlertTriangle className="w-5 h-5 text-red-400" />
            </div>
            <p className="text-xl font-bold text-red-400">{formatMoney(data?.totalEnRetard || 0)}</p>
            <p className="text-xs text-slate-500 mt-1">{data?.facturesEnRetard || 0} en retard</p>
          </div>
          <div className="glass-card p-5">
            <div className="w-10 h-10 rounded-xl bg-purple-500/10 flex items-center justify-center mb-3">
              <Receipt className="w-5 h-5 text-purple-400" />
            </div>
            <p className="text-xl font-bold text-purple-400">{formatMoney(data?.tvaCollectee || 0)}</p>
            <p className="text-xs text-slate-500 mt-1">TVA collectée</p>
          </div>
        </div>
      )}

      {/* Actions rapides */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Link href="/devis?tab=factures&status=brouillon" className="glass-card p-5 hover:border-accent-blue/30 transition-colors group">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-500/10 flex items-center justify-center group-hover:bg-blue-500/20 transition-colors">
              <FileText className="w-5 h-5 text-blue-400" />
            </div>
            <div>
              <p className="text-sm font-semibold text-white">Nouvelle facture</p>
              <p className="text-xs text-slate-500">Créer et envoyer</p>
            </div>
          </div>
        </Link>
        <Link href="/devis?tab=factures&status=en_retard" className="glass-card p-5 hover:border-red-500/30 transition-colors group">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-red-500/10 flex items-center justify-center group-hover:bg-red-500/20 transition-colors">
              <AlertTriangle className="w-5 h-5 text-red-400" />
            </div>
            <div>
              <p className="text-sm font-semibold text-white">Relances</p>
              <p className="text-xs text-slate-500">Factures en retard</p>
            </div>
          </div>
        </Link>
        <Link href="/rapports" className="glass-card p-5 hover:border-green-500/30 transition-colors group">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-green-500/10 flex items-center justify-center group-hover:bg-green-500/20 transition-colors">
              <Download className="w-5 h-5 text-green-400" />
            </div>
            <div>
              <p className="text-sm font-semibold text-white">Export TVA</p>
              <p className="text-xs text-slate-500">Listing par période</p>
            </div>
          </div>
        </Link>
      </div>

      {/* Dernières factures */}
      <div className="glass-card p-6">
        <div className="flex items-center justify-between mb-5">
          <div>
            <h3 className="text-sm font-semibold text-white">Dernières factures</h3>
            <p className="text-xs text-slate-500 mt-0.5">{data?.facturesCount || 0} factures sur la période</p>
          </div>
          <Link href="/devis?tab=factures" className="text-xs text-accent-blue hover:text-blue-400 font-medium transition-colors">
            Voir toutes
          </Link>
        </div>

        {!data || data.facturesRecentes.length === 0 ? (
          <div className="text-center py-8 text-slate-500">
            <Receipt className="w-10 h-10 mx-auto mb-2 opacity-30" />
            <p className="text-sm">Aucune facture sur cette période</p>
          </div>
        ) : (
          <div className="space-y-2">
            {data.facturesRecentes.map((f) => {
              const overdue = isOverdue(f);
              const st = overdue ? statusLabel.en_retard : (statusLabel[f.status] || statusLabel.brouillon);
              return (
                <Link
                  key={f.id}
                  href={`/devis?tab=factures`}
                  className="flex items-center gap-4 p-3 rounded-xl bg-dashboard-card border border-dashboard-border hover:bg-dashboard-cardHover transition-colors"
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono text-slate-500">{f.reference}</span>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${st.color}`}>
                        {st.label}
                      </span>
                    </div>
                    <p className="text-sm text-white truncate mt-0.5">{f.subject}</p>
                    <p className="text-xs text-slate-500">{f.client_name}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-semibold text-white">{formatMoney(f.total_ttc)}</p>
                    {f.due_date && (
                      <p className={`text-[10px] ${overdue ? "text-red-400" : "text-slate-500"}`}>
                        <Calendar className="w-3 h-3 inline mr-1" />
                        {new Date(f.due_date).toLocaleDateString("fr-BE")}
                      </p>
                    )}
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
