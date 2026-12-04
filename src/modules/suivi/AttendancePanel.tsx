/**
 * Présences sur le chantier (§ 5.5) : pointages par le QR code affiché sur place et saisies du bureau.
 * Feuille du jour, historique filtrable (période, entreprise, personne), correction d'une entrée (tracée), export CSV.
 */
import { useMemo, useState } from "react";
import { Download, LogOut, Pencil, Plus, QrCode, Trash2 } from "lucide-react";
import { itemTitle, type Project } from "@/domain/types";
import { useItems, useOrgUsers, usePartners } from "@/app/api";
import { useCurrentOrg, useOrg } from "@/app/org";
import { Badge, EmptyState, ErrorNote, Field, Modal, Spinner, Stat } from "@/components/ui";
import { fmtDate, fmtNum, todayIso } from "@/lib/format";
import { t } from "@/i18n";
import { useAttendance, useDeleteAttendance, useSaveAttendance } from "./api";
import { AttendanceQr } from "./AttendanceQr";
import { billableItems, hoursBetween } from "./calc";
import type { Attendance } from "./types";

const localDay = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const hhmm = (iso: string) => {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};
const localTime = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "—");
const toIso = (day: string, time: string) => new Date(`${day}T${time}:00`).toISOString();
const nowTime = () => hhmm(new Date().toISOString());
const daysAgo = (n: number) => localDay(new Date(Date.now() - n * 86_400_000).toISOString());

/** Au-delà, le pointage est signalé comme fait loin du chantier. */
const FAR_M = 300;
/** Une arrivée sans départ depuis plus longtemps n'est plus « sur place » : le départ a été oublié. */
const STALE_MS = 16 * 3600 * 1000;
const fmtDistance = (m: number) => (m < 1000 ? t("suivi.attendance.meters", { n: fmtNum(m) }) : t("suivi.attendance.kilometers", { n: fmtNum(m / 1000, 1) }));

const PERIODS = ["today", "d7", "d30", "all"] as const;
type Period = (typeof PERIODS)[number];

