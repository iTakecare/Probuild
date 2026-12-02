/**
 * Glissement d'une tâche : l'impact est montré avant toute chose (tâches décalées par ricochet, nouvelle fin du
 * chantier), le motif est obligatoire, et rien n'est publié sans validation (§ 2.5 et 6.3 du cahier des charges).
 */
import { useEffect, useState } from "react";
import { AlertTriangle, ArrowRight, Bot, UserCheck } from "lucide-react";
import { Badge, ErrorNote, Field, Modal } from "@/components/ui";
import { fmtDate } from "@/lib/format";
import { t } from "@/i18n";
import { useApplyShift } from "./api";
import { agentMayValidate, parseIso, workdayShift, type CascadeResult, type Shift } from "./calc";
import type { ChangeKind, ScheduleTask } from "./types";

export const signedDays = (n: number) => (n === 0 ? t("planning.shift.same") : n > 0 ? t("planning.shift.later", { n }) : t("planning.shift.earlier", { n: -n }));

export function ShiftRows({ shifts, partnerName }: { shifts: Shift[]; partnerName: (id: string | null) => string }) {
  return (
    <ul className="divide-y divide-line/60 rounded-lg border border-line/70">
      {shifts.map((s) => {
        const d = workdayShift(s.old_end, s.new_end);
        return (
          <li key={s.task_id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-sm">
            <span className="min-w-0 flex-1 truncate font-medium">
              {s.name}
              {s.partner_id && <span className="ml-2 font-normal text-faint">{partnerName(s.partner_id)}</span>}
            </span>
            <span className="num inline-flex items-center gap-1.5 text-xs text-muted">
              {fmtDate(s.old_start)} – {fmtDate(s.old_end)}
              <ArrowRight className="h-3 w-3" />
              <span className="text-fg">
                {fmtDate(s.new_start)} – {fmtDate(s.new_end)}
              </span>
            </span>
            <Badge tone={d > 0 ? "warn" : d < 0 ? "ok" : "neutral"}>{signedDays(d)}</Badge>
          </li>
        );
      })}
    </ul>
  );
}

export function ShiftDialog({
  open,
  onClose,
  projectId,
  task,
  result,
  contractualEnd,
  agentThreshold,
  requestedByName,
  partnerName,
}: {
  open: boolean;
  onClose: () => void;
  projectId: string;
  task: ScheduleTask | null;
  result: CascadeResult | null;
  contractualEnd: string | null;
  agentThreshold: number;
  requestedByName: string;
  partnerName: (id: string | null) => string;
}) {
  const apply = useApplyShift(projectId);
  const [reason, setReason] = useState("");
  const [kind, setKind] = useState<ChangeKind>("delay");

  useEffect(() => {
    if (!open || !task || !result) return;
    const own = result.shifts.find((s) => s.task_id === task.id);
    setReason("");
    setKind(own && parseIso(own.new_end) > parseIso(own.old_end) ? "delay" : "replanning");
    apply.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, task?.id, result]);

  if (!task || !result) return null;
  const own = result.shifts.find((s) => s.task_id === task.id);
  const others = result.shifts.filter((s) => s.task_id !== task.id);
  const endMoves = result.old_project_end !== result.new_project_end;
  const beyondContract = !!contractualEnd && !!result.new_project_end && parseIso(result.new_project_end) > parseIso(contractualEnd);
  const agentOk = agentMayValidate(result, agentThreshold);
  const send = (publish: boolean) => apply.mutate({ task, result, reason: reason.trim(), kind, requestedByName, publish }, { onSuccess: onClose });

  return (
    <Modal
      open={open}
      onClose={onClose}
      wide
      title={t("planning.shift.title", { name: task.name })}
      footer={
        <>
          <button type="button" className="btn-outline" onClick={onClose}>
            {t("common.cancel")}
          </button>
          <button type="button" className="btn-outline" onClick={() => send(false)} disabled={!reason.trim() || apply.isPending}>
            {t("planning.shift.propose")}
          </button>
          <button type="button" className="btn-primary" onClick={() => send(true)} disabled={!reason.trim() || apply.isPending}>
            {t("planning.shift.publish")}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        {result.constrained && <p className="rounded-lg bg-info/10 px-3 py-2 text-sm text-info">{t("planning.shift.constrained")}</p>}
        {own && (
          <div>
            <div className="mb-1.5 text-xs font-medium text-muted">{t("planning.shift.task")}</div>
            <ShiftRows shifts={[own]} partnerName={partnerName} />
          </div>
        )}
        <div>
          <div className="mb-1.5 text-xs font-medium text-muted">{t("planning.shift.impact", { n: others.length })}</div>
          {others.length ? <ShiftRows shifts={others} partnerName={partnerName} /> : <p className="text-sm text-faint">{t("planning.shift.noImpact")}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted">{t("planning.shift.projectEnd")}</span>
          {endMoves ? (
            <span className="num inline-flex items-center gap-1.5 font-medium">
              {fmtDate(result.old_project_end)} <ArrowRight className="h-3.5 w-3.5" /> {fmtDate(result.new_project_end)}
            </span>
          ) : (
            <span className="num font-medium">{t("planning.shift.endUnchanged", { date: fmtDate(result.new_project_end) })}</span>
          )}
        </div>
        {beyondContract && (
          <p className="flex items-start gap-2 rounded-lg bg-bad/10 px-3 py-2 text-sm text-bad">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            {t("planning.shift.beyondContract", { date: fmtDate(contractualEnd) })}
          </p>
        )}
        <p className="flex items-start gap-2 rounded-lg bg-surface-2 px-3 py-2 text-xs text-muted">
          {agentOk ? <Bot className="mt-0.5 h-4 w-4 shrink-0" /> : <UserCheck className="mt-0.5 h-4 w-4 shrink-0" />}
          {agentOk ? t("planning.shift.agentOk", { n: agentThreshold }) : t("planning.shift.humanOnly", { n: agentThreshold })}
        </p>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label={t("planning.shift.kind")}>
            <select className="input" value={kind} onChange={(e) => setKind(e.target.value as ChangeKind)}>
              {(["delay", "replanning", "date_proposal"] as ChangeKind[]).map((k) => (
                <option key={k} value={k}>
                  {t(`planning.kind.${k}`)}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t("planning.shift.reason")} className="sm:col-span-2" hint={t("planning.shift.reasonHint")}>
            <input className="input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t("planning.shift.reasonPlaceholder")} />
          </Field>
        </div>
        {apply.error && <ErrorNote error={apply.error} />}
      </div>
    </Modal>
  );
}
