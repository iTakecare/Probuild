/** Recherche d'une entreprise par son numéro de TVA (fonction company_lookup de la base : BCE, VIES). */
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { run } from "@/lib/db";
import { companyOf, type CompanyLookup } from "@/lib/companyLookup";
import { belgianEnterpriseNumber, vatIdentifier } from "@/modules/finances/ubl";

/** Numéro complet, préfixe de pays compris (« BE0123456749 »), ou "" tant qu'il ne l'est pas : on n'interroge pas pendant la frappe. */
export function completeVat(vat: string, country: string | null | undefined): string {
  const id = vatIdentifier(vat, country || "BE");
  if (id.startsWith("BE")) {
    const n = belgianEnterpriseNumber(id.slice(2));
    return n ? `BE${n}` : "";
  }
  return /^[A-Z]{2}[0-9A-Z]{7,14}$/.test(id) ? id : "";
}

export function useCompanyLookup(orgId: string | undefined, vat: string, country: string | null | undefined) {
  const id = completeVat(vat, country);
  // La valeur ne part qu'une fois la frappe posée.
  const [settled, setSettled] = useState(id);
  useEffect(() => {
    const h = setTimeout(() => setSettled(id), 500);
    return () => clearTimeout(h);
  }, [id]);
  const enabled = !!orgId && !!settled && settled === id;
  const query = useQuery({
    queryKey: ["company_lookup", orgId, settled],
    enabled,
    staleTime: 30 * 60_000,
    retry: false,
    queryFn: () => run<CompanyLookup>(supabase.rpc("company_lookup", { p_org: orgId, p_vat: settled })),
  });
  const result: CompanyLookup | null = !id ? null : query.isError ? { status: "unknown", vat: id } : (query.data ?? null);
  const company = useMemo(() => companyOf(result), [result]);
  return { complete: !!id, pending: !!id && (id !== settled || query.isLoading), result: id === settled ? result : null, company: id === settled ? company : null };
}
