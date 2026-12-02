import type { Tone } from "@/components/ui";
import type { Project, ProjectStatus } from "@/domain/types";
import { OPEN_STATUSES } from "@/domain/types";
import { todayIso } from "@/lib/format";

export const STATUS_TONE: Record<ProjectStatus, Tone> = {
  lead: "info",
  quote: "info",
  planned: "accent",
  active: "ok",
  paused: "warn",
  reception: "accent",
  closed: "neutral",
  cancelled: "neutral",
};

/** Chantier ouvert dont la fin prévue (ou contractuelle) est passée. */
export const isLate = (p: Project) => {
  const end = p.contractual_end_date ?? p.planned_end_date;
  return OPEN_STATUSES.includes(p.status) && !p.actual_end_date && !!end && end < todayIso();
};
