"use client";

import React from "react";
import {
  FileText,
  Users,
  Building2,
  Camera,
  CheckCircle2,
  AlertTriangle,
  Clock,
  CreditCard,
  Loader2,
  Bell,
} from "lucide-react";
import { clsx } from "clsx";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/lib/hooks/useAuth";
import { createClient } from "@/lib/supabase/client";
import { formatDistanceToNow } from "date-fns";
import { fr } from "date-fns/locale";

interface Activity {
  id: string;
  type: "devis" | "client" | "chantier" | "facture" | "tache" | "notification";
  title: string;
  description: string;
  time: string;
  status: "success" | "warning" | "info";
}

const iconMap = {
  devis: FileText,
  client: Users,
  chantier: Building2,
  facture: CreditCard,
  tache: CheckCircle2,
  notification: Bell,
};

const statusColors = {
  success: "bg-green-500/10 text-green-400 border-green-500/20",
  warning: "bg-orange-500/10 text-orange-400 border-orange-500/20",
  info: "bg-blue-500/10 text-blue-400 border-blue-500/20",
};

function formatRelativeTime(dateStr: string): string {
  try {
    return formatDistanceToNow(new Date(dateStr), { addSuffix: true, locale: fr });
  } catch {
    return dateStr;
  }
}

export default function RecentActivity() {
  const { companyId } = useAuth();

  const { data: activities, isLoading } = useQuery({
    queryKey: ["dashboard", "recent-activity", companyId],
    queryFn: async () => {
      const supabase = createClient();

      // Requêtes parallèles pour combiner les activités récentes
      const [devisRes, facturesRes, interactionsRes, notifRes] = await Promise.all([
        supabase
          .from("devis")
          .select("id, reference, subject, status, total_ttc, created_at, client:clients(first_name, last_name)")
          .eq("company_id", companyId!)
          .order("created_at", { ascending: false })
          .limit(3),
        supabase
          .from("factures")
          .select("id, reference, subject, status, total_ttc, created_at, client:clients(first_name, last_name)")
          .eq("company_id", companyId!)
          .order("created_at", { ascending: false })
          .limit(3),
        supabase
          .from("client_interactions")
          .select("id, type, subject, description, date, client:clients(first_name, last_name)")
          .eq("company_id", companyId!)
          .order("date", { ascending: false })
          .limit(3),
        supabase
          .from("notifications")
          .select("id, type, title, message, created_at")
          .eq("company_id", companyId!)
          .eq("is_read", false)
          .order("created_at", { ascending: false })
          .limit(3),
      ]);

      const result: Activity[] = [];

      // Devis
      (devisRes.data || []).forEach((d: any) => {
        const clientName = d.client ? `${d.client.first_name} ${d.client.last_name}` : "";
        const statusMap: Record<string, string> = {
          accepte: "Devis accepté",
          envoye: "Devis envoyé",
          brouillon: "Nouveau devis",
          refuse: "Devis refusé",
        };
        result.push({
          id: `devis-${d.id}`,
          type: "devis",
          title: statusMap[d.status] || `Devis ${d.reference}`,
          description: `${d.subject}${clientName ? ` — ${clientName}` : ""}`,
          time: d.created_at,
          status: d.status === "accepte" ? "success" : d.status === "refuse" ? "warning" : "info",
        });
      });

      // Factures
      (facturesRes.data || []).forEach((f: any) => {
        const clientName = f.client ? `${f.client.first_name} ${f.client.last_name}` : "";
        const amount = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", minimumFractionDigits: 0 }).format(f.total_ttc || 0);
        result.push({
          id: `facture-${f.id}`,
          type: "facture",
          title: f.status === "payee" ? `Facture payée ${f.reference}` : `Facture ${f.reference}`,
          description: `${amount}${clientName ? ` — ${clientName}` : ""}`,
          time: f.created_at,
          status: f.status === "payee" ? "success" : f.status === "en_retard" ? "warning" : "info",
        });
      });

      // Interactions
      (interactionsRes.data || []).forEach((i: any) => {
        const clientName = i.client ? `${i.client.first_name} ${i.client.last_name}` : "";
        result.push({
          id: `interaction-${i.id}`,
          type: "client",
          title: i.subject,
          description: clientName || i.description || "",
          time: i.date,
          status: "info",
        });
      });

      // Notifications non lues
      (notifRes.data || []).forEach((n: any) => {
        result.push({
          id: `notif-${n.id}`,
          type: "notification",
          title: n.title,
          description: n.message || "",
          time: n.created_at,
          status: n.type?.includes("paid") || n.type?.includes("accepted") ? "success"
            : n.type?.includes("overdue") || n.type?.includes("deadline") ? "warning"
            : "info",
        });
      });

      // Trier par date desc et limiter à 8
      result.sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime());
      return result.slice(0, 8);
    },
    enabled: !!companyId,
  });

  return (
    <div className="glass-card p-6">
      <div className="flex items-center justify-between mb-5">
        <div>
          <h3 className="text-sm font-semibold text-white">Activité récente</h3>
          <p className="text-xs text-slate-500 mt-0.5">Dernières actions</p>
        </div>
      </div>

      <div className="space-y-3">
        {isLoading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="w-5 h-5 text-slate-500 animate-spin" />
          </div>
        ) : !activities || activities.length === 0 ? (
          <div className="text-center py-8 text-slate-500">
            <p className="text-sm">Aucune activité récente</p>
            <p className="text-xs mt-1">Vos actions récentes apparaîtront ici</p>
          </div>
        ) : (
          activities.map((activity) => {
            const Icon = iconMap[activity.type] || Bell;
            const statusColor = statusColors[activity.status || "info"];
            return (
              <div
                key={activity.id}
                className="flex items-start gap-3 p-3 rounded-xl hover:bg-dashboard-card/50 transition-colors cursor-pointer group"
              >
                <div
                  className={clsx(
                    "w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0 border",
                    statusColor
                  )}
                >
                  <Icon className="w-4 h-4" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-white group-hover:text-accent-blue transition-colors truncate">
                    {activity.title}
                  </p>
                  <p className="text-xs text-slate-500 truncate">{activity.description}</p>
                </div>
                <div className="flex items-center gap-1 text-[10px] text-slate-600 flex-shrink-0">
                  <Clock className="w-3 h-3" />
                  {formatRelativeTime(activity.time)}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
