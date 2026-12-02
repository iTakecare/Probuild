/** Présences sur le chantier : arrivées et départs saisis à la main par l'équipe (le pointage par QR code n'est pas encore en place). */
import { useMemo, useState } from "react";
import { LogOut, Plus, Trash2 } from "lucide-react";
import type { Project } from "@/domain/types";
import { useItems, useOrgUsers, usePartners } from "@/app/api";
import { useCurrentOrg, useOrg } from "@/app/org";
import { Badge, EmptyState, ErrorNote, Field, Modal, Spinner, Stat } from "@/components/ui";
import { fmtDate, fmtNum, todayIso } from "@/lib/format";
import { t } from "@/i18n";
import { useAttendance, useDeleteAttendance, useSaveAttendance } from "./api";
import { billableItems, hoursBetween } from "./calc";
import type { Attendance } from "./types";

const localDay = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const localTime = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "—");
const toIso = (day: string, time: string) => new Date(`${day}T${time}:00`).toISOString();
const nowTime = () => {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

export function AttendancePanel({ project }: { project: Project }) {
  const org = useCurrentOrg();
  const { canEdit } = useOrg();
  const attendanceQ = useAttendance(project.id);
  const partnersQ = usePartners(org.id);
  const save = useSaveAttendance(project.id);
  const remove = useDeleteAttendance(project.id);
  const [adding, setAdding] = useState(false);
  const today = todayIso();

  const rows = useMemo(() => attendanceQ.data ?? [], [attendanceQ.data]);
  const byDay = useMemo(() => {
    const map = new Map<string, Attendance[]>();
    for (const a of rows) map.set(localDay(a.check_in), [...(map.get(localDay(a.check_in)) ?? []), a]);
    return [...map.entries()];
  }, [rows]);
  if (attendanceQ.isLoading) return <Spinner label={t("common.loading")} />;
  if (attendanceQ.error) return <ErrorNote error={attendanceQ.error} />;
  const partnerName = (id: string | null) => (partnersQ.data ?? []).find((p) => p.id === id)?.name ?? "";
  const present = rows.filter((a) => !a.check_out && localDay(a.check_in) === today).length;
  const todayHours = rows.filter((a) => localDay(a.check_in) === today).reduce((s, a) => s + hoursBetween(a.check_in, a.check_out), 0);
  const weekAgo = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const weekHours = rows.filter((a) => a.check_in >= weekAgo).reduce((s, a) => s + hoursBetween(a.check_in, a.check_out), 0);

  return (
    <div>
      <div className="mb-5 grid grid-cols-3 gap-3">
        <Stat label={t("suivi.attendance.present")} value={present} />
        <Stat label={t("suivi.attendance.todayHours")} value={fmtNum(todayHours, 1)} />
        <Stat label={t("suivi.attendance.weekHours")} value={fmtNum(weekHours, 1)} />
      </div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <p className="min-w-0 flex-1 text-xs text-muted">{t("suivi.attendance.intro")}</p>
        {canEdit && (
          <button type="button" className="btn-primary" onClick={() => setAdding(true)}>
            <Plus className="h-4 w-4" />
            {t("suivi.attendance.checkIn")}
          </button>
        )}
      </div>
      {(save.error || remove.error) && (
        <div className="mb-3">
          <ErrorNote error={save.error ?? remove.error} />
        </div>
      )}
      {rows.length === 0 ? (
        <EmptyState title={t("suivi.attendance.emptyTitle")} body={t("suivi.attendance.emptyBody")} />
      ) : (
        <div className="space-y-5">
          {byDay.map(([day, own]) => (
            <section key={day}>
              <h3 className="eyebrow mb-2 flex items-center justify-between">
                <span>{fmtDate(day)}</span>
                <span className="num">{t("suivi.attendance.dayTotal", { people: own.length, hours: fmtNum(own.reduce((s, a) => s + hoursBetween(a.check_in, a.check_out), 0), 1) })}</span>
              </h3>
              <ul className="card divide-y divide-line/60">
                {own.map((a) => (
                  <li key={a.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 text-sm">
                    <div className="min-w-0 flex-1 basis-40">
                      <div className="truncate font-medium">{a.worker_name || "—"}</div>
                      <div className="truncate text-xs text-muted">{a.partner_id ? partnerName(a.partner_id) : org.short_name || org.name}{a.note && ` · ${a.note}`}</div>
                    </div>
                    <span className="num text-muted">
                      {localTime(a.check_in)} – {localTime(a.check_out)}
                    </span>
                    {a.check_out ? <span className="num w-14 text-right font-medium">{t("suivi.attendance.hours", { n: fmtNum(hoursBetween(a.check_in, a.check_out), 1) })}</span> : <Badge tone="ok">{t("suivi.attendance.onSite")}</Badge>}
                    {canEdit && !a.check_out && (
                      <button type="button" className="btn-outline h-8 px-2.5 text-xs" disabled={save.isPending} onClick={() => save.mutate({ id: a.id, check_in: a.check_in, check_out: new Date().toISOString() })}>
                        <LogOut className="h-3.5 w-3.5" />
                        {t("suivi.attendance.checkOut")}
                      </button>
                    )}
                    {canEdit && (
                      <button type="button" className="btn-ghost h-8 w-8 px-0" disabled={remove.isPending} onClick={() => remove.mutate(a.id)} aria-label={t("common.delete")}>
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
      {adding && <CheckInForm project={project} onClose={() => setAdding(false)} />}
    </div>
  );
}

function CheckInForm({ project, onClose }: { project: Project; onClose: () => void }) {
  const org = useCurrentOrg();
  const save = useSaveAttendance(project.id);
  const usersQ = useOrgUsers(org.id);
  const partnersQ = usePartners(org.id);
  const itemsQ = useItems(project.id);
  const [who, setWho] = useState<"team" | "partner">("team");
  const [userId, setUserId] = useState("");
  const [partnerId, setPartnerId] = useState("");
  const [name, setName] = useState("");
  const [day, setDay] = useState(todayIso());
  const [timeIn, setTimeIn] = useState(nowTime());
  const [timeOut, setTimeOut] = useState("");
  const [itemId, setItemId] = useState("");
  const [note, setNote] = useState("");
  const users = (usersQ.data ?? []).filter((u) => u.active);
  const subcontractors = (partnersQ.data ?? []).filter((p) => p.kind === "subcontractor" && p.status !== "archived");
  const user = users.find((u) => u.user_id === userId);
  const workerName = who === "team" ? (user?.profile?.full_name || user?.profile?.email || name.trim()) : name.trim();
  const valid = !!day && !!timeIn && !!workerName && (who === "team" || !!partnerId) && (!timeOut || timeOut > timeIn);

  const submit = () =>
    save.mutate(
      {
        user_id: who === "team" ? userId || null : null,
        partner_id: who === "partner" ? partnerId : null,
        worker_name: workerName,
        item_id: itemId || null,
        check_in: toIso(day, timeIn),
        check_out: timeOut ? toIso(day, timeOut) : null,
        // Coût horaire figé au pointage pour la main-d'œuvre propre (lu seulement si le rôle y a droit).
        hourly_cost: who === "team" ? (user?.hourly_cost ?? null) : null,
        note: note.trim(),
      },
      { onSuccess: onClose },
    );

  return (
    <Modal
      open
      onClose={onClose}
      title={t("suivi.attendance.checkIn")}
      footer={
        <>
          <button type="button" className="btn-outline" onClick={onClose}>
            {t("common.cancel")}
          </button>
          <button type="button" className="btn-primary" disabled={!valid || save.isPending} onClick={submit}>
            {t("common.save")}
          </button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("suivi.attendance.who")} className="sm:col-span-2">
          <select className="input" value={who} onChange={(e) => setWho(e.target.value as "team" | "partner")}>
            <option value="team">{t("suivi.attendance.team")}</option>
            <option value="partner">{t("suivi.attendance.partnerWorker")}</option>
          </select>
        </Field>
        {who === "team" ? (
          <>
            <Field label={t("suivi.attendance.member")}>
              <select className="input" value={userId} onChange={(e) => setUserId(e.target.value)}>
                <option value="">{t("suivi.attendance.other")}</option>
                {users.map((u) => (
                  <option key={u.user_id} value={u.user_id}>
                    {u.profile?.full_name || u.profile?.email || u.user_id}
                  </option>
                ))}
              </select>
            </Field>
            {!userId && (
              <Field label={t("common.name")}>
                <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
              </Field>
            )}
          </>
        ) : (
          <>
            <Field label={t("suivi.attendance.company")}>
              <select className="input" value={partnerId} onChange={(e) => setPartnerId(e.target.value)}>
                <option value="">—</option>
                {subcontractors.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t("common.name")}>
              <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
          </>
        )}
        <Field label={t("common.date")} className="sm:col-span-2">
          <input type="date" className="input" value={day} max={todayIso()} onChange={(e) => setDay(e.target.value)} />
        </Field>
        <Field label={t("suivi.attendance.arrival")}>
          <input type="time" className="input" value={timeIn} onChange={(e) => setTimeIn(e.target.value)} />
        </Field>
        <Field label={t("suivi.attendance.departure")} hint={t("suivi.attendance.departureHint")}>
          <input type="time" className="input" value={timeOut} onChange={(e) => setTimeOut(e.target.value)} />
        </Field>
        <Field label={t("suivi.attendance.item")} className="sm:col-span-2">
          <select className="input" value={itemId} onChange={(e) => setItemId(e.target.value)}>
            <option value="">{t("common.none")}</option>
            {billableItems(itemsQ.data ?? []).map((i) => (
              <option key={i.id} value={i.id}>
                {[i.code, i.label].filter(Boolean).join(" ")}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t("common.notes")} className="sm:col-span-2">
          <input className="input" value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </div>
      {save.error && (
        <div className="mt-4">
          <ErrorNote error={save.error} />
        </div>
      )}
    </Modal>
  );
}
