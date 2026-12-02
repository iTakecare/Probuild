/**
 * Gantt maison (CSS + SVG, sans bibliothèque) : colonne des tâches à gauche, frise défilante à droite.
 * À la souris, une barre se déplace ou s'étire ; au doigt, un appui ouvre la tâche (le défilement reste libre).
 */
import { useMemo, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { t } from "@/i18n";
import { getLocale } from "@/i18n";
import { addDays, diffDays, durationOf, endFromDuration, isWorkday, parseIso, toPreviousWorkday, toWorkday } from "./calc";

export const ROW = 36;
const HEAD = 48;

export interface Scale {
  from: string;
  days: number;
  dw: number;
}

/** Échelle de la frise : du lundi qui précède la première date au dimanche qui suit la dernière, marges comprises. */
export function makeScale(dates: (string | null | undefined)[], dw: number, today: string): Scale {
  const all = dates.filter((d): d is string => !!d);
  let min = all.length ? all.reduce((a, b) => (parseIso(a) < parseIso(b) ? a : b)) : today;
  let max = all.length ? all.reduce((a, b) => (parseIso(a) > parseIso(b) ? a : b)) : addDays(today, 30);
  min = addDays(min, -3);
  max = addDays(max, 10);
  while (new Date(parseIso(min)).getUTCDay() !== 1) min = addDays(min, -1);
  while (new Date(parseIso(max)).getUTCDay() !== 0) max = addDays(max, 1);
  return { from: min, days: diffDays(min, max) + 1, dw };
}

export const xOf = (s: Scale, iso: string) => diffDays(s.from, iso) * s.dw;
export const widthOf = (s: Scale, start: string, end: string) => (diffDays(start, end) + 1) * s.dw;

const intl = () => ({ fr: "fr-BE", nl: "nl-BE", en: "en-GB" })[getLocale()] ?? "fr-BE";

/** En-tête de la frise : mois, puis jours (zoom fort) ou débuts de semaine. */
export function ScaleHeader({ scale }: { scale: Scale }) {
  const months = useMemo(() => {
    const out: { label: string; x: number; w: number }[] = [];
    let d = scale.from;
    for (let i = 0; i < scale.days; ) {
      const date = new Date(parseIso(d));
      const daysInMonth = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
      const span = Math.min(daysInMonth - date.getUTCDate() + 1, scale.days - i);
      out.push({ label: new Intl.DateTimeFormat(intl(), { month: "long", year: "numeric", timeZone: "UTC" }).format(date), x: i * scale.dw, w: span * scale.dw });
      i += span;
      d = addDays(d, span);
    }
    return out;
  }, [scale]);
  const ticks = useMemo(() => {
    const out: { label: string; x: number; weekend: boolean }[] = [];
    for (let i = 0; i < scale.days; i++) {
      const iso = addDays(scale.from, i);
      const date = new Date(parseIso(iso));
      if (scale.dw >= 22 || date.getUTCDay() === 1) out.push({ label: String(date.getUTCDate()), x: i * scale.dw, weekend: !isWorkday(iso) });
    }
    return out;
  }, [scale]);
  return (
    <div className="sticky top-0 z-10 border-b border-line/70 bg-surface" style={{ height: HEAD, width: scale.days * scale.dw }}>
      {months.map((m) => (
        <div key={m.x} className="absolute top-0 truncate border-l border-line/70 px-2 text-xs font-medium capitalize leading-6 text-muted" style={{ left: m.x, width: m.w, height: 24 }}>
          {m.w > 60 ? m.label : ""}
        </div>
      ))}
      {ticks.map((k) => (
        <div key={k.x} className={cn("num absolute text-center text-[11px] leading-6", k.weekend ? "text-faint" : "text-muted")} style={{ left: k.x, top: 24, width: scale.dw >= 22 ? scale.dw : scale.dw * 7, height: 24 }}>
          {k.label}
        </div>
      ))}
    </div>
  );
}

/** Fond de la frise : week-ends grisés, séparateurs de semaine, trait du jour. */
export function ScaleBackground({ scale, height, today, markers }: { scale: Scale; height: number; today: string; markers?: { date: string; label: string }[] }) {
  const weekends = useMemo(() => {
    const out: number[] = [];
    for (let i = 0; i < scale.days; i++) if (new Date(parseIso(addDays(scale.from, i))).getUTCDay() === 6) out.push(i * scale.dw);
    return out;
  }, [scale]);
  const todayX = xOf(scale, today);
  return (
    <>
      {weekends.map((x) => (
        <div key={x} className="absolute top-0 border-l border-line/50 bg-surface-2/60" style={{ left: x, width: scale.dw * 2, height }} />
      ))}
      {todayX >= 0 && todayX <= scale.days * scale.dw && <div className="absolute top-0 z-[5] w-px bg-accent" style={{ left: todayX + scale.dw / 2, height }} title={t("planning.gantt.today")} />}
      {(markers ?? []).map((m) => (
        <div key={m.label + m.date} className="absolute top-0 z-[5] border-l border-dashed border-bad/70" style={{ left: xOf(scale, m.date) + scale.dw, height }} title={m.label} />
      ))}
    </>
  );
}

export interface GanttRow {
  kind: "group" | "task";
  id: string;
  label: string;
  sub?: string;
}

export interface GanttBar {
  id: string;
  start: string;
  end: string;
  milestone: boolean;
  tone: "planned" | "progress" | "done" | "late" | "cancelled";
  threatened: boolean;
  progress: number;
  label: string;
  /** Pastille de confirmation : attendue, confirmée, refusée ou manquante */
  flag?: "pending" | "confirmed" | "refused" | "missing";
}

const TONE: Record<GanttBar["tone"], string> = {
  planned: "bg-info/60",
  progress: "bg-accent",
  done: "bg-ok/70",
  late: "bg-bad/80",
  cancelled: "bg-surface-2",
};
const FLAG: Record<NonNullable<GanttBar["flag"]>, string> = { pending: "bg-warn", confirmed: "bg-ok", refused: "bg-bad", missing: "bg-bad" };

interface Drag {
  id: string;
  mode: "move" | "resize";
  startX: number;
  delta: number;
}

export function Gantt({
  rows,
  bars,
  links,
  scale,
  today,
  markers,
  canEdit,
  onOpen,
  onMove,
  empty,
}: {
  rows: GanttRow[];
  bars: GanttBar[];
  links: { from: string; to: string }[];
  scale: Scale;
  today: string;
  markers?: { date: string; label: string }[];
  canEdit: boolean;
  onOpen: (id: string) => void;
  onMove: (id: string, start: string, end: string) => void;
  empty?: ReactNode;
}) {
  const [drag, setDrag] = useState<Drag | null>(null);
  const moved = useRef(false);
  const rowIndex = useMemo(() => new Map(rows.map((r, i) => [r.id, i])), [rows]);
  const barById = useMemo(() => new Map(bars.map((b) => [b.id, b])), [bars]);
  const height = rows.length * ROW;
  const width = scale.days * scale.dw;

  /** Dates d'une barre pendant qu'on la tire : la durée en jours ouvrés est gardée au déplacement. */
  const preview = (b: GanttBar): { start: string; end: string } => {
    if (!drag || drag.id !== b.id || drag.delta === 0) return { start: b.start, end: b.end };
    if (drag.mode === "move") {
      const start = toWorkday(addDays(b.start, drag.delta));
      return { start, end: b.milestone ? start : endFromDuration(start, durationOf(b.start, b.end)) };
    }
    const end = toPreviousWorkday(addDays(b.end, drag.delta));
    return { start: b.start, end: parseIso(end) < parseIso(b.start) ? b.start : end };
  };

  const begin = (e: React.PointerEvent, b: GanttBar, mode: Drag["mode"]) => {
    if (!canEdit || e.pointerType !== "mouse" || e.button !== 0 || b.tone === "done" || b.tone === "cancelled") return;
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    moved.current = false;
    setDrag({ id: b.id, mode, startX: e.clientX, delta: 0 });
  };
  const move = (e: React.PointerEvent) => {
    if (!drag) return;
    const delta = Math.round((e.clientX - drag.startX) / scale.dw);
    if (delta !== 0) moved.current = true;
    if (delta !== drag.delta) setDrag({ ...drag, delta });
  };
  const finish = (b: GanttBar) => {
    if (!drag) return;
    const p = preview(b);
    setDrag(null);
    if (p.start !== b.start || p.end !== b.end) onMove(b.id, p.start, p.end);
  };

  if (!rows.length) return <>{empty}</>;

  return (
    <div className="card overflow-hidden">
      <div className="flex">
        <div className="w-36 shrink-0 border-r border-line/70 sm:w-60">
          <div className="flex items-end border-b border-line/70 px-3 pb-1.5 text-xs font-medium text-muted" style={{ height: HEAD }}>
            {t("planning.gantt.task")}
          </div>
          {rows.map((r) =>
            r.kind === "group" ? (
              <div key={r.id} className="flex items-center truncate bg-surface-2/70 px-3 text-xs font-semibold uppercase tracking-wide text-muted" style={{ height: ROW }}>
                <span className="truncate">{r.label}</span>
              </div>
            ) : (
              <button key={r.id} type="button" onClick={() => onOpen(r.id)} className="flex w-full flex-col justify-center border-b border-line/40 px-3 text-left hover:bg-surface-2/60" style={{ height: ROW }}>
                <span className="truncate text-[13px] font-medium leading-4">{r.label}</span>
                {r.sub && <span className="truncate text-[11px] leading-3 text-faint">{r.sub}</span>}
              </button>
            ),
          )}
        </div>
        <div className="min-w-0 flex-1 overflow-x-auto">
          <div className="relative" style={{ width }}>
            <ScaleHeader scale={scale} />
            <div className="relative" style={{ height }}>
              <ScaleBackground scale={scale} height={height} today={today} markers={markers} />
              {rows.map((r, i) => (
                <div key={r.id} className={cn("absolute left-0 border-b border-line/40", r.kind === "group" && "bg-surface-2/70")} style={{ top: i * ROW, height: ROW, width }} />
              ))}
              <svg className="pointer-events-none absolute left-0 top-0 z-[6]" width={width} height={height}>
                {links.map((l) => {
                  const a = barById.get(l.from);
                  const b = barById.get(l.to);
                  const ra = rowIndex.get(l.from);
                  const rb = rowIndex.get(l.to);
                  if (!a || !b || ra === undefined || rb === undefined) return null;
                  const pa = preview(a);
                  const pb = preview(b);
                  const x1 = xOf(scale, pa.end) + scale.dw;
                  const y1 = ra * ROW + ROW / 2;
                  const x2 = xOf(scale, pb.start);
                  const y2 = rb * ROW + ROW / 2;
                  const broken = parseIso(pb.start) <= parseIso(pa.end);
                  const mid = y1 + (y2 > y1 ? ROW / 2 : -ROW / 2);
                  const d = x2 >= x1 + 10 ? `M${x1},${y1} H${x1 + 5} V${y2} H${x2}` : `M${x1},${y1} H${x1 + 5} V${mid} H${x2 - 7} V${y2} H${x2}`;
                  return (
                    <g key={`${l.from}-${l.to}`} className={broken ? "text-bad" : "text-faint"}>
                      <path d={d} fill="none" stroke="currentColor" strokeWidth={1.2} />
                      <path d={`M${x2},${y2} l-5,-3 v6 z`} fill="currentColor" />
                    </g>
                  );
                })}
              </svg>
              {bars.map((b) => {
                const i = rowIndex.get(b.id);
                if (i === undefined) return null;
                const p = preview(b);
                const x = xOf(scale, p.start);
                const w = widthOf(scale, p.start, p.end);
                const dragging = drag?.id === b.id && drag.delta !== 0;
                if (b.milestone) {
                  return (
                    <div
                      key={b.id}
                      className={cn("absolute z-[7] flex items-center", canEdit && "cursor-grab")}
                      style={{ left: x + scale.dw / 2 - 8, top: i * ROW + ROW / 2 - 8 }}
                      title={b.label}
                      onPointerDown={(e) => begin(e, b, "move")}
                      onPointerMove={move}
                      onPointerUp={() => finish(b)}
                      onClick={() => !moved.current && onOpen(b.id)}
                    >
                      <span className={cn("block h-4 w-4 rotate-45 rounded-[3px]", b.tone === "late" ? "bg-bad" : b.tone === "done" ? "bg-ok" : "bg-fg")} />
                    </div>
                  );
                }
                return (
                  <div
                    key={b.id}
                    className={cn(
                      "absolute z-[7] flex items-center overflow-hidden rounded-md text-[11px] font-medium text-white shadow-sm",
                      TONE[b.tone],
                      b.tone === "cancelled" && "text-muted line-through",
                      b.threatened && "ring-2 ring-warn ring-offset-1 ring-offset-surface",
                      canEdit && b.tone !== "done" && b.tone !== "cancelled" && "cursor-grab",
                      dragging && "opacity-80 ring-2 ring-accent",
                    )}
                    style={{ left: x + 1, top: i * ROW + 7, width: Math.max(w - 2, 6), height: ROW - 14 }}
                    title={b.label}
                    onPointerDown={(e) => begin(e, b, "move")}
                    onPointerMove={move}
                    onPointerUp={() => finish(b)}
                    onClick={() => !moved.current && onOpen(b.id)}
                  >
                    {b.progress > 0 && b.tone !== "done" && <span className="absolute inset-y-0 left-0 bg-black/20" style={{ width: `${Math.min(100, b.progress)}%` }} />}
                    {b.flag && <span className={cn("relative ml-1 h-2 w-2 shrink-0 rounded-full ring-1 ring-white", FLAG[b.flag])} />}
                    <span className="relative truncate px-1.5">{w > 46 ? b.label : ""}</span>
                    {canEdit && b.tone !== "done" && b.tone !== "cancelled" && (
                      <span className="absolute inset-y-0 right-0 w-2 cursor-ew-resize" onPointerDown={(e) => begin(e, b, "resize")} onPointerMove={move} onPointerUp={() => finish(b)} />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function Legend() {
  const items: [string, string][] = [
    ["bg-info/60", "planning.status.planned"],
    ["bg-accent", "planning.status.in_progress"],
    ["bg-ok/70", "planning.status.done"],
    ["bg-bad/80", "planning.gantt.late"],
  ];
  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
      {items.map(([cls, key]) => (
        <span key={key} className="inline-flex items-center gap-1.5">
          <span className={cn("h-2.5 w-4 rounded-sm", cls)} />
          {t(key)}
        </span>
      ))}
      <span className="inline-flex items-center gap-1.5">
        <span className="h-2.5 w-4 rounded-sm ring-2 ring-warn" />
        {t("planning.gantt.threatened")}
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="h-2.5 w-2.5 rotate-45 rounded-[2px] bg-fg" />
        {t("planning.gantt.milestone")}
      </span>
    </div>
  );
}
