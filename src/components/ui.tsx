/**
 * Composants partagés du socle. Les modules les réutilisent plutôt que de recréer les leurs (docs/MODULES.md).
 * Classes utilitaires globales (src/index.css) : .card, .btn-primary, .btn-accent, .btn-outline, .btn-ghost, .input, .eyebrow, .num.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Loader2, X, Hammer, AlertTriangle } from "lucide-react";
import { cn } from "@/lib/utils";
import { t } from "@/i18n";
import { errorMessage } from "@/lib/db";
import { DraftOfferBar, useFormDraft } from "@/components/FormDraft";

export function PageHeader({ title, subtitle, actions, back }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; back?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        {back}
        <h1 className="truncate text-2xl font-semibold">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Card({ title, actions, children, className, padded = true }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; padded?: boolean }) {
  return (
    <section className={cn("card", className)}>
      {(title || actions) && (
        <header className="flex items-center justify-between gap-3 border-b border-line/70 px-5 py-3.5">
          <h2 className="text-sm font-semibold">{title}</h2>
          {actions}
        </header>
      )}
      <div className={padded ? "p-5" : ""}>{children}</div>
    </section>
  );
}

export function Stat({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: ReactNode; tone?: "ok" | "warn" | "bad" }) {
  return (
    <div className="card p-5">
      <div className="eyebrow">{label}</div>
      <div className={cn("num mt-2 text-2xl font-semibold", tone === "ok" && "text-ok", tone === "warn" && "text-warn", tone === "bad" && "text-bad")}>{value}</div>
      {hint && <div className="mt-1 text-xs text-muted">{hint}</div>}
    </div>
  );
}

const TONES = {
  neutral: "bg-surface-2 text-muted",
  accent: "bg-accent/10 text-accent",
  ok: "bg-ok/15 text-ok",
  warn: "bg-warn/15 text-warn",
  bad: "bg-bad/10 text-bad",
  info: "bg-info/15 text-info",
} as const;
export type Tone = keyof typeof TONES;

export function Badge({ children, tone = "neutral", className }: { children: ReactNode; tone?: Tone; className?: string }) {
  return <span className={cn("inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium", TONES[tone], className)}>{children}</span>;
}

export function EmptyState({ title, body, action, icon }: { title: string; body?: ReactNode; action?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line px-6 py-12 text-center">
      {icon && <div className="mb-3 text-faint">{icon}</div>}
      <p className="text-sm font-medium">{title}</p>
      {body && <p className="mt-1 max-w-md text-sm text-muted">{body}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted">
      <Loader2 className="h-4 w-4 animate-spin" />
      {label ?? t("common.loading")}
    </div>
  );
}

export function ErrorNote({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <div className="flex items-start gap-2 rounded-xl border border-bad/30 bg-bad/5 px-3 py-2 text-sm text-bad">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
      <span>{errorMessage(error)}</span>
    </div>
  );
}

/**
 * Fenêtre. Toute saisie qu'on y fait est gardée sur l'appareil et reproposée si la page est réactualisée ou la
 * fenêtre fermée par la croix (src/lib/formDraft.ts) ; `draft={false}` pour une fenêtre qui garde elle-même sa saisie.
 */
export function Modal({ open, onClose, title, children, footer, wide, draft = true }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode; wide?: boolean; draft?: boolean }) {
  const saved = useFormDraft<HTMLDivElement>(open && draft, (root) => root.querySelector("h2")?.textContent ?? "");
  // Dès qu'on a saisi quelque chose dans la fenêtre, un clic à côté ou la touche Échap ne la ferme plus :
  // seuls la croix et les boutons de la fenêtre le font. Une saisie ne se perd pas sur un clic maladroit.
  const touched = useRef(false);
  const [nudge, setNudge] = useState(false);
  useEffect(() => {
    touched.current = false;
    setNudge(false);
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (touched.current) setNudge(true);
      else onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  const mark = () => {
    touched.current = true;
  };
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-6" onMouseDown={() => (touched.current ? setNudge(true) : onClose())}>
      <div
        className={cn("flex max-h-[92vh] w-full flex-col rounded-t-2xl bg-surface shadow-pop sm:rounded-2xl", wide ? "sm:max-w-3xl" : "sm:max-w-lg")}
        ref={saved.ref}
        onMouseDown={(e) => e.stopPropagation()}
        onInputCapture={mark}
        onChangeCapture={mark}
        role="dialog"
        aria-modal="true"
      >
        <header className="flex items-center justify-between gap-3 border-b border-line/70 px-5 py-3.5">
          <h2 className="text-base font-semibold">{title}</h2>
          <button
            type="button"
            className="btn-ghost h-8 w-8 px-0"
            onClick={() => {
              saved.keepOnClose();
              onClose();
            }}
            aria-label={t("common.close")}
          >
            <X className="h-4 w-4" />
          </button>
        </header>
        <DraftOfferBar offer={saved.offer} className="border-b border-line/70" />
        {nudge && <p className="border-b border-line/70 bg-warn/15 px-5 py-2 text-xs text-warn">{t("common.unsavedHint")}</p>}
        <div className="overflow-y-auto p-5">{children}</div>
        {footer && <footer className="flex items-center justify-end gap-2 border-t border-line/70 px-5 py-3.5">{footer}</footer>}
      </div>
    </div>
  );
}

export function Field({ label, hint, children, className }: { label: ReactNode; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <label className={cn("block", className)}>
      <span className="mb-1.5 block text-xs font-medium text-muted">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-faint">{hint}</span>}
    </label>
  );
}

/** Onglets en ligne (liens ou boutons fournis par l'appelant). */
export function TabBar({ children }: { children: ReactNode }) {
  return <div className="scrollbar-none -mx-1 mb-6 flex gap-1 overflow-x-auto border-b border-line/70 px-1">{children}</div>;
}
export const tabClass = (active: boolean) =>
  cn("whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-medium transition-colors", active ? "border-accent text-fg" : "border-transparent text-muted hover:text-fg");

/**
 * Page d'attente d'un module : dit ce que le module fera. Remplacée par le vrai écran quand le module est livré.
 * `points` : clés de traduction des fonctions à venir.
 */
export function ModulePlaceholder({ titleKey, points }: { titleKey: string; points: string[] }) {
  return (
    <div className="card mx-auto max-w-2xl p-8">
      <div className="mb-4 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-accent/10 text-accent">
        <Hammer className="h-5 w-5" />
      </div>
      <div className="eyebrow">{t("common.comingSoon")}</div>
      <h2 className="mt-1 text-xl font-semibold">{t(titleKey)}</h2>
      <p className="mt-2 text-sm text-muted">{t("common.comingSoonBody")}</p>
      <ul className="mt-4 space-y-2 text-sm">
        {points.map((p) => (
          <li key={p} className="flex gap-2">
            <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
            <span>{t(p)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
