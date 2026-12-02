/** Journal de chantier (§ 7.1) : entrées datées (météo, présents, faits, photos), validées par un chef de chantier ou un administrateur. */
import { useMemo, useState } from "react";
import { Check, Pencil, Plus, Trash2, X } from "lucide-react";
import type { Lot, Project } from "@/domain/types";
import { useLots, useProjectMembers } from "@/app/api";
import { useOrg } from "@/app/org";
import { Badge, EmptyState, ErrorNote, Field, Modal, Spinner, type Tone } from "@/components/ui";
import { fmtDate, todayIso } from "@/lib/format";
import { t } from "@/i18n";
import { useAddPhoto, useDeleteJournalEntry, useJournal, usePhotos, useSaveJournalEntry, useSetJournalStatus } from "./api";
import { FilePicker, PhotoStrip, Segments } from "./parts";
import type { Attendee, JournalEntry, JournalStatus } from "./types";

const STATUS_TONE: Record<JournalStatus, Tone> = { draft: "neutral", submitted: "warn", validated: "ok", rejected: "bad" };
const WEATHER = ["sunny", "cloudy", "rain", "wind", "frost", "snow", "heat"];
const weatherLabel = (w: string) => (WEATHER.includes(w) ? t(`suivi.journal.weather.${w}`) : w);
type Filter = "all" | "submitted" | "validated";

