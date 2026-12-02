/**
 * Un chantier vu par un intervenant extérieur (client, architecte, sous-traitant…). Tout vient des vues portal_* :
 * la base ne rend que les lignes et les colonnes que son rôle lui ouvre. Les réponses et les choix passent par des fonctions de la base.
 */
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, CalendarDays, CheckCircle2, Eye, FileText, Flag, Map as MapIcon, XCircle } from "lucide-react";
import { t } from "@/i18n";
import { useAuth } from "@/app/auth";
import { fmtDate, fmtDateTime, fmtEur, fmtPct } from "@/lib/format";
import { Badge, Card, EmptyState, ErrorNote, Field, Modal, Spinner, TabBar, tabClass } from "@/components/ui";
import { FilePreview, fmtSize } from "@/modules/documents/files";
import { PlanCanvas } from "@/modules/documents/PlanCanvas";
import { markPlanVersionSeen } from "@/modules/documents/api";
import { useChooseOption, useNotifications, useProjectRows, useRespondValidation, useSendMessage } from "./api";
import { Thread } from "./Thread";
import { MinutesList } from "./MinutesPanel";
import { priceLabel } from "./ChoicesPanel";
import { NotificationsPanel } from "./Notifications";
import { choiceTone, validationTone, type FinishChoice, type MeetingMinutes, type Message, type ValidationRequest, type ValidationResponse } from "./types";
import type { PortalProject } from "./MemberSpace";

const SECTIONS = ["avancement", "planning", "documents", "validations", "choix", "messages", "pv", "notifications"] as const;
type Section = (typeof SECTIONS)[number];
const CHOICE_ROLES = ["client", "architect", "project_manager"];

interface Row {
  id: string;
  project_id: string;
}
interface PortalLot extends Row { code: string; name: string }
interface PortalItem extends Row { lot_id: string | null; kind: string; label: string; progress_pct: number | string | null }
interface PortalPhase extends Row { name: string; start_date: string | null; end_date: string | null; progress_pct: number | string | null }
interface PortalTask extends Row { lot_id: string | null; name: string; start_date: string; end_date: string; is_milestone: boolean; status: string; progress_pct: number | string | null; confirmation_status: string; is_mine: boolean }
interface PortalDoc extends Row { lot_id: string | null; category: string; title: string; comment: string; file_path: string; mime_type: string; size_bytes: number | null; created_at: string }
interface PortalPlan extends Row { lot_id: string | null; title: string; discipline: string }
interface PortalPlanVersion extends Row { plan_id: string; index_label: string; file_path: string; format: string; version_date: string; author: string; status: string }
interface PortalPoint extends Row { plan_version_id: string; number: number | null; page: number; x: number; y: number; kind: string; body: string; answer: string; status: string }
interface PortalHandover extends Row { category: string; title: string; released_at: string | null; file_path: string | null; mime_type: string | null }
interface PortalMember extends Row { role: string; name: string | null; is_me: boolean }

const Bar = ({ pct }: { pct: number }) => (
  <div className="h-2 w-full overflow-hidden rounded-full bg-surface-2">
    <div className="h-full rounded-full bg-accent" style={{ width: `${Math.min(100, Math.max(0, pct))}%` }} />
  </div>
);

