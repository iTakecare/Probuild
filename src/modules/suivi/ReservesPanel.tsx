/** Réserves (§ 7.3) : constatée avec photo, assignée avec un délai, corrigée avec une preuve, puis levée par l'entreprise. */
import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Plus } from "lucide-react";
import type { Lot, Partner, Project, ProjectMember } from "@/domain/types";
import { useLots, usePartners, useProjectMembers } from "@/app/api";
import { useCurrentOrg, useOrg } from "@/app/org";
import { Badge, EmptyState, ErrorNote, Field, Modal, Spinner, type Tone } from "@/components/ui";
import { fmtDate, fmtDateTime, todayIso } from "@/lib/format";
import { t } from "@/i18n";
import { useAddPhoto, usePhotos, useReserveStep, useReserves, useSaveReserve } from "./api";
import { reserveOverdue } from "./calc";
import { FilePicker, PhotoStrip, Segments } from "./parts";
import type { Photo, Reserve, ReserveStatus, Severity } from "./types";

export const RESERVE_TONE: Record<ReserveStatus, Tone> = { open: "warn", assigned: "info", fixed: "accent", lifted: "ok", rejected: "bad", cancelled: "neutral" };
export const SEVERITY_TONE: Record<Severity, Tone> = { minor: "neutral", normal: "warn", blocking: "bad" };
const SEVERITIES: Severity[] = ["minor", "normal", "blocking"];
type Filter = "todo" | "fixed" | "lifted" | "all";

export function ReservesPanel({ project }: { project: Project }) {
  const org = useCurrentOrg();
  const { canEdit } = useOrg();
  const today = todayIso();
  const reservesQ = useReserves(project.id);
  const photosQ = usePhotos(project.id, ["reserve", "reserve_fix"]);
  const lotsQ = useLots(project.id);
  const partnersQ = usePartners(org.id);
  const membersQ = useProjectMembers(project.id);
  const [filter, setFilter] = useState<Filter>("todo");
  const [creating, setCreating] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);

  const reserves = useMemo(() => reservesQ.data ?? [], [reservesQ.data]);
  const photos = photosQ.data ?? [];
  const partners = partnersQ.data ?? [];
  const lots = lotsQ.data ?? [];
  const groups: Record<Filter, Reserve[]> = useMemo(
    () => ({
      todo: reserves.filter((r) => r.status === "open" || r.status === "assigned"),
      fixed: reserves.filter((r) => r.status === "fixed"),
      lifted: reserves.filter((r) => r.status === "lifted"),
      all: reserves,
    }),
    [reserves],
  );

  if (reservesQ.isLoading) return <Spinner label={t("common.loading")} />;
  if (reservesQ.error) return <ErrorNote error={reservesQ.error} />;
  const open = reserves.find((r) => r.id === openId) ?? null;
  const list = groups[filter];

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Segments value={filter} onChange={setFilter} options={(["todo", "fixed", "lifted", "all"] as Filter[]).map((f) => ({ value: f, label: t(`suivi.reserves.filter.${f}`), count: groups[f].length }))} />
        {canEdit && (
          <button type="button" className="btn-primary ml-auto" onClick={() => setCreating(true)}>
            <Plus className="h-4 w-4" />
            {t("suivi.reserves.new")}
          </button>
        )}
      </div>

      {reserves.length === 0 ? (
        <EmptyState title={t("suivi.reserves.emptyTitle")} body={t("suivi.reserves.emptyBody")} />
      ) : list.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted">{t("suivi.reserves.noneInFilter")}</p>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {list.map((r) => {
            const overdue = reserveOverdue(r, today);
            return (
              <li key={r.id}>
                <button type="button" className="card w-full p-4 text-left hover:bg-surface-2/40" onClick={() => setOpenId(r.id)}>
                  <div className="flex items-start gap-2">
                    <span className="num mt-0.5 rounded-md bg-surface-2 px-1.5 py-0.5 text-xs font-semibold text-muted">{r.number}</span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">{r.title}</div>
                      <div className="truncate text-xs text-muted">{[r.room, lots.find((l) => l.id === r.lot_id)?.name, partners.find((p) => p.id === r.assigned_partner_id)?.name].filter(Boolean).join(" · ") || t("suivi.reserves.unassigned")}</div>
                    </div>
                    <Badge tone={RESERVE_TONE[r.status]}>{t(`suivi.reserves.status.${r.status}`)}</Badge>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <Badge tone={SEVERITY_TONE[r.severity]}>{t(`suivi.reserves.severity.${r.severity}`)}</Badge>
                    {r.due_date && (
                      <span className={`num inline-flex items-center gap-1 text-xs ${overdue ? "font-medium text-bad" : "text-muted"}`}>
                        {overdue && <AlertTriangle className="h-3 w-3" />}
                        {t("suivi.reserves.dueOn", { date: fmtDate(r.due_date) })}
                      </span>
                    )}
                    <span className="ml-auto text-xs text-faint">{t("suivi.photos.count", { n: photos.filter((p) => p.ref_id === r.id).length })}</span>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {creating && <ReserveForm project={project} reserve={null} lots={lots} partners={partners} members={membersQ.data ?? []} onClose={() => setCreating(false)} />}
      <ReserveDetail project={project} reserve={open} photos={photos} lots={lots} partners={partners} members={membersQ.data ?? []} canEdit={canEdit} today={today} onClose={() => setOpenId(null)} />
    </div>
  );
}