export function JournalPanel({ project }: { project: Project }) {
  const { canEdit, profile } = useOrg();
  const journalQ = useJournal(project.id);
  const photosQ = usePhotos(project.id, ["journal_entry"]);
  const lotsQ = useLots(project.id);
  const setStatus = useSetJournalStatus(project.id);
  const remove = useDeleteJournalEntry(project.id);
  const [filter, setFilter] = useState<Filter>("all");
  const [editing, setEditing] = useState<{ entry: JournalEntry | null } | null>(null);

  const entries = useMemo(() => journalQ.data ?? [], [journalQ.data]);
  const photos = photosQ.data ?? [];
  const lots = lotsQ.data ?? [];
  const waiting = entries.filter((e) => e.status === "submitted").length;
  const list = filter === "all" ? entries : entries.filter((e) => e.status === filter);
  const byDay = useMemo(() => {
    const map = new Map<string, JournalEntry[]>();
    for (const e of list) map.set(e.entry_date, [...(map.get(e.entry_date) ?? []), e]);
    return [...map.entries()];
  }, [list]);

  if (journalQ.isLoading) return <Spinner label={t("common.loading")} />;
  if (journalQ.error) return <ErrorNote error={journalQ.error} />;

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Segments
          value={filter}
          onChange={setFilter}
          options={[
            { value: "all", label: t("common.all"), count: entries.length },
            { value: "submitted", label: t("suivi.journal.toValidate"), count: waiting },
            { value: "validated", label: t("suivi.journal.status.validated") },
          ]}
        />
        <button type="button" className="btn-primary ml-auto" onClick={() => setEditing({ entry: null })}>
          <Plus className="h-4 w-4" />
          {t("suivi.journal.new")}
        </button>
      </div>
      {(setStatus.error || remove.error) && (
        <div className="mb-3">
          <ErrorNote error={setStatus.error ?? remove.error} />
        </div>
      )}

      {entries.length === 0 ? (
        <EmptyState title={t("suivi.journal.emptyTitle")} body={t("suivi.journal.emptyBody")} />
      ) : byDay.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted">{t("suivi.journal.noneInFilter")}</p>
      ) : (
        <div className="space-y-5">
          {byDay.map(([day, own]) => (
            <section key={day}>
              <h3 className="eyebrow mb-2">{fmtDate(day)}</h3>
              <ul className="space-y-3">
                {own.map((e) => {
                  const mine = e.author_id === profile?.id;
                  const open = e.status !== "validated";
                  return (
                    <li key={e.id} className="card p-4">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                        <span className="font-medium text-fg">{e.author_name || "—"}</span>
                        {e.weather && <span>· {weatherLabel(e.weather)}</span>}
                        {e.lot_id && <span>· {lots.find((l) => l.id === e.lot_id)?.name}</span>}
                        <Badge tone={STATUS_TONE[e.status]} className="ml-auto">
                          {t(`suivi.journal.status.${e.status}`)}
                        </Badge>
                      </div>
                      <p className="mt-2 whitespace-pre-line text-sm">{e.body}</p>
                      {e.attendees?.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {e.attendees.map((a, i) => (
                            <span key={i} className="rounded-full bg-surface-2 px-2 py-0.5 text-xs text-muted">
                              {a.name}
                              {a.company && <span className="text-faint"> · {a.company}</span>}
                            </span>
                          ))}
                        </div>
                      )}
                      <div className="mt-3">
                        <PhotoStrip project={project} photos={photos.filter((p) => p.ref_id === e.id)} refType="journal_entry" refId={e.id} canAdd={open && (canEdit || mine)} small />
                      </div>
                      {(canEdit || (mine && open)) && (
                        <div className="mt-3 flex flex-wrap gap-1.5 border-t border-line/60 pt-3">
                          {canEdit && e.status !== "validated" && (
                            <button type="button" className="btn-outline h-8 px-2.5 text-xs" disabled={setStatus.isPending} onClick={() => setStatus.mutate({ id: e.id, status: "validated" })}>
                              <Check className="h-3.5 w-3.5" />
                              {t("suivi.journal.validate")}
                            </button>
                          )}
                          {canEdit && e.status === "submitted" && (
                            <button type="button" className="btn-outline h-8 px-2.5 text-xs" disabled={setStatus.isPending} onClick={() => setStatus.mutate({ id: e.id, status: "rejected" })}>
                              <X className="h-3.5 w-3.5" />
                              {t("suivi.journal.reject")}
                            </button>
                          )}
                          {canEdit && e.status === "validated" && (
                            <button type="button" className="btn-ghost h-8 px-2.5 text-xs" disabled={setStatus.isPending} onClick={() => setStatus.mutate({ id: e.id, status: "submitted" })}>
                              {t("suivi.journal.unvalidate")}
                            </button>
                          )}
                          {open && (
                            <button type="button" className="btn-ghost h-8 px-2.5 text-xs" onClick={() => setEditing({ entry: e })}>
                              <Pencil className="h-3.5 w-3.5" />
                              {t("common.edit")}
                            </button>
                          )}
                          {canEdit && open && (
                            <button type="button" className="btn-ghost ml-auto h-8 px-2.5 text-xs text-bad" disabled={remove.isPending} onClick={() => remove.mutate(e.id)}>
                              <Trash2 className="h-3.5 w-3.5" />
                              {t("common.delete")}
                            </button>
                          )}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
      {editing && <EntryForm project={project} entry={editing.entry} lots={lots} onClose={() => setEditing(null)} />}
    </div>
  );
}

function EntryForm({ project, entry, lots, onClose }: { project: Project; entry: JournalEntry | null; lots: Lot[]; onClose: () => void }) {
  const { profile, org } = useOrg();
  const save = useSaveJournalEntry(project.id);
  const addPhoto = useAddPhoto(project);
  const membersQ = useProjectMembers(project.id);
  const [date, setDate] = useState(entry?.entry_date ?? todayIso());
  const [weather, setWeather] = useState(entry?.weather ?? "");
  const [body, setBody] = useState(entry?.body ?? "");
  const [lotId, setLotId] = useState(entry?.lot_id ?? "");
  const [attendees, setAttendees] = useState<Attendee[]>(entry?.attendees ?? []);
  const [name, setName] = useState("");
  const [company, setCompany] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  /** Entreprises proposées : la nôtre et les intervenants du chantier */
  const companies = [org?.short_name || org?.name || "", ...(membersQ.data ?? []).filter((m) => m.status !== "removed" && m.role !== "client").map((m) => m.display_name)].filter(Boolean);

  const addAttendee = () => {
    if (!name.trim()) return;
    setAttendees([...attendees, { name: name.trim(), company: company.trim() }]);
    setName("");
  };
  const submit = async () => {
    setBusy(true);
    try {
      const pending = name.trim() ? [...attendees, { name: name.trim(), company: company.trim() }] : attendees;
      const saved = await save.mutateAsync({
        id: entry?.id,
        entry_date: date,
        weather,
        body: body.trim(),
        lot_id: lotId || null,
        attendees: pending,
        ...(entry ? (entry.status === "rejected" ? { status: "submitted" as const } : {}) : { status: "submitted" as const, author_name: profile?.full_name || profile?.email || "" }),
      });
      // Sans lot : une photo du journal reste interne (une photo rattachée à un lot est montrée au sous-traitant du lot).
      for (const file of files) await addPhoto.mutateAsync({ file, refType: "journal_entry", refId: saved.id });
      onClose();
    } catch {
      // l'erreur est affichée sous le formulaire
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      wide
      title={entry ? t("suivi.journal.edit") : t("suivi.journal.new")}
      footer={
        <>
          <button type="button" className="btn-outline" onClick={onClose}>
            {t("common.cancel")}
          </button>
          <button type="button" className="btn-primary" disabled={!body.trim() || !date || busy} onClick={() => void submit()}>
            {t("common.save")}
          </button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label={t("common.date")}>
          <input type="date" className="input" value={date} max={todayIso()} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label={t("suivi.journal.weatherLabel")}>
          <select className="input" value={weather} onChange={(e) => setWeather(e.target.value)}>
            <option value="">—</option>
            {WEATHER.map((w) => (
              <option key={w} value={w}>
                {t(`suivi.journal.weather.${w}`)}
              </option>
            ))}
            {weather && !WEATHER.includes(weather) && <option value={weather}>{weather}</option>}
          </select>
        </Field>
        <Field label={t("suivi.reserves.lot")}>
          <select className="input" value={lotId} onChange={(e) => setLotId(e.target.value)}>
            <option value="">{t("suivi.journal.allLots")}</option>
            {lots.map((l) => (
              <option key={l.id} value={l.id}>
                {[l.code, l.name].filter(Boolean).join(" · ")}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t("suivi.journal.body")} className="sm:col-span-3" hint={t("suivi.journal.bodyHint")}>
          <textarea className="input h-32 py-2" value={body} onChange={(e) => setBody(e.target.value)} autoFocus={!entry} />
        </Field>
        <div className="sm:col-span-3">
          <div className="mb-1.5 text-xs font-medium text-muted">{t("suivi.journal.attendees")}</div>
          <div className="mb-2 flex flex-wrap gap-1.5">
            {attendees.map((a, i) => (
              <span key={i} className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2 py-0.5 text-xs">
                {a.name}
                {a.company && <span className="text-faint">· {a.company}</span>}
                <button type="button" onClick={() => setAttendees(attendees.filter((_, j) => j !== i))} aria-label={t("common.remove")}>
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <input className="input min-w-0 flex-1 basis-32" value={name} onChange={(e) => setName(e.target.value)} placeholder={t("suivi.journal.attendeeName")} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addAttendee())} />
            <input className="input min-w-0 flex-1 basis-32" value={company} onChange={(e) => setCompany(e.target.value)} placeholder={t("suivi.journal.attendeeCompany")} list="suivi-companies" />
            <datalist id="suivi-companies">
              {companies.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
            <button type="button" className="btn-outline" onClick={addAttendee} disabled={!name.trim()}>
              {t("common.add")}
            </button>
          </div>
        </div>
        {!entry && (
          <div className="sm:col-span-3">
            <div className="mb-1.5 text-xs font-medium text-muted">{t("suivi.photos.label")}</div>
            <FilePicker files={files} onChange={setFiles} />
            <p className="mt-1 text-xs text-faint">{t("suivi.photos.hint")}</p>
          </div>
        )}
      </div>
      {(save.error || addPhoto.error) && (
        <div className="mt-4">
          <ErrorNote error={save.error ?? addPhoto.error} />
        </div>
      )}
    </Modal>
  );
}