function Progress({ projectId }: { projectId: string }) {
  const lots = useProjectRows<PortalLot>("portal_lots", projectId, "position");
  const items = useProjectRows<PortalItem>("portal_items", projectId, "position");
  const phases = useProjectRows<PortalPhase>("portal_phases", projectId, "position");
  const byLot = useMemo(() => {
    const m = new Map<string, { sum: number; n: number }>();
    for (const i of items.data ?? []) {
      if (!i.lot_id || i.kind !== "item") continue;
      const e = m.get(i.lot_id) ?? { sum: 0, n: 0 };
      e.sum += Number(i.progress_pct ?? 0);
      e.n += 1;
      m.set(i.lot_id, e);
    }
    return m;
  }, [items.data]);
  if (lots.isLoading || items.isLoading || phases.isLoading) return <Spinner />;
  const all = [...byLot.values()];
  const overall = all.reduce((s, e) => s + e.n, 0) ? all.reduce((s, e) => s + e.sum, 0) / all.reduce((s, e) => s + e.n, 0) : null;
  return (
    <div className="space-y-4">
      <ErrorNote error={lots.error ?? items.error ?? phases.error} />
      {overall !== null && (
        <Card>
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-sm font-medium">{t("portail.space.overall")}</span>
            <span className="num text-xl font-semibold">{fmtPct(overall, 0)}</span>
          </div>
          <div className="mt-2">
            <Bar pct={overall} />
          </div>
        </Card>
      )}
      {(phases.data ?? []).length > 0 && (
        <Card title={t("portail.space.phases")}>
          <ul className="space-y-3">
            {(phases.data ?? []).map((p) => (
              <li key={p.id}>
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
                  <span className="font-medium">{p.name}</span>
                  <span className="num text-xs text-muted">
                    {fmtDate(p.start_date)} → {fmtDate(p.end_date)} · {fmtPct(Number(p.progress_pct ?? 0), 0)}
                  </span>
                </div>
                <div className="mt-1">
                  <Bar pct={Number(p.progress_pct ?? 0)} />
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {(lots.data ?? []).length === 0 ? (
        <EmptyState title={t("portail.space.noProgress")} />
      ) : (
        <Card title={t("portail.space.lots")}>
          <ul className="space-y-3">
            {(lots.data ?? []).map((l) => {
              const e = byLot.get(l.id);
              const pct = e && e.n ? e.sum / e.n : 0;
              return (
                <li key={l.id}>
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="font-medium">{`${l.code} ${l.name}`.trim()}</span>
                    <span className="num text-xs text-muted">{e ? fmtPct(pct, 0) : "—"}</span>
                  </div>
                  <div className="mt-1">
                    <Bar pct={pct} />
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </div>
  );
}

function Planning({ projectId }: { projectId: string }) {
  const tasks = useProjectRows<PortalTask>("portal_schedule", projectId, "start_date");
  const lots = useProjectRows<PortalLot>("portal_lots", projectId, "position");
  const lotName = useMemo(() => new Map((lots.data ?? []).map((l) => [l.id, `${l.code} ${l.name}`.trim()])), [lots.data]);
  if (tasks.isLoading) return <Spinner />;
  const list = (tasks.data ?? []).filter((x) => x.status !== "cancelled");
  return (
    <div className="space-y-4">
      <ErrorNote error={tasks.error} />
      {list.length === 0 ? (
        <EmptyState icon={<CalendarDays className="h-8 w-8" />} title={t("portail.space.noPlanning")} />
      ) : (
        <Card padded={false}>
          <ul className="divide-y divide-line/70">
            {list.map((x) => (
              <li key={x.id} className={`flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 sm:px-5 ${x.is_mine ? "bg-accent/5" : ""}`}>
                <div className="num w-full text-xs text-muted sm:w-44">
                  {x.is_milestone ? fmtDate(x.start_date) : `${fmtDate(x.start_date)} → ${fmtDate(x.end_date)}`}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-sm font-medium">
                    {x.is_milestone && <Flag className="h-3.5 w-3.5 text-accent" />}
                    {x.name}
                  </div>
                  {x.lot_id && <div className="text-xs text-muted">{lotName.get(x.lot_id)}</div>}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {x.is_mine && <Badge tone="accent">{t("portail.space.mine")}</Badge>}
                  {x.is_mine && x.confirmation_status === "pending" && <Badge tone="warn">{t("portail.space.toConfirm")}</Badge>}
                  <Badge tone={x.status === "done" ? "ok" : x.status === "in_progress" ? "info" : "neutral"}>{t(`portail.space.taskStatuses.${x.status === "done" || x.status === "in_progress" ? x.status : "planned"}`)}</Badge>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

function PlanViewer({ plan, versions, points, onClose }: { plan: PortalPlan; versions: PortalPlanVersion[]; points: PortalPoint[]; onClose: () => void }) {
  const current = versions.find((v) => v.status === "current") ?? versions[0];
  const [versionId, setVersionId] = useState(current?.id);
  const version = versions.find((v) => v.id === versionId) ?? current;
  const [selected, setSelected] = useState<string | null>(null);
  const seenId = version?.id;
  useEffect(() => {
    if (seenId) void markPlanVersionSeen(seenId);
  }, [seenId]);
  const ids = new Set(versions.map((v) => v.id));
  const pts = points.filter((p) => ids.has(p.plan_version_id));
  return (
    <Modal open onClose={onClose} title={plan.title} wide>
      {!version ? (
        <p className="text-sm text-muted">{t("portail.space.noPlanVersion")}</p>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <select className="input h-9 w-auto" value={version.id} onChange={(e) => setVersionId(e.target.value)} aria-label={t("portail.space.planVersion")}>
              {versions.map((v) => (
                <option key={v.id} value={v.id}>
                  {t("portail.space.planVersionOption", { index: v.index_label, date: fmtDate(v.version_date) })}
                </option>
              ))}
            </select>
            {version.status === "current" ? <Badge tone="ok">{t("portail.space.planCurrent")}</Badge> : <Badge tone="warn">{t("portail.space.planSuperseded")}</Badge>}
          </div>
          <PlanCanvas path={version.file_path} format={version.format} pins={pts} selectedId={selected} onSelect={setSelected} />
          {pts.length > 0 && (
            <ul className="space-y-2">
              {pts.map((p) => (
                <li key={p.id}>
                  <button type="button" className={`flex w-full items-start gap-2 rounded-lg px-2 py-1.5 text-left text-sm ${selected === p.id ? "bg-accent/5" : ""}`} onClick={() => setSelected(p.id)}>
                    <span className={`num mt-0.5 flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-[11px] font-bold text-white ${p.status === "closed" ? "bg-ok" : p.status === "answered" ? "bg-info" : "bg-bad"}`}>{p.number}</span>
                    <span className="min-w-0 flex-1">
                      {p.body}
                      {p.answer && <span className="mt-1 block rounded-md bg-surface-2 px-2 py-1 text-xs">{p.answer}</span>}
                    </span>
                    <Badge tone={p.status === "closed" ? "ok" : p.status === "answered" ? "info" : "bad"}>{t(`portail.space.pointStatuses.${p.status === "closed" || p.status === "answered" ? p.status : "open"}`)}</Badge>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Modal>
  );
}

function Documents({ projectId, role }: { projectId: string; role: string }) {
  const docs = useProjectRows<PortalDoc>("portal_documents", projectId, "created_at", false);
  const plans = useProjectRows<PortalPlan>("portal_plans", projectId, "title");
  const versions = useProjectRows<PortalPlanVersion>("portal_plan_versions", projectId, "created_at", false);
  const points = useProjectRows<PortalPoint>("portal_plan_annotations", projectId, "number");
  const handover = useProjectRows<PortalHandover>("portal_handover", projectId, "title", true, role === "client");
  const [preview, setPreview] = useState<{ path: string; mime: string; title: string } | null>(null);
  const [planId, setPlanId] = useState<string | null>(null);
  const plan = (plans.data ?? []).find((p) => p.id === planId);
  if (docs.isLoading || plans.isLoading) return <Spinner />;
  const nothing = !(docs.data ?? []).length && !(plans.data ?? []).length && !(handover.data ?? []).length;
  return (
    <div className="space-y-4">
      <ErrorNote error={docs.error ?? plans.error ?? versions.error ?? points.error ?? handover.error} />
      {nothing && <EmptyState icon={<FileText className="h-8 w-8" />} title={t("portail.space.noDocuments")} />}
      {(plans.data ?? []).length > 0 && (
        <Card title={t("portail.space.plans")} padded={false}>
          <ul className="divide-y divide-line/70">
            {(plans.data ?? []).map((p) => {
              const vs = (versions.data ?? []).filter((v) => v.plan_id === p.id);
              const cur = vs.find((v) => v.status === "current") ?? vs[0];
              const open = (points.data ?? []).filter((x) => vs.some((v) => v.id === x.plan_version_id) && x.status === "open").length;
              return (
                <li key={p.id}>
                  <button type="button" className="flex w-full flex-wrap items-center gap-3 px-4 py-3 text-left hover:bg-surface-2 sm:px-5" onClick={() => setPlanId(p.id)}>
                    <MapIcon className="h-4 w-4 shrink-0 text-muted" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{p.title}</span>
                      <span className="block truncate text-xs text-muted">{[p.discipline, cur ? t("portail.space.planVersionOption", { index: cur.index_label, date: fmtDate(cur.version_date) }) : ""].filter(Boolean).join(" · ")}</span>
                    </span>
                    {open > 0 && <Badge tone="bad">{t("portail.space.openPoints", { count: open })}</Badge>}
                    <Eye className="h-4 w-4 text-muted" />
                  </button>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
      {(docs.data ?? []).length > 0 && (
        <Card title={t("portail.space.documents")} padded={false}>
          <ul className="divide-y divide-line/70">
            {(docs.data ?? []).map((d) => (
              <li key={d.id}>
                <button type="button" className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-surface-2 sm:px-5" onClick={() => setPreview({ path: d.file_path, mime: d.mime_type, title: d.title })}>
                  <FileText className="h-4 w-4 shrink-0 text-muted" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{d.title}</span>
                    <span className="block truncate text-xs text-muted">{[t(`documents.categories.${d.category}`), fmtDate(d.created_at), fmtSize(d.size_bytes)].filter(Boolean).join(" · ")}</span>
                  </span>
                  <Eye className="h-4 w-4 text-muted" />
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {(handover.data ?? []).length > 0 && (
        <Card title={t("portail.space.handover")} padded={false}>
          <ul className="divide-y divide-line/70">
            {(handover.data ?? []).map((h) => (
              <li key={h.id} className="flex items-center gap-3 px-4 py-3 sm:px-5">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{h.title}</span>
                  <span className="block text-xs text-muted">{[t(`documents.handoverCategories.${h.category}`), h.released_at ? t("portail.space.releasedOn", { date: fmtDate(h.released_at) }) : ""].filter(Boolean).join(" · ")}</span>
                </span>
                {h.file_path && (
                  <button type="button" className="btn-outline h-8 px-3 text-xs" onClick={() => setPreview({ path: h.file_path!, mime: h.mime_type ?? "", title: h.title })}>
                    <Eye className="h-3.5 w-3.5" />
                    {t("common.open")}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}
      <FilePreview file={preview} onClose={() => setPreview(null)} />
      {plan && <PlanViewer plan={plan} versions={(versions.data ?? []).filter((v) => v.plan_id === plan.id)} points={points.data ?? []} onClose={() => setPlanId(null)} />}
    </div>
  );
}

function Validations({ projectId }: { projectId: string }) {
  const requests = useProjectRows<ValidationRequest>("portal_validation_requests", projectId, "created_at", false);
  const responses = useProjectRows<ValidationResponse>("portal_validation_responses", projectId, "responded_at");
  const respond = useRespondValidation(projectId);
  const [answer, setAnswer] = useState<{ request: ValidationRequest; refusing: boolean; option: string | null; reason: string } | null>(null);
  if (requests.isLoading) return <Spinner />;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!answer) return;
    respond.mutate({ request: answer.request.id, decision: answer.refusing ? "refused" : "approved", option: answer.refusing ? null : answer.option, reason: answer.reason.trim() }, { onSuccess: () => setAnswer(null) });
  };
  return (
    <div className="space-y-4">
      <ErrorNote error={requests.error ?? responses.error} />
      {(requests.data ?? []).length === 0 && <EmptyState icon={<CheckCircle2 className="h-8 w-8" />} title={t("portail.space.noValidations")} />}
      {(requests.data ?? []).map((r) => {
        const mine = (responses.data ?? []).filter((x) => x.request_id === r.id);
        const answered = mine.some((x) => x.target_version === r.target_version);
        return (
          <Card key={r.id}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs text-muted">
                  {t("portail.validations.version", { version: r.target_version })}
                  {r.due_date && ` · ${t("portail.validations.dueOn", { date: fmtDate(r.due_date) })}`}
                </div>
                <div className="font-semibold">{r.title}</div>
              </div>
              <Badge tone={validationTone(r.status)}>{t(`portail.validations.statuses.${r.status}`)}</Badge>
            </div>
            {r.description && <p className="mt-2 whitespace-pre-wrap text-sm">{r.description}</p>}
            {(r.options ?? []).length > 0 && (
              <ul className="mt-3 space-y-1 text-sm">
                {(r.options ?? []).map((o) => (
                  <li key={o.key} className={`flex flex-wrap items-baseline gap-x-3 rounded-lg px-2 py-1 ${r.chosen_option === o.key ? "bg-ok/10 font-medium" : "bg-surface-2"}`}>
                    <span>{o.label}</span>
                    {o.price_delta != null && <span className="num text-xs text-muted">{Number(o.price_delta) > 0 ? "+" : ""}{fmtEur(Number(o.price_delta))}</span>}
                    {o.delay_days != null && Number(o.delay_days) !== 0 && <span className="num text-xs text-muted">{t("portail.validations.delay", { days: o.delay_days })}</span>}
                  </li>
                ))}
              </ul>
            )}
            {mine.map((x) => (
              <p key={x.id} className="mt-3 rounded-lg bg-surface-2 px-3 py-2 text-xs">
                {x.decision === "approved" ? <CheckCircle2 className="mr-1 inline h-3.5 w-3.5 text-ok" /> : <XCircle className="mr-1 inline h-3.5 w-3.5 text-bad" />}
                {[t(`portail.validations.decisions.${x.decision}`), x.responder_name, fmtDateTime(x.responded_at), t("portail.validations.version", { version: x.target_version })].filter(Boolean).join(" · ")}
                {x.reason && <span className="block italic">« {x.reason} »</span>}
              </p>
            ))}
            {r.status === "pending" && !answered && (
              <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:justify-end">
                <button type="button" className="btn-outline" onClick={() => setAnswer({ request: r, refusing: true, option: null, reason: "" })}>
                  {t("portail.validations.refuse")}
                </button>
                <button type="button" className="btn-accent" onClick={() => setAnswer({ request: r, refusing: false, option: null, reason: "" })}>
                  <CheckCircle2 className="h-4 w-4" />
                  {t("portail.validations.approve")}
                </button>
              </div>
            )}
          </Card>
        );
      })}
      <Modal open={!!answer} onClose={() => { setAnswer(null); respond.reset(); }} title={answer?.request.title ?? ""}>
        {answer && (
          <form onSubmit={submit} className="space-y-4">
            {!answer.refusing && (answer.request.options ?? []).length > 0 && (
              <fieldset className="space-y-2">
                <legend className="mb-1.5 text-xs font-medium text-muted">{t("portail.validations.pickOption")}</legend>
                {(answer.request.options ?? []).map((o) => (
                  <label key={o.key} className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 text-sm ${answer.option === o.key ? "border-accent bg-accent/5" : "border-line"}`}>
                    <input type="radio" name="option" checked={answer.option === o.key} onChange={() => setAnswer({ ...answer, option: o.key })} required />
                    <span className="flex-1 font-medium">{o.label}</span>
                    {o.price_delta != null && <span className="num text-xs text-muted">{Number(o.price_delta) > 0 ? "+" : ""}{fmtEur(Number(o.price_delta))}</span>}
                  </label>
                ))}
              </fieldset>
            )}
            {answer.refusing ? (
              <Field label={t("portail.validations.reason")} hint={t("portail.validations.reasonHelp")}>
                <textarea className="input h-24 py-2" value={answer.reason} onChange={(e) => setAnswer({ ...answer, reason: e.target.value })} required />
              </Field>
            ) : (
              <p className="text-sm">{t("portail.validations.approveConfirm", { version: answer.request.target_version })}</p>
            )}
            <p className="text-xs text-faint">{t("portail.validations.proof")}</p>
            <ErrorNote error={respond.error} />
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-outline" onClick={() => setAnswer(null)}>
                {t("common.cancel")}
              </button>
              <button type="submit" className={answer.refusing ? "btn-primary" : "btn-accent"} disabled={respond.isPending}>
                {respond.isPending ? t("common.saving") : answer.refusing ? t("portail.validations.confirmRefuse") : t("portail.validations.approve")}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}

function Choices({ projectId, role }: { projectId: string; role: string }) {
  const choices = useProjectRows<FinishChoice>("portal_finish_choices", projectId, "position");
  const choose = useChooseOption(projectId);
  if (choices.isLoading) return <Spinner />;
  const canChoose = role === "client";
  return (
    <div className="space-y-4">
      <ErrorNote error={choices.error ?? choose.error} />
      {(choices.data ?? []).length === 0 && <EmptyState title={t("portail.space.noChoices")} />}
      {(choices.data ?? []).map((c) => {
        const open = canChoose && (c.status === "published" || c.status === "chosen");
        return (
          <Card key={c.id}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="font-semibold">{c.title}</div>
                {c.deadline && <div className="text-xs text-muted">{t("portail.choices.deadlineOn", { date: fmtDate(c.deadline) })}</div>}
              </div>
              <Badge tone={choiceTone(c.status)}>{t(`portail.choices.statuses.${c.status}`)}</Badge>
            </div>
            {c.description && <p className="mt-2 text-sm text-muted">{c.description}</p>}
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {(c.options ?? []).map((o) => {
                const chosen = c.chosen_option_id === o.id;
                return (
                  <button key={o.id} type="button" disabled={!open || choose.isPending || chosen} onClick={() => window.confirm(t("portail.choices.chooseConfirm", { label: o.label })) && choose.mutate({ choice: c.id, option: o.id })} className={`rounded-xl border p-3 text-left text-sm transition-colors ${chosen ? "border-ok bg-ok/10" : open ? "border-line hover:border-accent" : "border-line opacity-80"}`}>
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="font-medium">{o.label}</span>
                      <span className="num shrink-0 text-xs">{priceLabel(o)}</span>
                    </span>
                    {o.description && <span className="mt-0.5 block text-xs text-muted">{o.description}</span>}
                    {chosen && (
                      <span className="mt-1.5 flex items-center gap-1 text-xs font-medium text-ok">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {t("portail.choices.yourChoice")}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            {open && <p className="mt-2 text-xs text-faint">{c.status === "chosen" ? t("portail.choices.canChange") : t("portail.choices.pick")}</p>}
            {c.status === "confirmed" && <p className="mt-2 text-xs text-muted">{t("portail.choices.confirmedNote")}</p>}
          </Card>
        );
      })}
    </div>
  );
}

function Messages({ projectId, role }: { projectId: string; role: string }) {
  const { userId } = useAuth();
  const messages = useProjectRows<Message>("messages", projectId, "created_at");
  const members = useProjectRows<PortalMember>("portal_project_members", projectId, "role");
  const send = useSendMessage(projectId, userId);
  const me = (members.data ?? []).find((m) => m.is_me);
  const shared = role === "client" ? "client_questions" : ["architect", "project_manager", "subcontractor", "coordinator", "engineer"].includes(role) ? "general" : null;
  const [thread, setThread] = useState<string | null>(null);
  const current = thread ?? shared ?? "direct";
  if (messages.isLoading || members.isLoading) return <Spinner />;
  const all = messages.data ?? [];
  const shown = current === "direct" ? all.filter((m) => m.member_id && m.member_id === me?.id) : all.filter((m) => m.thread === current && !m.member_id);
  return (
    <div className="space-y-3">
      <ErrorNote error={messages.error ?? members.error} />
      {shared && me && (
        <div className="flex gap-1.5">
          {[shared, "direct"].map((k) => (
            <button key={k} type="button" onClick={() => setThread(k)} className={`rounded-full border px-3 py-1.5 text-xs font-medium ${current === k ? "border-accent bg-accent/10 text-accent" : "border-line text-muted"}`}>
              {t(`portail.space.threads.${k}`)}
            </button>
          ))}
        </div>
      )}
      <Thread messages={shown} userId={userId} error={send.error} audience={t(`portail.space.audience.${current}`)} onSend={(body) => send.mutateAsync({ thread: current, member_id: current === "direct" ? (me?.id ?? null) : null, body })} />
    </div>
  );
}

function Minutes({ projectId }: { projectId: string }) {
  const minutes = useProjectRows<MeetingMinutes>("portal_meeting_minutes", projectId, "number", false);
  if (minutes.isLoading) return <Spinner />;
  return (
    <div className="space-y-4">
      <ErrorNote error={minutes.error} />
      {(minutes.data ?? []).length === 0 && <EmptyState title={t("portail.space.noMinutes")} />}
      {(minutes.data ?? []).map((m) => (
        <Card key={m.id} padded={false} title={t("portail.minutes.heading", { number: m.number, date: fmtDate(m.meeting_date) })}>
          <MinutesList minutes={m} />
        </Card>
      ))}
    </div>
  );
}

export function MemberProject({ project, section: raw }: { project: PortalProject; section: string }) {
  const { userId } = useAuth();
  const role = project.my_role;
  const sections = SECTIONS.filter((s) => s !== "choix" || CHOICE_ROLES.includes(role));
  const section: Section = (sections as readonly string[]).includes(raw) ? (raw as Section) : "avancement";
  const unread = (useNotifications(userId, project.id).data ?? []).filter((n) => !n.read_at).length;
  const base = `/espace/${project.id}`;
  return (
    <div>
      <Link to="/espace" className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-fg">
        <ArrowLeft className="h-4 w-4" />
        {t("portail.myProjects")}
      </Link>
      <div className="mb-4">
        <div className="text-xs text-muted">{project.org_name}</div>
        <h1 className="text-xl font-semibold">{project.name}</h1>
        <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted">
          <Badge tone="accent">{t(`projects.statuses.${project.status}`)}</Badge>
          <span>{t("portail.role", { role: role === "worker" ? t("roles.org.worker") : t(`roles.project.${role}`) })}</span>
          <span>
            {fmtDate(project.start_date)} → {fmtDate(project.planned_end_date)}
          </span>
        </div>
      </div>
      <TabBar>
        {sections.map((s) => (
          <Link key={s} to={s === "avancement" ? base : `${base}/${s}`} className={tabClass(section === s)}>
            {t(`portail.space.sections.${s}`)}
            {s === "notifications" && unread > 0 && <span className="num ml-1.5 rounded-full bg-accent px-1.5 py-px text-[11px] font-semibold text-white">{unread}</span>}
          </Link>
        ))}
      </TabBar>
      {section === "avancement" && <Progress projectId={project.id} />}
      {section === "planning" && <Planning projectId={project.id} />}
      {section === "documents" && <Documents projectId={project.id} role={role} />}
      {section === "validations" && <Validations projectId={project.id} />}
      {section === "choix" && <Choices projectId={project.id} role={role} />}
      {section === "messages" && <Messages projectId={project.id} role={role} />}
      {section === "pv" && <Minutes projectId={project.id} />}
      {section === "notifications" && <NotificationsPanel projectId={project.id} />}
    </div>
  );
}
