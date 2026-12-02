/** PV de réunion de chantier : présents, décisions, actions. Publié, le PV se lit dans l'espace des intervenants et ses actions deviennent des tâches. */
import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { NotebookPen, Pencil, Plus, Printer, Send, Trash2 } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { run } from "@/lib/db";
import { t } from "@/i18n";
import { useOrg } from "@/app/org";
import { useProjectMembers } from "@/app/api";
import { fmtDate, todayIso } from "@/lib/format";
import type { Project } from "@/domain/types";
import { Badge, Card, EmptyState, ErrorNote, Field, Modal, Spinner } from "@/components/ui";
import { useDeleteRow, useMinutes, useSaveRow } from "./api";
import type { MeetingMinutes, MinutesAction, MinutesAttendee } from "./types";

interface Draft {
  id?: string;
  number: number;
  meeting_date: string;
  attendees: MinutesAttendee[];
  decisions: { text: string }[];
  actions: MinutesAction[];
  status: "draft" | "published";
}

export function MinutesList({ minutes, footer }: { minutes: MeetingMinutes; footer?: ReactNode }) {
  return (
    <>
      <div className="grid gap-4 px-5 py-4 text-sm sm:grid-cols-3">
        <div>
          <div className="eyebrow mb-1.5">{t("portail.minutes.attendees")}</div>
          <ul className="space-y-1">
            {(minutes.attendees ?? []).length === 0 && <li className="text-muted">—</li>}
            {(minutes.attendees ?? []).map((a, i) => (
              <li key={i} className={a.present === false ? "text-muted line-through" : ""}>
                {a.name}
                {a.company && <span className="text-xs text-muted"> — {a.company}</span>}
              </li>
            ))}
          </ul>
        </div>
        <div>
          <div className="eyebrow mb-1.5">{t("portail.minutes.decisions")}</div>
          <ul className="list-disc space-y-1 pl-4">
            {(minutes.decisions ?? []).length === 0 && <li className="list-none text-muted">—</li>}
            {(minutes.decisions ?? []).map((d, i) => (
              <li key={i}>{d.text}</li>
            ))}
          </ul>
        </div>
        <div>
          <div className="eyebrow mb-1.5">{t("portail.minutes.actions")}</div>
          <ul className="space-y-1.5">
            {(minutes.actions ?? []).length === 0 && <li className="text-muted">—</li>}
            {(minutes.actions ?? []).map((a, i) => (
              <li key={i}>
                {a.text}
                <span className="block text-xs text-muted">{[a.assignee_name ?? a.assignee, a.due_date ? t("portail.minutes.dueOn", { date: fmtDate(a.due_date) }) : ""].filter(Boolean).join(" · ")}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
      {footer}
    </>
  );
}

export function MinutesPanel({ project }: { project: Project }) {
  const { canEdit } = useOrg();
  const qc = useQueryClient();
  const minutes = useMinutes(project.id);
  const members = useProjectMembers(project.id);
  const save = useSaveRow<MeetingMinutes>("meeting_minutes", project.id);
  const remove = useDeleteRow("meeting_minutes", project.id);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);

  const active = useMemo(() => (members.data ?? []).filter((m) => m.status !== "removed"), [members.data]);
  const nameOf = useMemo(() => new Map(active.map((m) => [m.id, m.display_name || t(`roles.project.${m.role}`)])), [active]);
  const nextNumber = Math.max(0, ...(minutes.data ?? []).map((m) => m.number)) + 1;
  const fresh = (): Draft => ({ number: nextNumber, meeting_date: todayIso(), attendees: active.map((m) => ({ name: nameOf.get(m.id) ?? "", company: "", present: true })), decisions: [{ text: "" }], actions: [{ text: "", assignee_member_id: null, due_date: null }], status: "draft" });

  /** Enregistre le PV ; à la publication, chaque action sans tâche en reçoit une (suivie dans « Mes tâches »). */
  const persist = async (d: Draft, publish: boolean) => {
    setBusy(true);
    setError(null);
    try {
      const actions: MinutesAction[] = d.actions.filter((a) => a.text.trim()).map((a) => ({ ...a, text: a.text.trim(), assignee_name: a.assignee_member_id ? (nameOf.get(a.assignee_member_id) ?? "") : "" }));
      const base = { number: d.number, meeting_date: d.meeting_date, attendees: d.attendees.filter((a) => a.name.trim()), decisions: d.decisions.filter((x) => x.text.trim()), actions, status: publish ? ("published" as const) : d.status };
      const row = d.id
        ? await run<MeetingMinutes>(supabase.from("meeting_minutes").update(base).eq("id", d.id).select().single())
        : await run<MeetingMinutes>(supabase.from("meeting_minutes").insert({ ...base, project_id: project.id }).select().single());
      if (base.status === "published") {
        let changed = false;
        for (const a of actions) {
          if (a.task_id) continue;
          const task = await run<{ id: string }>(
            supabase.from("tasks").insert({ project_id: project.id, title: a.text, detail: t("portail.minutes.taskDetail", { number: row.number, date: fmtDate(row.meeting_date) }), assignee_member_id: a.assignee_member_id ?? null, due_date: a.due_date || null, origin: "meeting", ref_type: "meeting_minutes", ref_id: row.id }).select("id").single(),
          );
          a.task_id = task.id;
          changed = true;
        }
        if (changed) await run(supabase.from("meeting_minutes").update({ actions }).eq("id", row.id).select("id"));
      }
      await qc.invalidateQueries({ queryKey: ["meeting_minutes", project.id] });
      await qc.invalidateQueries({ queryKey: ["tasks"] });
      setDraft(null);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (draft) void persist(draft, false);
  };
  const toDraft = (m: MeetingMinutes): Draft => ({ id: m.id, number: m.number, meeting_date: m.meeting_date, attendees: m.attendees ?? [], decisions: m.decisions?.length ? m.decisions : [{ text: "" }], actions: m.actions?.length ? m.actions : [{ text: "" }], status: m.status ?? "draft" });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <p className="max-w-2xl text-sm text-muted">{t("portail.minutes.intro")}</p>
        {canEdit && (
          <button type="button" className="btn-accent" onClick={() => setDraft(fresh())}>
            <Plus className="h-4 w-4" />
            {t("portail.minutes.add")}
          </button>
        )}
      </div>
      <ErrorNote error={minutes.error ?? remove.error ?? save.error ?? (draft ? null : error)} />
      {minutes.isLoading ? (
        <Spinner />
      ) : (minutes.data ?? []).length === 0 ? (
        <EmptyState icon={<NotebookPen className="h-8 w-8" />} title={t("portail.minutes.empty")} body={t("portail.minutes.emptyBody")} />
      ) : (
        (minutes.data ?? []).map((m) => (
          <Card key={m.id} padded={false} title={t("portail.minutes.heading", { number: m.number, date: fmtDate(m.meeting_date) })} actions={<Badge tone={m.status === "published" ? "ok" : "neutral"}>{t(`portail.minutes.statuses.${m.status ?? "draft"}`)}</Badge>}>
            <MinutesList
              minutes={m}
              footer={
                canEdit && (
                  <div className="flex flex-wrap items-center gap-2 border-t border-line/70 px-5 py-3 print:hidden">
                    {m.status !== "published" && (
                      <button type="button" className="btn-accent h-8 px-3 text-xs" disabled={busy} onClick={() => void persist(toDraft(m), true)}>
                        <Send className="h-3.5 w-3.5" />
                        {t("portail.minutes.publish")}
                      </button>
                    )}
                    <button type="button" className="btn-outline h-8 px-3 text-xs" onClick={() => window.print()}>
                      <Printer className="h-3.5 w-3.5" />
                      {t("portail.minutes.print")}
                    </button>
                    <div className="ml-auto flex gap-1">
                      <button type="button" className="btn-ghost h-8 w-8 px-0" onClick={() => setDraft(toDraft(m))} aria-label={t("common.edit")} title={t("common.edit")}>
                        <Pencil className="h-4 w-4" />
                      </button>
                      {m.status !== "published" && (
                        <button type="button" className="btn-ghost h-8 w-8 px-0 text-bad" onClick={() => window.confirm(t("portail.minutes.deleteConfirm")) && remove.mutate(m.id)} aria-label={t("common.delete")} title={t("common.delete")}>
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                )
              }
            />
          </Card>
        ))
      )}

      <Modal open={!!draft} onClose={() => setDraft(null)} title={draft?.id ? t("portail.minutes.edit") : t("portail.minutes.add")} wide>
        {draft && (
          <form onSubmit={submit} className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t("portail.minutes.number")}>
                <input className="input num" type="number" min={1} value={draft.number} onChange={(e) => setDraft({ ...draft, number: Number(e.target.value) || 1 })} required />
              </Field>
              <Field label={t("portail.minutes.date")}>
                <input className="input" type="date" value={draft.meeting_date} onChange={(e) => setDraft({ ...draft, meeting_date: e.target.value })} required />
              </Field>
            </div>

            <fieldset>
              <legend className="mb-1.5 flex w-full items-center justify-between text-xs font-medium text-muted">
                {t("portail.minutes.attendees")}
                <button type="button" className="btn-ghost h-7 px-2 text-xs" onClick={() => setDraft({ ...draft, attendees: [...draft.attendees, { name: "", company: "", present: true }] })}>
                  <Plus className="h-3.5 w-3.5" />
                  {t("common.add")}
                </button>
              </legend>
              <div className="space-y-2">
                {draft.attendees.map((a, i) => {
                  const set = (patch: Partial<MinutesAttendee>) => setDraft({ ...draft, attendees: draft.attendees.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
                  return (
                    <div key={i} className="grid grid-cols-[auto_1fr_auto] items-center gap-2 sm:grid-cols-[auto_1fr_1fr_auto]">
                      <input type="checkbox" checked={a.present !== false} onChange={(e) => set({ present: e.target.checked })} aria-label={t("portail.minutes.present")} title={t("portail.minutes.present")} />
                      <input className="input" placeholder={t("common.name")} value={a.name} onChange={(e) => set({ name: e.target.value })} aria-label={t("common.name")} />
                      <input className="input hidden sm:block" placeholder={t("portail.minutes.company")} value={a.company ?? ""} onChange={(e) => set({ company: e.target.value })} aria-label={t("portail.minutes.company")} />
                      <button type="button" className="btn-ghost h-10 w-10 px-0 text-bad" onClick={() => setDraft({ ...draft, attendees: draft.attendees.filter((_x, j) => j !== i) })} aria-label={t("common.remove")}>
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </fieldset>

            <fieldset>
              <legend className="mb-1.5 flex w-full items-center justify-between text-xs font-medium text-muted">
                {t("portail.minutes.decisions")}
                <button type="button" className="btn-ghost h-7 px-2 text-xs" onClick={() => setDraft({ ...draft, decisions: [...draft.decisions, { text: "" }] })}>
                  <Plus className="h-3.5 w-3.5" />
                  {t("common.add")}
                </button>
              </legend>
              <div className="space-y-2">
                {draft.decisions.map((d, i) => (
                  <div key={i} className="grid grid-cols-[1fr_auto] gap-2">
                    <input className="input" value={d.text} onChange={(e) => setDraft({ ...draft, decisions: draft.decisions.map((x, j) => (j === i ? { text: e.target.value } : x)) })} aria-label={t("portail.minutes.decisions")} />
                    <button type="button" className="btn-ghost h-10 w-10 px-0 text-bad" onClick={() => setDraft({ ...draft, decisions: draft.decisions.filter((_x, j) => j !== i) })} aria-label={t("common.remove")}>
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            </fieldset>

            <fieldset>
              <legend className="mb-1.5 flex w-full items-center justify-between text-xs font-medium text-muted">
                {t("portail.minutes.actions")}
                <button type="button" className="btn-ghost h-7 px-2 text-xs" onClick={() => setDraft({ ...draft, actions: [...draft.actions, { text: "" }] })}>
                  <Plus className="h-3.5 w-3.5" />
                  {t("common.add")}
                </button>
              </legend>
              <div className="space-y-2">
                {draft.actions.map((a, i) => {
                  const set = (patch: Partial<MinutesAction>) => setDraft({ ...draft, actions: draft.actions.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
                  return (
                    <div key={i} className="grid gap-2 rounded-xl border border-line/70 p-2 sm:grid-cols-[1fr_11rem_9.5rem_auto] sm:border-0 sm:p-0">
                      <input className="input" placeholder={t("portail.minutes.actionText")} value={a.text} onChange={(e) => set({ text: e.target.value })} aria-label={t("portail.minutes.actionText")} />
                      <select className="input" value={a.assignee_member_id ?? ""} onChange={(e) => set({ assignee_member_id: e.target.value || null })} aria-label={t("portail.minutes.assignee")}>
                        <option value="">{t("portail.minutes.company_self")}</option>
                        {active.map((m) => (
                          <option key={m.id} value={m.id}>
                            {nameOf.get(m.id)}
                          </option>
                        ))}
                      </select>
                      <input className="input" type="date" value={a.due_date ?? ""} onChange={(e) => set({ due_date: e.target.value || null })} aria-label={t("portail.minutes.dueDate")} />
                      <button type="button" className="btn-ghost h-10 w-10 px-0 text-bad" onClick={() => setDraft({ ...draft, actions: draft.actions.filter((_x, j) => j !== i) })} aria-label={t("common.remove")}>
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
              <p className="mt-1.5 text-xs text-faint">{t("portail.minutes.actionsHelp")}</p>
            </fieldset>

            <ErrorNote error={error} />
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" className="btn-outline" onClick={() => setDraft(null)}>
                {t("common.cancel")}
              </button>
              <button type="submit" className="btn-outline" disabled={busy}>
                {busy ? t("common.saving") : t("common.save")}
              </button>
              {draft.status !== "published" && (
                <button type="button" className="btn-accent" disabled={busy} onClick={() => void persist(draft, true)}>
                  <Send className="h-4 w-4" />
                  {t("portail.minutes.saveAndPublish")}
                </button>
              )}
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