/** Création ou modification d'une réserve. `receptionId` : réserve inscrite au PV d'une réception. */
export function ReserveForm({ project, reserve, lots, partners, members, receptionId, defaults, onClose }: { project: Project; reserve: Reserve | null; lots: Lot[]; partners: Partner[]; members: ProjectMember[]; receptionId?: string; defaults?: { lot_id?: string | null; partner_id?: string | null }; onClose: () => void }) {
  const { profile } = useOrg();
  const save = useSaveReserve(project.id);
  const addPhoto = useAddPhoto(project);
  const [title, setTitle] = useState(reserve?.title ?? "");
  const [description, setDescription] = useState(reserve?.description ?? "");
  const [room, setRoom] = useState(reserve?.room ?? "");
  const [severity, setSeverity] = useState<Severity>(reserve?.severity ?? "normal");
  const [lotId, setLotId] = useState(reserve?.lot_id ?? defaults?.lot_id ?? "");
  const [partnerId, setPartnerId] = useState(reserve?.assigned_partner_id ?? defaults?.partner_id ?? "");
  const [due, setDue] = useState(reserve?.due_date ?? "");
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const subcontractors = partners.filter((p) => (p.kind === "subcontractor" && p.status !== "archived") || p.id === partnerId);

  const submit = async () => {
    setBusy(true);
    try {
      const member = partnerId ? (members.find((m) => m.partner_id === partnerId && m.status !== "removed") ?? null) : null;
      const untouched = !reserve || reserve.status === "open" || reserve.status === "assigned";
      const saved = await save.mutateAsync({
        id: reserve?.id,
        title: title.trim(),
        description: description.trim(),
        room: room.trim(),
        severity,
        lot_id: lotId || null,
        assigned_partner_id: partnerId || null,
        assigned_member_id: member?.id ?? null,
        due_date: due || null,
        ...(untouched ? { status: partnerId ? "assigned" : "open" } : {}),
        ...(reserve ? {} : { number: 0, reception_id: receptionId ?? null, detected_by_name: profile?.full_name || profile?.email || "" }),
      });
      for (const file of files) await addPhoto.mutateAsync({ file, refType: "reserve", refId: saved.id, room: room.trim(), lotId: lotId || null });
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
      title={reserve ? t("suivi.reserves.editTitle", { n: reserve.number }) : t("suivi.reserves.new")}
      footer={
        <>
          <button type="button" className="btn-outline" onClick={onClose}>
            {t("common.cancel")}
          </button>
          <button type="button" className="btn-primary" disabled={!title.trim() || busy} onClick={() => void submit()}>
            {t("common.save")}
          </button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("suivi.reserves.title")} className="sm:col-span-2">
          <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />
        </Field>
        <Field label={t("suivi.reserves.description")} className="sm:col-span-2">
          <textarea className="input h-20 py-2" value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        <Field label={t("suivi.reserves.room")}>
          <input className="input" value={room} onChange={(e) => setRoom(e.target.value)} placeholder={t("suivi.reserves.roomPlaceholder")} />
        </Field>
        <Field label={t("suivi.reserves.severityLabel")}>
          <select className="input" value={severity} onChange={(e) => setSeverity(e.target.value as Severity)}>
            {SEVERITIES.map((s) => (
              <option key={s} value={s}>
                {t(`suivi.reserves.severity.${s}`)}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t("suivi.reserves.lot")}>
          <select className="input" value={lotId} onChange={(e) => setLotId(e.target.value)}>
            <option value="">{t("common.none")}</option>
            {lots.map((l) => (
              <option key={l.id} value={l.id}>
                {[l.code, l.name].filter(Boolean).join(" · ")}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t("suivi.reserves.assignedTo")}>
          <select className="input" value={partnerId} onChange={(e) => setPartnerId(e.target.value)}>
            <option value="">{t("suivi.reserves.unassigned")}</option>
            {subcontractors.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t("suivi.reserves.due")}>
          <input type="date" className="input" value={due} onChange={(e) => setDue(e.target.value)} />
        </Field>
        {!reserve && (
          <div className="sm:col-span-2">
            <div className="mb-1.5 text-xs font-medium text-muted">{t("suivi.photos.label")}</div>
            <FilePicker files={files} onChange={setFiles} />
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

function ReserveDetail({ project, reserve: r, photos, lots, partners, members, canEdit, today, onClose }: { project: Project; reserve: Reserve | null; photos: Photo[]; lots: Lot[]; partners: Partner[]; members: ProjectMember[]; canEdit: boolean; today: string; onClose: () => void }) {
  const step = useReserveStep(project.id);
  const [note, setNote] = useState("");
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    setNote("");
    setEditing(false);
    step.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [r?.id]);
  if (!r) return null;
  if (editing) return <ReserveForm project={project} reserve={r} lots={lots} partners={partners} members={members} onClose={() => setEditing(false)} />;
  const own = photos.filter((p) => p.ref_id === r.id && p.ref_type === "reserve");
  const proofs = photos.filter((p) => p.ref_id === r.id && p.ref_type === "reserve_fix");
  const todo = r.status === "open" || r.status === "assigned";
  const go = (s: "fixed" | "lifted" | "reopen" | "cancelled", close = false) => step.mutate({ reserve: r, step: s, note: note.trim() }, { onSuccess: () => (close ? onClose() : setNote("")) });

  return (
    <Modal
      open
      onClose={onClose}
      wide
      title={
        <span className="flex items-center gap-2">
          {t("suivi.reserves.editTitle", { n: r.number })}
          <Badge tone={RESERVE_TONE[r.status]}>{t(`suivi.reserves.status.${r.status}`)}</Badge>
        </span>
      }
      footer={
        canEdit ? (
          <>
            {todo && (
              <button type="button" className="btn-ghost mr-auto text-xs" disabled={step.isPending} onClick={() => go("cancelled", true)}>
                {t("suivi.reserves.cancel")}
              </button>
            )}
            {todo && (
              <button type="button" className="btn-outline" onClick={() => setEditing(true)}>
                {t("common.edit")}
              </button>
            )}
            {todo && (
              <button type="button" className="btn-primary" disabled={step.isPending} onClick={() => go("fixed")}>
                {t("suivi.reserves.markFixed")}
              </button>
            )}
            {(r.status === "fixed" || r.status === "lifted") && (
              <button type="button" className="btn-outline" disabled={step.isPending} onClick={() => go("reopen")}>
                {t("suivi.reserves.reopen")}
              </button>
            )}
            {r.status === "fixed" && (
              <button type="button" className="btn-primary" disabled={step.isPending} onClick={() => go("lifted", true)}>
                {t("suivi.reserves.lift")}
              </button>
            )}
          </>
        ) : undefined
      }
    >
      <h3 className="text-base font-semibold">{r.title}</h3>
      {r.description && <p className="mt-1 whitespace-pre-line text-sm text-muted">{r.description}</p>}
      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted">
        <Badge tone={SEVERITY_TONE[r.severity]}>{t(`suivi.reserves.severity.${r.severity}`)}</Badge>
        {r.room && <span>{r.room}</span>}
        {r.lot_id && <span>{lots.find((l) => l.id === r.lot_id)?.name}</span>}
        <span>{partners.find((p) => p.id === r.assigned_partner_id)?.name ?? t("suivi.reserves.unassigned")}</span>
        {r.due_date && <span className={reserveOverdue(r, today) ? "font-medium text-bad" : ""}>{t("suivi.reserves.dueOn", { date: fmtDate(r.due_date) })}</span>}
      </div>
      <p className="mt-1 text-xs text-faint">{t("suivi.reserves.detected", { name: r.detected_by_name || "—", date: fmtDateTime(r.created_at) })}</p>

      <div className="mt-4">
        <div className="mb-1.5 text-xs font-medium text-muted">{t("suivi.reserves.photos")}</div>
        <PhotoStrip project={project} photos={own} refType="reserve" refId={r.id} canAdd={canEdit && todo} room={r.room} lotId={r.lot_id} />
      </div>

      <div className="mt-4 rounded-xl border border-line/70 p-3">
        <div className="mb-1.5 text-xs font-medium text-muted">{t("suivi.reserves.fix")}</div>
        {r.fixed_at && <p className="text-sm">{t("suivi.reserves.fixedOn", { date: fmtDateTime(r.fixed_at) })}</p>}
        {r.fixed_note && <p className="whitespace-pre-line text-sm text-muted">{r.fixed_note}</p>}
        <div className="mt-2">
          <PhotoStrip project={project} photos={proofs} refType="reserve_fix" refId={r.id} canAdd={canEdit && r.status !== "lifted" && r.status !== "cancelled"} room={r.room} lotId={r.lot_id} small />
        </div>
        {canEdit && (todo || r.status === "fixed") && (
          <Field label={todo ? t("suivi.reserves.fixNote") : t("suivi.reserves.reopenNote")} className="mt-3">
            <input className="input" value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
        )}
        {r.lifted_at && <p className="mt-2 text-sm text-ok">{t("suivi.reserves.liftedOn", { date: fmtDateTime(r.lifted_at) })}</p>}
      </div>
      {r.status === "fixed" && <p className="mt-3 text-xs text-faint">{t("suivi.reserves.liftRule")}</p>}
      {step.error && (
        <div className="mt-4">
          <ErrorNote error={step.error} />
        </div>
      )}
    </Modal>
  );
}
