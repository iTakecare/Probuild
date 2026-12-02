/**
 * Validations formelles : une demande, des options, les rôles qui doivent répondre. Chaque réponse garde sa valeur de preuve :
 * qui, quand, sur quelle version, par quel moyen (compte ou lien personnel). La base seule enregistre les réponses.
 */
import { useMemo, useState, type FormEvent } from "react";
import { BadgeCheck, Link2, Pencil, Plus, RefreshCcw, Send, Trash2 } from "lucide-react";
import { t } from "@/i18n";
import { useOrg } from "@/app/org";
import { useProjectMembers } from "@/app/api";
import { fmtDate, fmtDateTime, fmtEur } from "@/lib/format";
import type { Project, ProjectRole } from "@/domain/types";
import { Badge, Card, EmptyState, ErrorNote, Field, Modal, Spinner } from "@/components/ui";
import { useDeleteRow, useSaveRow, useValidationLink, useValidationRequests, useValidationResponses } from "./api";
import { VALIDATION_KINDS, validationTone, type ValidationOption, type ValidationRequest } from "./types";
import { LinkBox, tokenUrl } from "./invitations";

const VALIDATOR_ROLES: ProjectRole[] = ["client", "architect", "project_manager", "subcontractor", "engineer", "coordinator"];
interface Draft {
  id?: string;
  kind: string;
  title: string;
  description: string;
  options: ValidationOption[];
  required_roles: ProjectRole[];
  due_date: string;
}
const blank: Draft = { kind: "plan", title: "", description: "", options: [], required_roles: ["client"], due_date: "" };
const num = (v: string) => (v.trim() === "" ? null : Number(v.replace(",", ".")));

