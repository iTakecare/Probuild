/**
 * Le destinataire est-il inscrit sur le réseau Peppol ? La base interroge l'annuaire public du réseau
 * (fonction peppol_lookup) : inscrit ou non, et s'il y reçoit la facture électronique (Peppol BIS Billing 3.0).
 * Montré sous l'identifiant Peppol d'une fiche du Carnet et dans la fenêtre « Facture électronique ».
 */
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, RefreshCw } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { run } from "@/lib/db";
import { cn } from "@/lib/utils";
import { t } from "@/i18n";

export interface PeppolCheck {
  status: "registered" | "not_found" | "unknown" | "invalid";
  /** vrai : reçoit la facture ; faux : inscrit sans ce document ; null : liste des documents illisible */
  invoices?: boolean | null;
  smp?: string | null;
  participant: string;
}

/** Identifiant complet, « 0208:0123456749 » : on n'interroge pas le réseau pendant la frappe. */
const COMPLETE = /^\d{4}:[A-Za-z0-9._~-]{4,50}$/;

export function usePeppolCheck(orgId: string | undefined, participant: string) {
  const id = participant.trim().toLowerCase();
  // La valeur ne part qu'une fois la frappe posée.
  const [settled, setSettled] = useState(id);
  useEffect(() => {
    const h = setTimeout(() => setSettled(id), 600);
    return () => clearTimeout(h);
  }, [id]);
  const qc = useQueryClient();
  const key = ["peppol_lookup", orgId, settled];
  const enabled = !!orgId && COMPLETE.test(settled);
  const query = useQuery({
    queryKey: key,
    enabled,
    staleTime: 10 * 60_000,
    retry: false,
    queryFn: () => run<PeppolCheck>(supabase.rpc("peppol_lookup", { p_org: orgId, p_participant: settled })),
  });
  const [rechecking, setRechecking] = useState(false);
  const recheck = async () => {
    if (!enabled || rechecking) return;
    setRechecking(true);
    try {
      qc.setQueryData(key, await run<PeppolCheck>(supabase.rpc("peppol_lookup", { p_org: orgId, p_participant: settled, p_refresh: true })));
    } catch {
      // Le résultat précédent reste affiché.
    } finally {
      setRechecking(false);
    }
  };
  return { enabled, pending: enabled && (id !== settled || query.isLoading), busy: rechecking, failed: query.isError, data: query.data, recheck };
}

export function PeppolStatus({ orgId, participant, className }: { orgId: string | undefined; participant: string; className?: string }) {
  const { enabled, pending, busy, failed, data, recheck } = usePeppolCheck(orgId, participant);
  if (!enabled && !pending) return null;
  if (pending) return <p className={cn("text-xs text-faint", className)}>{t("finances.peppol.check.checking")}</p>;
  if (data?.status === "invalid") return null;

  const status = failed || !data ? "unknown" : data.status;
  const good = status === "registered" && data?.invoices !== false;
  const text =
    status === "registered"
      ? data?.invoices === true
        ? t("finances.peppol.check.ok")
        : data?.invoices === false
          ? t("finances.peppol.check.noInvoice")
          : t("finances.peppol.check.listUnknown")
      : status === "not_found"
        ? t("finances.peppol.check.notFound", { id: participant.trim() })
        : t("finances.peppol.check.unknown");
  return (
    <p className={cn("flex items-start gap-1.5 text-xs", good ? "text-ok" : status === "unknown" ? "text-muted" : "text-warn", className)}>
      {good ? <CheckCircle2 className="mt-px h-3.5 w-3.5 shrink-0" /> : <AlertTriangle className="mt-px h-3.5 w-3.5 shrink-0" />}
      <span>
        {text}
        {data?.smp && status === "registered" ? ` ${t("finances.peppol.check.via", { smp: data.smp })}` : ""}{" "}
        {!(status === "registered" && data?.invoices === true) && (
          <button type="button" className="inline-flex items-center gap-1 underline underline-offset-2 hover:no-underline disabled:opacity-60" disabled={busy} onClick={recheck}>
            <RefreshCw className={cn("h-3 w-3", busy && "animate-spin")} /> {t("finances.peppol.check.recheck")}
          </button>
        )}
      </span>
    </p>
  );
}
