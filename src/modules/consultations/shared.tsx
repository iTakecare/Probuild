/** Petites aides d'affichage communes aux écrans du module Consultations. */
import { useState, type ReactNode } from "react";
import { NavLink } from "react-router-dom";
import { Check, Copy } from "lucide-react";
import { t } from "@/i18n";
import { cn } from "@/lib/utils";
import type { Tone } from "@/components/ui";
import type { ComplianceState } from "./logic";
import type { InvitationStatus, OfferStatus, PurchaseOrder, TenderStatus } from "./types";

export const TENDER_TONE: Record<TenderStatus, Tone> = { draft: "neutral", sent: "info", closed: "warn", awarded: "ok", cancelled: "bad" };
export const INVITATION_TONE: Record<InvitationStatus, Tone> = { draft: "neutral", invited: "info", viewed: "accent", declined: "bad", submitted: "ok", awarded: "ok", not_retained: "neutral" };
export const OFFER_TONE: Record<OfferStatus, Tone> = { submitted: "ok", late: "warn", change_requested: "info", replaced: "neutral", accepted: "ok", rejected: "neutral" };
export const ORDER_TONE: Record<PurchaseOrder["status"], Tone> = { draft: "neutral", sent: "info", accepted: "ok", cancelled: "bad" };
export const COMPLIANCE_TONE: Record<ComplianceState, Tone> = { ok: "ok", expiring: "warn", expired: "bad", missing: "bad", to_validate: "info", waived: "neutral" };

/** Nombre saisi au clavier : la virgule décimale est acceptée. Vide ou illisible → null. */
export function parseNum(v: string): number | null {
  const s = v.trim().replace(/\s/g, "").replace(",", ".");
  if (!s) return null;
  const x = Number(s);
  return Number.isFinite(x) ? x : null;
}

/** Date et heure ISO → valeur d'un champ datetime-local (heure locale), et retour. */
export function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const p = (x: number) => String(x).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}
export const fromLocalInput = (v: string): string | null => (v ? new Date(v).toISOString() : null);

export function CopyButton({ text, label, className }: { text: string; label?: string; className?: string }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setDone(true);
      window.setTimeout(() => setDone(false), 2000);
    } catch {
      /* presse-papiers refusé par le navigateur : le texte reste sélectionnable à la main */
    }
  };
  return (
    <button type="button" className={cn("btn-outline", className)} onClick={copy}>
      {done ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
      {done ? t("consultations.copied") : (label ?? t("consultations.copy"))}
    </button>
  );
}

/** Sous-navigation en pastilles, sous les onglets de la fiche chantier. */
export function SubNav({ links }: { links: { to: string; label: ReactNode; end?: boolean }[] }) {
  return (
    <nav className="scrollbar-none -mx-1 mb-5 flex gap-2 overflow-x-auto px-1">
      {links.map((l) => (
        <NavLink
          key={l.to}
          to={l.to}
          end={l.end}
          className={({ isActive }) => cn("whitespace-nowrap rounded-full border px-3 py-1.5 text-sm font-medium transition-colors", isActive ? "border-accent bg-accent/10 text-accent" : "border-line text-muted hover:text-fg")}
        >
          {l.label}
        </NavLink>
      ))}
    </nav>
  );
}

/** Case à cocher avec son libellé, cible tactile confortable. */
export function Check2({ checked, onChange, children, disabled }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode; disabled?: boolean }) {
  return (
    <label className={cn("flex min-h-[2.25rem] cursor-pointer items-start gap-2.5 text-sm", disabled && "cursor-not-allowed opacity-60")}>
      <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 accent-[rgb(var(--accent))]" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span className="min-w-0">{children}</span>
    </label>
  );
}
