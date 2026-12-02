/**
 * Réceptions (§ 7.4) : sous-traitance (entreprise + sous-traitant) ou client (entreprise + client, provisoire puis
 * définitive). Les réserves sont inscrites au PV ; le client ne signe jamais un PV de sous-traitance.
 */
import { useEffect, useMemo, useState } from "react";
import { PenLine, Plus, Printer } from "lucide-react";
import type { Lot, Partner, Project } from "@/domain/types";
import { useLots, usePartners, useProjectMembers } from "@/app/api";
import { useCurrentOrg, useOrg } from "@/app/org";
import { Badge, EmptyState, ErrorNote, Field, Modal, Spinner, type Tone } from "@/components/ui";
import { fmtDate, fmtDateTime, todayIso } from "@/lib/format";
import { t } from "@/i18n";
import { useDeleteReception, useReceptions, useReserves, useSaveReception, useSignReception } from "./api";
import { finalReceptionDue } from "./calc";
import { buildPv, printHtml } from "./print";
import { RESERVE_TONE, ReserveForm, SEVERITY_TONE } from "./ReservesPanel";
import type { Reception, ReceptionKind, ReceptionStatus, Reserve, Signature } from "./types";

const STATUS_TONE: Record<ReceptionStatus, Tone> = { draft: "neutral", to_sign: "warn", signed: "ok", refused: "bad" };
const KINDS: ReceptionKind[] = ["subcontract", "client_provisional", "client_final"];

/** Parties qui signent : jamais le client sur un PV de sous-traitance. */
export const expectedSigners = (r: Pick<Reception, "kind" | "with_architect">): Signature["role"][] =>
  r.kind === "subcontract" ? ["contractor", "subcontractor"] : r.with_architect ? ["contractor", "client", "architect"] : ["contractor", "client"];

