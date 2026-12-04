/**
 * Reprise d'une saisie non enregistrée (voir src/lib/formDraft.ts), côté écran :
 *  - useFormDraft : branche la surveillance sur un conteneur (la fenêtre Modal s'en sert pour toutes les fenêtres) ;
 *  - DraftOfferBar : le bandeau « une saisie non enregistrée a été retrouvée » ;
 *  - DraftForm     : un <form> de page qui garde sa saisie (les formulaires placés dans une fenêtre n'en ont pas besoin).
 */
import { useEffect, useRef, useState, type FormHTMLAttributes } from "react";
import { History } from "lucide-react";
import { watchForm, type DraftOffer } from "@/lib/formDraft";
import { cn } from "@/lib/utils";
import { t } from "@/i18n";

export function useFormDraft<T extends HTMLElement>(active: boolean, label: (root: HTMLElement) => string, keepWhenClosed?: () => boolean, loose = false) {
  const ref = useRef<T | null>(null);
  // Fermeture par la croix : la saisie est gardée ; par les boutons de la fenêtre (enregistrer, annuler) : oubliée.
  const keep = useRef(false);
  const latest = useRef({ label, keepWhenClosed });
  latest.current = { label, keepWhenClosed };
  const [offer, setOffer] = useState<DraftOffer | null>(null);
  useEffect(() => {
    const root = ref.current;
    if (!active || !root) return;
    keep.current = false;
    const watch = watchForm(root, () => latest.current.label(root), setOffer, { loose });
    return () => watch.stop(latest.current.keepWhenClosed ? latest.current.keepWhenClosed() : keep.current);
  }, [active]);
  return { ref, offer, keepOnClose: () => void (keep.current = true) };
}

export function DraftOfferBar({ offer, className }: { offer: DraftOffer | null; className?: string }) {
  if (!offer) return null;
  const when = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }).format(new Date(offer.at));
  return (
    <div className={cn("flex flex-wrap items-center justify-between gap-x-4 gap-y-2 bg-accent/10 px-5 py-2.5 text-sm", className)} data-nodraft>
      <span className="flex items-start gap-2">
        <History className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
        {t("common.draft.found", { when })}
      </span>
      <span className="flex gap-2">
        <button type="button" className="btn-ghost h-8 px-3 text-xs" onClick={offer.dismiss}>
          {t("common.draft.dismiss")}
        </button>
        <button type="button" className="btn-accent h-8 px-3 text-xs" onClick={() => void offer.apply()}>
          {t("common.draft.resume")}
        </button>
      </span>
    </div>
  );
}

/** <form> de page dont la saisie se reprend après une page réactualisée ou quittée. Dans une fenêtre, il ne fait rien de plus. */
export function DraftForm({ draftLabel, draftLoose, children, onSubmit, ...props }: FormHTMLAttributes<HTMLFormElement> & { draftLabel: string; /** L'adresse de la page désigne la fiche : une saisie gardée se retrouve même si le formulaire a changé depuis. */ draftLoose?: boolean }) {
  const [inDialog, setInDialog] = useState(true);
  const sent = useRef(0);
  // Une page quittée garde sa saisie, sauf juste après un envoi : c'est un enregistrement suivi d'un changement de page.
  const { ref, offer } = useFormDraft<HTMLFormElement>(!inDialog, () => draftLabel, () => Date.now() - sent.current > 10_000, draftLoose);
  useEffect(() => {
    setInDialog(!!ref.current?.closest('[role="dialog"]'));
  }, [ref]);
  return (
    <form
      {...props}
      ref={ref}
      onSubmit={(e) => {
        sent.current = Date.now();
        onSubmit?.(e);
      }}
    >
      <DraftOfferBar offer={offer} className="mb-4 rounded-xl px-4" />
      {children}
    </form>
  );
}