const csvCell = (v: unknown) => {
  const s = String(v ?? "");
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
function download(name: string, content: string) {
  const a = document.createElement("a");
  // BOM : Excel lit le fichier en UTF-8 (accents).
  a.href = URL.createObjectURL(new Blob(["﻿", content], { type: "text/csv;charset=utf-8" }));
  a.download = name;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

export function AttendancePanel({ project }: { project: Project }) {
  const org = useCurrentOrg();
  const { canEdit } = useOrg();
  const attendanceQ = useAttendance(project.id);
  const partnersQ = usePartners(org.id);
  const itemsQ = useItems(project.id);
  const save = useSaveAttendance(project.id);
  const remove = useDeleteAttendance(project.id);
  const [form, setForm] = useState<{ entry: Attendance | null } | null>(null);
  const [qr, setQr] = useState(false);
  const [period, setPeriod] = useState<Period>("d30");
  const [company, setCompany] = useState("");
  const [search, setSearch] = useState("");
  const today = todayIso();

  const rows = useMemo(() => attendanceQ.data ?? [], [attendanceQ.data]);
  const partners = useMemo(() => partnersQ.data ?? [], [partnersQ.data]);
  const orgName = org.short_name || org.name;
  const companyOf = useMemo(
    () => (a: Attendance) => (a.partner_id ? (partners.find((p) => p.id === a.partner_id)?.name ?? "") : a.company_name || (a.method === "qr" && !a.user_id ? t("suivi.attendance.noCompany") : orgName)),
    [partners, orgName],
  );
  const companies = useMemo(() => [...new Set(rows.map(companyOf))].filter(Boolean).sort((a, b) => a.localeCompare(b)), [rows, companyOf]);
  const list = useMemo(() => {
    const from = period === "all" ? "" : period === "today" ? today : daysAgo(period === "d7" ? 7 : 30);
    const q = search.trim().toLowerCase();
    return rows.filter((a) => (!from || localDay(a.check_in) >= from) && (!company || companyOf(a) === company) && (!q || a.worker_name.toLowerCase().includes(q)));
  }, [rows, period, company, search, today, companyOf]);
  const byDay = useMemo(() => {
    const map = new Map<string, Attendance[]>();
    for (const a of list) map.set(localDay(a.check_in), [...(map.get(localDay(a.check_in)) ?? []), a]);
    return [...map.entries()];
  }, [list]);

  if (attendanceQ.isLoading) return <Spinner label={t("common.loading")} />;
  if (attendanceQ.error) return <ErrorNote error={attendanceQ.error} />;
  const stale = (a: Attendance) => !a.check_out && Date.now() - new Date(a.check_in).getTime() > STALE_MS;
  const present = rows.filter((a) => !a.check_out && !stale(a)).length;
  const todayHours = rows.filter((a) => localDay(a.check_in) === today).reduce((s, a) => s + hoursBetween(a.check_in, a.check_out), 0);
  const weekAgo = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const weekHours = rows.filter((a) => a.check_in >= weekAgo).reduce((s, a) => s + hoursBetween(a.check_in, a.check_out), 0);
  const itemLabel = (id: string | null) => {
    const i = (itemsQ.data ?? []).find((x) => x.id === id);
    return i ? [i.code, itemTitle(i)].filter(Boolean).join(" ") : "";
  };

  const exportCsv = () => {
    const head = [
      t("suivi.attendance.csv.date"),
      t("suivi.attendance.csv.worker"),
      t("suivi.attendance.csv.company"),
      t("suivi.attendance.csv.arrival"),
      t("suivi.attendance.csv.departure"),
      t("suivi.attendance.csv.hours"),
      t("suivi.attendance.csv.method"),
      t("suivi.attendance.csv.offline"),
      t("suivi.attendance.csv.distanceIn"),
      t("suivi.attendance.csv.distanceOut"),
      t("suivi.attendance.csv.item"),
      t("suivi.attendance.csv.note"),
    ];
    const lines = list
      .slice()
      .sort((a, b) => a.check_in.localeCompare(b.check_in))
      .map((a) => [
        localDay(a.check_in),
        a.worker_name,
        companyOf(a),
        hhmm(a.check_in),
        a.check_out ? hhmm(a.check_out) : "",
        a.check_out ? String(hoursBetween(a.check_in, a.check_out)).replace(".", ",") : "",
        t(`suivi.attendance.method.${a.method}`),
        a.offline ? t("common.yes") : t("common.no"),
        a.distance_m ?? "",
        a.out_distance_m ?? "",
        itemLabel(a.item_id),
        a.note,
      ]);
    download(`presences-${project.code || project.name}-${today}.csv`.replace(/[^\w.-]+/g, "-"), [head, ...lines].map((l) => l.map(csvCell).join(";")).join("\r\n"));
  };

  return (
    <div>
      <div className="mb-5 grid grid-cols-3 gap-3">
        <Stat label={t("suivi.attendance.present")} value={present} />
        <Stat label={t("suivi.attendance.todayHours")} value={fmtNum(todayHours, 1)} />
        <Stat label={t("suivi.attendance.weekHours")} value={fmtNum(weekHours, 1)} />
      </div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <p className="min-w-0 flex-1 basis-60 text-xs text-muted">{t("suivi.attendance.intro")}</p>
        {canEdit && (
          <button type="button" className="btn-outline" onClick={() => setQr(true)}>
            <QrCode className="h-4 w-4" />
            {t("suivi.attendance.qr.open")}
          </button>
        )}
        <button type="button" className="btn-outline" disabled={list.length === 0} onClick={exportCsv}>
          <Download className="h-4 w-4" />
          {t("suivi.attendance.export")}
        </button>
        {canEdit && (
          <button type="button" className="btn-primary" onClick={() => setForm({ entry: null })}>
            <Plus className="h-4 w-4" />
            {t("suivi.attendance.checkIn")}
          </button>
        )}
      </div>
      {rows.length > 0 && (
        <div className="mb-4 grid gap-2 sm:grid-cols-3">
          <select className="input" value={period} onChange={(e) => setPeriod(e.target.value as Period)} aria-label={t("suivi.attendance.period.label")}>
            {PERIODS.map((p) => (
              <option key={p} value={p}>
                {t(`suivi.attendance.period.${p}`)}
              </option>
            ))}
          </select>
          <select className="input" value={company} onChange={(e) => setCompany(e.target.value)} aria-label={t("suivi.attendance.company")}>
            <option value="">{t("suivi.attendance.allCompanies")}</option>
            {companies.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <input className="input" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t("suivi.attendance.searchWorker")} aria-label={t("suivi.attendance.searchWorker")} />
        </div>
      )}
      {(save.error || remove.error) && (
        <div className="mb-3">
          <ErrorNote error={save.error ?? remove.error} />
        </div>
      )}
      {rows.length === 0 ? (
        <EmptyState title={t("suivi.attendance.emptyTitle")} body={t("suivi.attendance.emptyBody")} />
      ) : byDay.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted">{t("suivi.attendance.noneInFilter")}</p>
      ) : (
        <div className="space-y-5">
          {byDay.map(([day, own]) => (
            <section key={day}>
              <h3 className="eyebrow mb-2 flex items-center justify-between">
                <span>{day === today ? t("suivi.attendance.todaySheet", { date: fmtDate(day) }) : fmtDate(day)}</span>
                <span className="num">
                  {t("suivi.attendance.dayTotal", {
                    people: new Set(own.map((a) => a.user_id ?? `${a.worker_name}|${companyOf(a)}`)).size,
                    hours: fmtNum(own.reduce((s, a) => s + hoursBetween(a.check_in, a.check_out), 0), 1),
                  })}
                </span>
              </h3>
              <ul className="card divide-y divide-line/60">
                {own.map((a) => (
                  <li key={a.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 text-sm">
                    <div className="min-w-0 flex-1 basis-40">
                      <div className="truncate font-medium">{a.worker_name || "—"}</div>
                      <div className="truncate text-xs text-muted">
                        {companyOf(a)}
                        {a.item_id && ` · ${itemLabel(a.item_id)}`}
                        {a.note && ` · ${a.note}`}
                      </div>
                      {(a.method === "qr" || a.offline || a.distance_m != null || (a.out_distance_m ?? 0) > FAR_M) && (
                        <div className="mt-1 flex flex-wrap gap-1">
                          {a.method === "qr" && <Badge tone="info">{t("suivi.attendance.method.qr")}</Badge>}
                          {a.offline && <Badge>{t("suivi.attendance.offline")}</Badge>}
                          {a.distance_m != null && <Badge tone={a.distance_m > FAR_M ? "warn" : "neutral"}>{t("suivi.attendance.distanceIn", { d: fmtDistance(a.distance_m) })}</Badge>}
                          {a.out_distance_m != null && a.out_distance_m > FAR_M && <Badge tone="warn">{t("suivi.attendance.distanceOut", { d: fmtDistance(a.out_distance_m) })}</Badge>}
                        </div>
                      )}
                    </div>
                    <span className="num text-muted">
                      {localTime(a.check_in)} – {localTime(a.check_out)}
                    </span>
                    {a.check_out ? (
                      <span className="num w-14 text-right font-medium">{t("suivi.attendance.hours", { n: fmtNum(hoursBetween(a.check_in, a.check_out), 1) })}</span>
                    ) : stale(a) ? (
                      <Badge tone="warn">{t("suivi.attendance.noCheckOut")}</Badge>
                    ) : (
                      <Badge tone="ok">{t("suivi.attendance.onSite")}</Badge>
                    )}
                    {canEdit && !a.check_out && !stale(a) && (
                      <button type="button" className="btn-outline h-8 px-2.5 text-xs" disabled={save.isPending} onClick={() => save.mutate({ id: a.id, check_in: a.check_in, check_out: new Date().toISOString() })}>
                        <LogOut className="h-3.5 w-3.5" />
                        {t("suivi.attendance.checkOut")}
                      </button>
                    )}
                    {canEdit && (
                      <button type="button" className="btn-ghost h-8 w-8 px-0" onClick={() => setForm({ entry: a })} aria-label={t("suivi.attendance.correct")} title={t("suivi.attendance.correct")}>
                        <Pencil className="h-4 w-4" />
                      </button>
                    )}
                    {canEdit && (
                      <button
                        type="button"
                        className="btn-ghost h-8 w-8 px-0"
                        disabled={remove.isPending}
                        onClick={() => window.confirm(t("suivi.attendance.confirmDelete", { name: a.worker_name || "—" })) && remove.mutate(a.id)}
                        aria-label={t("common.delete")}
                      >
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
      {form && <EntryForm project={project} entry={form.entry} onClose={() => setForm(null)} />}
      {qr && <AttendanceQr project={project} onClose={() => setQr(false)} />}
    </div>
  );
}

type Who = "team" | "partner" | "other";

/** Saisie d'une présence par le bureau, ou correction d'un pointage (la correction laisse une trace dans le journal d'audit). */
function EntryForm({ project, entry, onClose }: { project: Project; entry: Attendance | null; onClose: () => void }) {
  const org = useCurrentOrg();
  const save = useSaveAttendance(project.id);
  const usersQ = useOrgUsers(org.id);
  const partnersQ = usePartners(org.id);
  const itemsQ = useItems(project.id);
  const [who, setWho] = useState<Who>(entry ? (entry.partner_id ? "partner" : entry.company_name ? "other" : "team") : "team");
  const [userId, setUserId] = useState(entry?.user_id ?? "");
  const [partnerId, setPartnerId] = useState(entry?.partner_id ?? "");
  const [companyName, setCompanyName] = useState(entry?.company_name ?? "");
  const [name, setName] = useState(entry?.worker_name ?? "");
  const [day, setDay] = useState(entry ? localDay(entry.check_in) : todayIso());
  const [timeIn, setTimeIn] = useState(entry ? hhmm(entry.check_in) : nowTime());
  // Un départ après minuit (travail de nuit) garde son jour tant que la date d'arrivée n'est pas changée.
  const [dayOut, setDayOut] = useState(entry?.check_out ? localDay(entry.check_out) : "");
  const [timeOut, setTimeOut] = useState(entry?.check_out ? hhmm(entry.check_out) : "");
  const [itemId, setItemId] = useState(entry?.item_id ?? "");
  const [note, setNote] = useState(entry?.note ?? "");
  const users = (usersQ.data ?? []).filter((u) => u.active || u.user_id === entry?.user_id);
  const subcontractors = (partnersQ.data ?? []).filter((p) => (p.kind === "subcontractor" && p.status !== "archived") || p.id === entry?.partner_id);
  const user = users.find((u) => u.user_id === userId);
  // Un compte hors de l'équipe (intervenant du chantier qui a pointé par QR) garde son identité : seul le nom affiché se corrige.
  const foreignUser = !!entry?.user_id && !usersQ.isLoading && !(usersQ.data ?? []).some((u) => u.user_id === entry.user_id);
  const nextUserId = foreignUser ? entry!.user_id : who === "team" ? userId || null : null;
  const workerName = who === "team" && user ? user.profile?.full_name || user.profile?.email || name.trim() : name.trim();
  const checkIn = day && timeIn ? toIso(day, timeIn) : "";
  const checkOut = timeOut ? toIso(dayOut || day, timeOut) : null;
  const valid = !!checkIn && !!workerName && (who !== "partner" || !!partnerId) && (who !== "other" || !!companyName.trim()) && (!checkOut || checkOut > checkIn);

  const submit = () =>
    save.mutate(
      {
        id: entry?.id,
        user_id: nextUserId,
        partner_id: who === "partner" ? partnerId : null,
        company_name: who === "other" ? companyName.trim() : "",
        worker_name: workerName,
        item_id: itemId || null,
        check_in: checkIn,
        check_out: checkOut,
        // Coût horaire figé au pointage pour la main-d'œuvre propre (lu seulement si le rôle y a droit) :
        // une correction ne le change que si la personne change.
        ...(entry && entry.user_id === nextUserId ? {} : { hourly_cost: who === "team" ? (user?.hourly_cost ?? null) : null }),
        note: note.trim(),
      },
      { onSuccess: onClose },
    );

  return (
    <Modal
      open
      onClose={onClose}
      title={entry ? t("suivi.attendance.correctTitle") : t("suivi.attendance.checkIn")}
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
        {entry && <p className="text-xs text-muted sm:col-span-2">{t("suivi.attendance.correctHint")}</p>}
        <Field label={t("suivi.attendance.who")} className="sm:col-span-2">
          <select className="input" value={who} onChange={(e) => setWho(e.target.value as Who)}>
            <option value="team">{t("suivi.attendance.team")}</option>
            <option value="partner">{t("suivi.attendance.partnerWorker")}</option>
            <option value="other">{t("suivi.attendance.otherCompany")}</option>
          </select>
        </Field>
        {who === "team" && !foreignUser && (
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
        )}
        {who === "partner" && (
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
        )}
        {who === "other" && (
          <Field label={t("suivi.attendance.company")}>
            <input className="input" value={companyName} maxLength={80} onChange={(e) => setCompanyName(e.target.value)} />
          </Field>
        )}
        {!(who === "team" && user) && (
          <Field label={t("common.name")}>
            <input className="input" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
          </Field>
        )}
        <Field label={t("common.date")} className="sm:col-span-2">
          <input
            type="date"
            className="input"
            value={day}
            max={todayIso()}
            onChange={(e) => {
              setDay(e.target.value);
              setDayOut("");
            }}
          />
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
                {[i.code, itemTitle(i)].filter(Boolean).join(" ")}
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