export function ValidationsPanel({ project }: { project: Project }) {
  const { canEdit } = useOrg();
  const requests = useValidationRequests(project.id);
  const responses = useValidationResponses(project.id);
  const members = useProjectMembers(project.id);
  const save = useSaveRow<ValidationRequest>("validation_requests", project.id);
  const remove = useDeleteRow("validation_requests", project.id);
  const link = useValidationLink(project.id);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [linkFor, setLinkFor] = useState<{ request: ValidationRequest; memberId: string; url: string | null } | null>(null);

  const memberOf = useMemo(() => new Map((members.data ?? []).map((m) => [m.id, m])), [members.data]);
  const responsesOf = (id: string) => (responses.data ?? []).filter((r) => r.request_id === id);
  const optionLabel = (r: ValidationRequest, key: string | null) => (key ? ((r.options ?? []).find((o) => o.key === key)?.label ?? key) : "");

  const submit = (e: FormEvent, publish: boolean) => {
    e.preventDefault();
    if (!draft) return;
    const options = draft.options.filter((o) => o.label.trim()).map((o, i) => ({ ...o, key: o.key || `o${i + 1}-${Date.now().toString(36)}`, label: o.label.trim() }));
    save.mutate({ id: draft.id, kind: draft.kind, title: draft.title.trim(), description: draft.description.trim(), options, required_roles: draft.required_roles, due_date: draft.due_date || null, ...(draft.id ? (publish ? { status: "pending" } : {}) : { status: publish ? "pending" : "draft" }) }, { onSuccess: () => setDraft(null) });
  };
  const makeLink = (request: ValidationRequest, memberId: string) => {
    setLinkFor({ request, memberId, url: null });
    link.mutate({ request: request.id, member: memberId }, { onSuccess: (token) => setLinkFor({ request, memberId, url: tokenUrl(token as string) }) });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="max-w-2xl text-sm text-muted">{t("portail.validations.intro")}</p>
        {canEdit && (
          <button type="button" className="btn-accent" onClick={() => setDraft({ ...blank })}>
            <Plus className="h-4 w-4" />
            {t("portail.validations.add")}
          </button>
        )}
      </div>
      <ErrorNote error={requests.error ?? responses.error ?? remove.error ?? (draft ? null : save.error)} />
      {requests.isLoading ? (
        <Spinner />
      ) : (requests.data ?? []).length === 0 ? (
        <EmptyState icon={<BadgeCheck className="h-8 w-8" />} title={t("portail.validations.empty")} body={t("portail.validations.emptyBody")} />
      ) : (
        (requests.data ?? []).map((r) => {
          const rs = responsesOf(r.id);
          const roles = r.required_roles ?? [];
          const validators = (members.data ?? []).filter((m) => m.status !== "removed" && roles.includes(m.role));
          // Une demande née d'un avenant ou d'un devis se modifie depuis son écran : ici on la suit et on remet les liens.
          const own = !r.target_type;
          return (
            <Card key={r.id} padded={false}>
              <div className="px-5 py-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs text-muted">
                      {t(`portail.validations.kinds.${(VALIDATION_KINDS as readonly string[]).includes(r.kind) ? r.kind : "other"}`)} · {t("portail.validations.version", { version: r.target_version })}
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
                <div className="mt-3 text-xs text-muted">
                  {t("portail.validations.requiredRoles")} : {roles.map((x) => t(`roles.project.${x}`)).join(", ") || "—"}
                </div>
              </div>

              <div className="border-t border-line/70 px-5 py-3">
                <div className="eyebrow mb-2">{t("portail.validations.responses")}</div>
                {rs.length === 0 ? (
                  <p className="text-sm text-muted">{t("portail.validations.noResponse")}</p>
                ) : (
                  <ul className="space-y-2 text-sm">
                    {rs.map((x) => (
                      <li key={x.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                        <Badge tone={x.decision === "approved" ? "ok" : "bad"}>{t(`portail.validations.decisions.${x.decision}`)}</Badge>
                        <span className="font-medium">{x.responder_name || "—"}</span>
                        <span className="text-xs text-muted">
                          {[x.role ? t(`roles.project.${x.role}`) : "", fmtDateTime(x.responded_at), t("portail.validations.version", { version: x.target_version }), x.via ? t(`portail.validations.via.${x.via}`) : "", optionLabel(r, x.chosen_option)].filter(Boolean).join(" · ")}
                        </span>
                        {x.reason && <span className="w-full text-xs italic text-muted">« {x.reason} »</span>}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {canEdit && (
                <div className="flex flex-wrap items-center gap-2 border-t border-line/70 px-5 py-3">
                  {r.status === "draft" && (
                    <button type="button" className="btn-accent h-8 px-3 text-xs" onClick={() => save.mutate({ id: r.id, status: "pending" })}>
                      <Send className="h-3.5 w-3.5" />
                      {t("portail.validations.publish")}
                    </button>
                  )}
                  {r.status === "pending" &&
                    validators.filter((m) => !rs.some((x) => x.member_id === m.id && x.target_version === r.target_version)).map((m) => (
                      <button key={m.id} type="button" className="btn-outline h-8 px-3 text-xs" onClick={() => makeLink(r, m.id)}>
                        <Link2 className="h-3.5 w-3.5" />
                        {t("portail.validations.linkFor", { name: m.display_name || t(`roles.project.${m.role}`) })}
                      </button>
                    ))}
                  {!own && <span className="text-xs text-muted">{t("portail.validations.managedElsewhere")}</span>}
                  {own && (r.status === "refused" || r.status === "approved" || r.status === "pending") && (
                    <button type="button" className="btn-outline h-8 px-3 text-xs" onClick={() => window.confirm(t("portail.validations.newVersionConfirm")) && save.mutate({ id: r.id, target_version: r.target_version + 1, status: "pending", chosen_option: null, closed_at: null })}>
                      <RefreshCcw className="h-3.5 w-3.5" />
                      {t("portail.validations.newVersion")}
                    </button>
                  )}
                  <div className="ml-auto flex gap-1">
                    {own && (r.status === "draft" || r.status === "pending") && (
                      <button type="button" className="btn-ghost h-8 w-8 px-0" onClick={() => setDraft({ id: r.id, kind: r.kind, title: r.title, description: r.description, options: r.options ?? [], required_roles: roles, due_date: r.due_date ?? "" })} aria-label={t("common.edit")} title={t("common.edit")}>
                        <Pencil className="h-4 w-4" />
                      </button>
                    )}
                    {!own ? null : r.status === "draft" ? (
                      <button type="button" className="btn-ghost h-8 w-8 px-0 text-bad" onClick={() => window.confirm(t("portail.validations.deleteConfirm")) && remove.mutate(r.id)} aria-label={t("common.delete")} title={t("common.delete")}>
                        <Trash2 className="h-4 w-4" />
                      </button>
                    ) : (
                      r.status === "pending" && (
                        <button type="button" className="btn-ghost h-8 px-2.5 text-xs text-bad" onClick={() => window.confirm(t("portail.validations.cancelConfirm")) && save.mutate({ id: r.id, status: "cancelled" })}>
                          {t("portail.validations.cancel")}
                        </button>
                      )
                    )}
                  </div>
                </div>
              )}
            </Card>
          );
        })
      )}

      <Modal open={!!draft} onClose={() => setDraft(null)} title={draft?.id ? t("portail.validations.edit") : t("portail.validations.add")} wide>
        {draft && (
          <form onSubmit={(e) => submit(e, false)} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label={t("portail.validations.kind")}>
                <select className="input" value={draft.kind} onChange={(e) => setDraft({ ...draft, kind: e.target.value })}>
                  {VALIDATION_KINDS.map((k) => (
                    <option key={k} value={k}>
                      {t(`portail.validations.kinds.${k}`)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t("portail.validations.title")} className="sm:col-span-2">
                <input className="input" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} required />
              </Field>
            </div>
            <Field label={t("portail.validations.description")}>
              <textarea className="input h-24 py-2" value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
            </Field>
            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-muted">
                {t("portail.validations.options")}
                <button type="button" className="btn-ghost h-7 px-2 text-xs" onClick={() => setDraft({ ...draft, options: [...draft.options, { key: "", label: "" }] })}>
                  <Plus className="h-3.5 w-3.5" />
                  {t("portail.validations.addOption")}
                </button>
              </div>
              {draft.options.length === 0 && <p className="text-xs text-faint">{t("portail.validations.optionsHelp")}</p>}
              <div className="space-y-2">
                {draft.options.map((o, i) => {
                  const set = (patch: Partial<ValidationOption>) => setDraft({ ...draft, options: draft.options.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
                  return (
                    <div key={i} className="grid grid-cols-[1fr_auto] gap-2 sm:grid-cols-[1fr_7rem_6rem_auto]">
                      <input className="input" placeholder={t("portail.validations.optionLabel")} value={o.label} onChange={(e) => set({ label: e.target.value })} aria-label={t("portail.validations.optionLabel")} />
                      <input className="input num hidden sm:block" inputMode="decimal" placeholder={t("portail.validations.optionPrice")} defaultValue={o.price_delta ?? ""} onBlur={(e) => set({ price_delta: num(e.target.value) })} aria-label={t("portail.validations.optionPrice")} />
                      <input className="input num hidden sm:block" inputMode="numeric" placeholder={t("portail.validations.optionDelay")} defaultValue={o.delay_days ?? ""} onBlur={(e) => set({ delay_days: num(e.target.value) })} aria-label={t("portail.validations.optionDelay")} />
                      <button type="button" className="btn-ghost h-10 w-10 px-0 text-bad" onClick={() => setDraft({ ...draft, options: draft.options.filter((_x, j) => j !== i) })} aria-label={t("common.remove")}>
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <div className="mb-1.5 text-xs font-medium text-muted">{t("portail.validations.requiredRoles")}</div>
                <div className="grid gap-1.5">
                  {VALIDATOR_ROLES.map((r) => (
                    <label key={r} className="flex items-center gap-2 text-sm">
                      <input type="checkbox" checked={draft.required_roles.includes(r)} onChange={(e) => setDraft({ ...draft, required_roles: e.target.checked ? [...draft.required_roles, r] : draft.required_roles.filter((x) => x !== r) })} />
                      {t(`roles.project.${r}`)}
                    </label>
                  ))}
                </div>
              </div>
              <Field label={t("portail.validations.dueDate")} hint={t("portail.validations.dueHelp")}>
                <input className="input" type="date" value={draft.due_date} onChange={(e) => setDraft({ ...draft, due_date: e.target.value })} />
              </Field>
            </div>
            <ErrorNote error={save.error} />
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" className="btn-outline" onClick={() => setDraft(null)}>
                {t("common.cancel")}
              </button>
              <button type="submit" className="btn-outline" disabled={save.isPending || draft.required_roles.length === 0}>
                {t("portail.validations.saveDraft")}
              </button>
              <button type="button" className="btn-accent" disabled={save.isPending || draft.required_roles.length === 0 || !draft.title.trim()} onClick={(e) => submit(e, true)}>
                <Send className="h-4 w-4" />
                {t("portail.validations.saveAndPublish")}
              </button>
            </div>
          </form>
        )}
      </Modal>

      <Modal open={!!linkFor} onClose={() => { setLinkFor(null); link.reset(); }} title={t("portail.validations.linkTitle")}>
        {linkFor && (
          <div className="space-y-3">
            <ErrorNote error={link.error} />
            {!linkFor.url && !link.error && <Spinner />}
            {linkFor.url && (
              <>
                <p className="text-sm">{t("portail.validations.linkBody", { name: memberOf.get(linkFor.memberId)?.display_name ?? "—" })}</p>
                <LinkBox url={linkFor.url} email={memberOf.get(linkFor.memberId)?.email || undefined} subject={t("portail.validations.mailSubject", { title: linkFor.request.title })} body={t("portail.validations.mailBody", { project: project.name, title: linkFor.request.title })} mail={{ orgId: project.org_id, projectId: project.id, kind: "validation" }} />
                <p className="text-xs text-muted">{t("portail.validations.linkNote")}</p>
              </>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