export function ReceptionsPanel({ project }: { project: Project }) {
  const org = useCurrentOrg();
  const { canEdit } = useOrg();
  const receptionsQ = useReceptions(project.id);
  const reservesQ = useReserves(project.id);
  const lotsQ = useLots(project.id);
  const partnersQ = usePartners(org.id);
  const [creating, setCreating] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);

  const receptions = receptionsQ.data ?? [];
  const reserves = useMemo(() => reservesQ.data ?? [], [reservesQ.data]);
  const lots = lotsQ.data ?? [];
  const partners = partnersQ.data ?? [];
  if (receptionsQ.isLoading) return <Spinner label={t("common.loading")} />;
  if (receptionsQ.error) return <ErrorNote error={receptionsQ.error} />;
  const open = receptions.find((r) => r.id === openId) ?? null;
  const scopeLabel = (r: Reception) => (r.scope === "lot" ? (lots.find((l) => l.id === r.lot_id)?.name ?? t("suivi.receptions.scope.lot")) : t("suivi.receptions.scope.project"));
  const pendingFinal = receptions.filter((r) => r.kind === "client_provisional" && r.status === "signed" && r.final_due_date && !receptions.some((f) => f.kind === "client_final" && f.status === "signed"));

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <p className="min-w-0 flex-1 text-xs text-muted">{t("suivi.receptions.intro")}</p>
        {canEdit && (
          <button type="button" className="btn-primary" onClick={() => setCreating(true)}>
            <Plus className="h-4 w-4" />
            {t("suivi.receptions.new")}
          </button>
        )}
      </div>
      {pendingFinal.map((r) => (
        <p key={r.id} className="mb-3 rounded-lg bg-info/10 px-3 py-2 text-sm text-info">
          {t("suivi.receptions.finalReminder", { date: fmtDate(r.final_due_date) })}
        </p>
      ))}
      {receptions.length === 0 ? (
        <EmptyState title={t("suivi.receptions.emptyTitle")} body={t("suivi.receptions.emptyBody")} />
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {receptions.map((r) => {
            const own = reserves.filter((x) => x.reception_id === r.id);
            return (
              <li key={r.id}>
                <button type="button" className="card w-full p-4 text-left hover:bg-surface-2/40" onClick={() => setOpenId(r.id)}>
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">{t(`suivi.receptions.kind.${r.kind}`)}</div>
                      <div className="truncate text-xs text-muted">
                        {fmtDate(r.reception_date)} · {scopeLabel(r)}
                        {r.partner_id && ` · ${partners.find((p) => p.id === r.partner_id)?.name ?? ""}`}
                      </div>
                    </div>
                    <Badge tone={STATUS_TONE[r.status]}>{t(`suivi.receptions.status.${r.status}`)}</Badge>
                  </div>
                  <div className="mt-2 text-xs text-muted">
                    {t("suivi.receptions.reserveCount", { n: own.length, open: own.filter((x) => x.status !== "lifted" && x.status !== "cancelled").length })} · {t("suivi.receptions.signatureCount", { n: (r.signatures ?? []).length, total: expectedSigners(r).length })}
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {creating && <ReceptionForm project={project} lots={lots} partners={partners} onClose={() => setCreating(false)} onCreated={(id) => setOpenId(id)} />}
      <ReceptionDetail project={project} reception={open} reserves={open ? reserves.filter((x) => x.reception_id === open.id) : []} lots={lots} partners={partners} canEdit={canEdit} onClose={() => setOpenId(null)} />
    </div>
  );
}

function ReceptionForm({ project, lots, partners, onClose, onCreated }: { project: Project; lots: Lot[]; partners: Partner[]; onClose: () => void; onCreated: (id: string) => void }) {
  const save = useSaveReception(project.id);
  const [kind, setKind] = useState<ReceptionKind>("subcontract");
  const [lotId, setLotId] = useState("");
  const [partnerId, setPartnerId] = useState("");
  const [date, setDate] = useState(todayIso());
  const [withArchitect, setWithArchitect] = useState(false);
  const [remarks, setRemarks] = useState("");
  const [finalDue, setFinalDue] = useState(finalReceptionDue(todayIso()));
  const subcontractors = partners.filter((p) => p.kind === "subcontractor" && p.status !== "archived");
  const valid = !!date && (kind !== "subcontract" || !!partnerId);

  const submit = () =>
    save.mutate(
      {
        kind,
        scope: lotId ? "lot" : "project",
        lot_id: lotId || null,
        partner_id: kind === "subcontract" ? partnerId : project.client_partner_id,
        reception_date: date,
        with_architect: kind !== "subcontract" && withArchitect,
        remarks: remarks.trim(),
        final_due_date: kind === "client_provisional" ? finalDue || null : null,
        status: "draft",
      },
      {
        onSuccess: (r) => {
          onClose();
          onCreated(r.id);
        },
      },
    );

  return (
    <Modal
      open
      onClose={onClose}
      wide
      title={t("suivi.receptions.new")}
      footer={
        <>
          <button type="button" className="btn-outline" onClick={onClose}>
            {t("common.cancel")}
          </button>
          <button type="button" className="btn-primary" disabled={!valid || save.isPending} onClick={submit}>
            {t("common.create")}
          </button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("suivi.receptions.kindLabel")} className="sm:col-span-2" hint={t(`suivi.receptions.kindHint.${kind}`)}>
          <select className="input" value={kind} onChange={(e) => setKind(e.target.value as ReceptionKind)}>
            {KINDS.map((k) => (
              <option key={k} value={k}>
                {t(`suivi.receptions.kind.${k}`)}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t("suivi.receptions.scopeLabel")}>
          <select className="input" value={lotId} onChange={(e) => setLotId(e.target.value)}>
            <option value="">{t("suivi.receptions.scope.project")}</option>
            {lots.map((l) => (
              <option key={l.id} value={l.id}>
                {[l.code, l.name].filter(Boolean).join(" · ")}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t("common.date")}>
          <input
            type="date"
            className="input"
            value={date}
            onChange={(e) => {
              setDate(e.target.value);
              if (e.target.value) setFinalDue(finalReceptionDue(e.target.value));
            }}
          />
        </Field>
        {kind === "subcontract" ? (
          <Field label={t("suivi.receptions.subcontractor")} className="sm:col-span-2">
            <select className="input" value={partnerId} onChange={(e) => setPartnerId(e.target.value)}>
              <option value="">—</option>
              {subcontractors.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </Field>
        ) : (
          <>
            <Field label={t("suivi.receptions.client")}>
              <input className="input" value={partners.find((p) => p.id === project.client_partner_id)?.name ?? t("suivi.receptions.noClient")} disabled />
            </Field>
            <label className="flex items-center gap-2 self-end pb-2 text-sm">
              <input type="checkbox" checked={withArchitect} onChange={(e) => setWithArchitect(e.target.checked)} />
              {t("suivi.receptions.withArchitect")}
            </label>
          </>
        )}
        {kind === "client_provisional" && (
          <Field label={t("suivi.receptions.finalDue")} hint={t("suivi.receptions.finalDueHint")} className="sm:col-span-2">
            <input type="date" className="input" value={finalDue} onChange={(e) => setFinalDue(e.target.value)} />
          </Field>
        )}
        <Field label={t("suivi.receptions.remarks")} className="sm:col-span-2">
          <textarea className="input h-20 py-2" value={remarks} onChange={(e) => setRemarks(e.target.value)} />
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

function ReceptionDetail({ project, reception: r, reserves, lots, partners, canEdit, onClose }: { project: Project; reception: Reception | null; reserves: Reserve[]; lots: Lot[]; partners: Partner[]; canEdit: boolean; onClose: () => void }) {
  const org = useCurrentOrg();
  const { profile } = useOrg();
  const membersQ = useProjectMembers(project.id);
  const sign = useSignReception(project.id);
  const save = useSaveReception(project.id);
  const remove = useDeleteReception(project.id);
  const [adding, setAdding] = useState(false);
  const [names, setNames] = useState<Record<string, string>>({});
  useEffect(() => {
    setNames({});
    setAdding(false);
    sign.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [r?.id]);
  if (!r) return null;
  const partner = partners.find((p) => p.id === r.partner_id);
  const client = partners.find((p) => p.id === project.client_partner_id);
  const lot = lots.find((l) => l.id === r.lot_id);
  const expected = expectedSigners(r);
  const locked = r.status === "signed" || r.status === "refused";
  const defaultName = (role: Signature["role"]) => (role === "contractor" ? profile?.full_name || "" : role === "subcontractor" ? (partner?.contact_name || partner?.name || "") : role === "client" ? (client?.contact_name || client?.name || "") : ((membersQ.data ?? []).find((m) => m.role === "architect" && m.status !== "removed")?.display_name ?? ""));
  const print = () => printHtml(buildPv({ org, project, reception: r, reserves, lot, partner, client, expected }));

  return (
    <>
      <Modal
        open={!adding}
        onClose={onClose}
        wide
        title={
          <span className="flex items-center gap-2">
            {t(`suivi.receptions.kind.${r.kind}`)}
            <Badge tone={STATUS_TONE[r.status]}>{t(`suivi.receptions.status.${r.status}`)}</Badge>
          </span>
        }
        footer={
          <>
            <button type="button" className="btn-outline mr-auto" onClick={print}>
              <Printer className="h-4 w-4" />
              {t("suivi.receptions.pv")}
            </button>
            {canEdit && r.status === "draft" && (
              <button type="button" className="btn-ghost text-xs text-bad" disabled={remove.isPending} onClick={() => remove.mutate(r.id, { onSuccess: onClose })}>
                {t("common.delete")}
              </button>
            )}
            {canEdit && !locked && (
              <button type="button" className="btn-outline" disabled={save.isPending} onClick={() => save.mutate({ id: r.id, kind: r.kind, status: "refused" })}>
                {t("suivi.receptions.refuse")}
              </button>
            )}
          </>
        }
      >
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
          <span>{fmtDate(r.reception_date)}</span>
          <span>{lot ? [lot.code, lot.name].filter(Boolean).join(" · ") : t("suivi.receptions.scope.project")}</span>
          <span>{(r.kind === "subcontract" ? partner?.name : client?.name) ?? "—"}</span>
          {r.final_due_date && <span>{t("suivi.receptions.finalOn", { date: fmtDate(r.final_due_date) })}</span>}
        </div>
        {r.remarks && <p className="mt-2 whitespace-pre-line text-sm">{r.remarks}</p>}

        <div className="mt-4">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-xs font-medium text-muted">{t("suivi.receptions.reserves", { n: reserves.length })}</span>
            {canEdit && !locked && (
              <button type="button" className="btn-outline h-8 px-2.5 text-xs" onClick={() => setAdding(true)}>
                <Plus className="h-3.5 w-3.5" />
                {t("suivi.receptions.addReserve")}
              </button>
            )}
          </div>
          {reserves.length === 0 ? (
            <p className="text-sm text-faint">{t("suivi.receptions.noReserve")}</p>
          ) : (
            <ul className="divide-y divide-line/60 rounded-lg border border-line/70">
              {reserves.map((x) => (
                <li key={x.id} className="flex flex-wrap items-center gap-2 px-3 py-2 text-sm">
                  <span className="num text-xs text-muted">{x.number}</span>
                  <span className="min-w-0 flex-1 truncate">
                    {x.title}
                    {x.room && <span className="text-faint"> · {x.room}</span>}
                  </span>
                  <Badge tone={SEVERITY_TONE[x.severity]}>{t(`suivi.reserves.severity.${x.severity}`)}</Badge>
                  <Badge tone={RESERVE_TONE[x.status]}>{t(`suivi.reserves.status.${x.status}`)}</Badge>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="mt-4">
          <div className="mb-1.5 text-xs font-medium text-muted">{t("suivi.receptions.signatures")}</div>
          <ul className="space-y-2">
            {expected.map((role) => {
              const s = (r.signatures ?? []).find((x) => x.role === role);
              const value = names[role] ?? defaultName(role);
              return (
                <li key={role} className="flex flex-wrap items-center gap-2 rounded-lg border border-line/70 px-3 py-2">
                  <span className="w-32 shrink-0 text-sm font-medium">{t(`suivi.receptions.role.${role}`)}</span>
                  {s ? (
                    <span className="min-w-0 flex-1 text-sm text-ok">{t("suivi.receptions.signedBy", { name: s.name, date: fmtDateTime(s.signed_at) })}</span>
                  ) : canEdit && r.status !== "refused" ? (
                    <>
                      <input className="input h-9 min-w-0 flex-1 basis-40" value={value} onChange={(e) => setNames({ ...names, [role]: e.target.value })} placeholder={t("suivi.receptions.signerName")} />
                      <button
                        type="button"
                        className="btn-outline h-9 text-xs"
                        disabled={!value.trim() || sign.isPending}
                        onClick={() => sign.mutate({ reception: r, expected, signature: { role, name: value.trim(), signed_at: new Date().toISOString(), method: "on_site" } })}
                      >
                        <PenLine className="h-3.5 w-3.5" />
                        {t("suivi.receptions.sign")}
                      </button>
                    </>
                  ) : (
                    <span className="text-sm text-faint">{t("suivi.receptions.notSigned")}</span>
                  )}
                </li>
              );
            })}
          </ul>
          <p className="mt-2 text-xs text-faint">{t("suivi.receptions.signNote")}</p>
        </div>
        {(sign.error || save.error || remove.error) && (
          <div className="mt-4">
            <ErrorNote error={sign.error ?? save.error ?? remove.error} />
          </div>
        )}
      </Modal>
      {adding && <ReserveForm project={project} reserve={null} lots={lots} partners={partners} members={membersQ.data ?? []} receptionId={r.id} defaults={{ lot_id: r.lot_id, partner_id: r.kind === "subcontract" ? r.partner_id : null }} onClose={() => setAdding(false)} />}
    </>
  );
}
