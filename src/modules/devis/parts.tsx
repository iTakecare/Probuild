/** Petits composants de saisie du module Devis : cellules de tableau qui enregistrent à la sortie du champ. */
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { fmtNum } from "@/lib/format";
import { parseNumber } from "./calc";

const CELL = "h-8 w-full rounded-lg border border-transparent bg-transparent px-2 text-sm outline-none hover:border-line focus:border-accent/60 focus:bg-surface focus:ring-2 focus:ring-accent/30 disabled:text-muted disabled:hover:border-transparent";

/** Cellule de texte : la valeur part à la sortie du champ, seulement si elle a changé. */
export function TextCell({ value, onCommit, cell, disabled, placeholder, className, ariaLabel }: { value: string; onCommit: (v: string) => void; cell?: string; disabled?: boolean; placeholder?: string; className?: string; ariaLabel: string }) {
  const [draft, setDraft] = useState(value);
  const editing = useRef(false);
  useEffect(() => {
    if (!editing.current) setDraft(value);
  }, [value]);
  return (
    <input
      data-cell={cell}
      className={cn(CELL, className)}
      value={draft}
      disabled={disabled}
      placeholder={placeholder}
      aria-label={ariaLabel}
      onFocus={() => (editing.current = true)}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        editing.current = false;
        if (draft !== value) onCommit(draft);
      }}
    />
  );
}

/** Cellule numérique : accepte « 1 250,5 », affiche le nombre mis en forme hors saisie. Vide = null si `nullable`. */
export function NumCell({ value, onCommit, cell, disabled, decimals = 2, nullable, className, ariaLabel, placeholder }: { value: number | null; onCommit: (v: number | null) => void; cell?: string; disabled?: boolean; decimals?: number; nullable?: boolean; className?: string; ariaLabel: string; placeholder?: string }) {
  const shown = value === null || value === undefined ? "" : fmtNum(Number(value), decimals);
  const [draft, setDraft] = useState(shown);
  const editing = useRef(false);
  useEffect(() => {
    if (!editing.current) setDraft(shown);
  }, [shown]);
  return (
    <input
      data-cell={cell}
      className={cn(CELL, "num text-right", className)}
      inputMode="decimal"
      value={draft}
      disabled={disabled}
      placeholder={placeholder}
      aria-label={ariaLabel}
      onFocus={(e) => {
        editing.current = true;
        e.target.select();
      }}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        editing.current = false;
        const n = parseNumber(draft);
        const next = n === null ? (nullable ? null : 0) : n;
        if (draft.trim() !== "" && n === null) {
          setDraft(shown);
          return;
        }
        if (next !== (value === null || value === undefined ? null : Number(value))) onCommit(next);
        else setDraft(shown);
      }}
    />
  );
}

export function IconButton({ label, onClick, children, disabled, tone }: { label: string; onClick: () => void; children: ReactNode; disabled?: boolean; tone?: "bad" }) {
  return (
    <button type="button" className={cn("inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-surface-2 hover:text-fg disabled:opacity-30", tone === "bad" && "hover:text-bad")} title={label} aria-label={label} disabled={disabled} onClick={onClick}>
      {children}
    </button>
  );
}

/** Place le curseur dans une cellule nommée (après un ajout ou un déplacement de ligne). */
export function focusCell(cell: string) {
  requestAnimationFrame(() => {
    const el = document.querySelector<HTMLInputElement>(`[data-cell="${cell}"]`);
    el?.focus();
  });
}

/** Colonne de la cellule où se trouve le curseur (« label », « quantity »…), d'après son attribut data-cell. */
export const cellColumn = (e: KeyboardEvent) => ((e.target as HTMLElement).getAttribute?.("data-cell") ?? "").split(":")[1] ?? "label";
