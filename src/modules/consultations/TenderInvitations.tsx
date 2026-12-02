/**
 * Sous-traitants consultés : lien personnel (remis une seule fois par la base), message prêt à envoyer, relances dues.
 * Aucun e-mail ne part de BuildFlow : l'utilisateur copie le lien ou ouvre sa messagerie.
 */
import { useState } from "react";
import { AlarmClock, Link2, Mail, Plus, Trash2 } from "lucide-react";
import { t } from "@/i18n";
import { useCurrentOrg } from "@/app/org";
import type { Partner, Project } from "@/domain/types";
import { Badge, Card, ErrorNote, Field, Modal, Spinner } from "@/components/ui";
import { fmtDateTime, fmtEur } from "@/lib/format";
import { useAddInvitations, useInviteLink, useRemoveInvitation } from "./api";
import { currentOffer, pendingChange, reminderDue } from "./logic";
import { invitationMessage, mailto } from "./messages";
import { SendEmailButton } from "@/components/email";
import { CopyButton, INVITATION_TONE } from "./shared";
import type { Tender, TenderInvitation, TenderOffer } from "./types";

interface LinkState {
  invitation: TenderInvitation;
  url: string;
  reminder: boolean;
}

export function InvitationsCard({ project, tender, invitations, offers, partners, loading, error, canEdit, hasItems }: {
  project: Project;
  tender: Tender;
  invitations: TenderInvitation[];
  offers: TenderOffer[];
  partners: Partner[];
  loading: boolean;
  error: unknown;
  canEdit: boolean;
  hasItems: boolean;
}) {
  const link = useInviteLink(tender.id);
  const add = useAddInvitations(tender);
  const remove = useRemoveInvitation();
  const [shown, setShown] = useState<LinkState | null>(null);
  const [adding, setAdding] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  const partnerById = new Map(partners.map((p) => [p.id, p]));
  const invited = new Set(invitations.map((i) => i.partner_id));
  const addable = partners.filter((p) => p.kind === "subcontractor" && p.status !== "archived" && !invited.has(p.id));

  const makeLink = (invitation: TenderInvitation) => {
    const reminder = invitation.status === "invited" || invitation.status === "viewed";
    setBusy(invitation.id);
    link.mutate(
      { invitationId: invitation.id, reminder: reminder ? { count: invitation.reminder_count } : undefined },
      { onSuccess: (url) => setShown({ invitation, url, reminder }), onSettled: () => setBusy(null) },
    );
  };

  return (
    <Card title={t("consultations.inv.title", { n: invitations.length })} padded={false}>
      {loading ? (
        <Spinner />
      ) : (
        <>
          {error ? (
            <div className="p-5">
              <ErrorNote error={error} />
            </div>
          ) : null}
          {invitations.length === 0 && <p className="px-5 py-4 text-sm text-muted">{t("consultations.inv.empty")}</p>}
          <ul className="divide-y divide-line/70">
            {invitations.map((inv) => {
              const partner = partnerById.get(inv.partner_id);
              const offer = currentOffer(offers, inv.id);
              const change = pendingChange(offers, inv.id);
              const due = reminderDue(tender, inv);
              return (
                <li key={inv.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{partner?.name ?? "—"}</span>
                      <Badge tone={INVITATION_TONE[inv.status]}>{t(`consultations.invStatuses.${inv.status}`)}</Badge>
                      {offer?.is_late && <Badge tone="warn">{t("consultations.late")}</Badge>}
                      {offer?.is_partial && <Badge tone="warn">{t("consultations.partial")}</Badge>}
                      {change && <Badge tone="info">{t("consultations.changePending")}</Badge>}
                      {due && (
                        <Badge tone="warn">
                          <AlarmClock className="mr-1 h-3 w-3" />
                          {t("consultations.inv.reminderDue")}
                        </Badge>
                      )}
                    </div>
                    <div className="mt-1 flex flex-wrap gap-x-3 text-xs text-muted">
                      {inv.sent_at && <span>{t("consultations.inv.sentOn", { date: fmtDateTime(inv.sent_at) })}</span>}
                      {inv.viewed_at && <span>{t("consultations.inv.viewedOn", { date: fmtDateTime(inv.viewed_at) })}</span>}
                      {inv.reminder_count > 0 && <span>{t("consultations.inv.reminders", { n: inv.reminder_count })}</span>}
                      {inv.clauses_accepted_at && <span>{t("consultations.inv.clausesAccepted", { name: inv.clauses_accepted_by, date: fmtDateTime(inv.clauses_accepted_at) })}</span>}
                      {inv.status === "declined" && <span>{inv.declined_reason ? t("consultations.inv.declinedReason", { reason: inv.declined_reason }) : t("consultations.inv.declined")}</span>}
                    </div>
                  </div>
                  {offer && (
                    <div className="text-right">
                      <div className="num text-sm font-semibold">{fmtEur(Number(offer.total))}</div>
                      <div className="text-xs text-muted">{t("consultations.inv.offerOn", { date: fmtDateTime(offer.submitted_at) })}</div>
                    </div>
                  )}
                  {canEdit && (
                    <div className="flex gap-2">
                      <button type="button" className="btn-outline" onClick={() => makeLink(inv)} disabled={busy === inv.id || !hasItems} title={hasItems ? undefined : t("consultations.inv.noItems")}>
                        <Link2 className="h-4 w-4" />
                        {inv.status === "draft" ? t("consultations.inv.invite") : inv.status === "invited" || inv.status === "viewed" ? t("consultations.inv.remind") : t("consultations.inv.newLink")}
                      </button>
                      {inv.status === "draft" && (
                        <button type="button" className="btn-ghost h-10 w-10 px-0 text-bad" onClick={() => remove.mutate(inv.id)} aria-label={t("common.remove")} disabled={remove.isPending}>
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          {(link.error || add.error || remove.error) && (
            <div className="px-5 pb-4">
              <ErrorNote error={link.error ?? add.error ?? remove.error} />
            </div>
          )}
          {canEdit && addable.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 border-t border-line/70 px-5 py-3.5">
              <select className="input w-auto min-w-[14rem] flex-1 sm:flex-none" value={adding} onChange={(e) => setAdding(e.target.value)} aria-label={t("consultations.inv.add")}>
                <option value="">{t("consultations.inv.choose")}</option>
                {addable.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <button type="button" className="btn-outline" disabled={!adding || add.isPending} onClick={() => add.mutate([adding], { onSuccess: () => setAdding("") })}>
                <Plus className="h-4 w-4" />
                {t("consultations.inv.add")}
              </button>
            </div>
          )}
          <p className="border-t border-line/70 px-5 py-3 text-xs text-faint">{t("consultations.inv.hint")}</p>
        </>
      )}
      {shown && <LinkModal state={shown} project={project} tender={tender} partner={partnerById.get(shown.invitation.partner_id) ?? null} onClose={() => setShown(null)} />}
    </Card>
  );
}

function LinkModal({ state, project, tender, partner, onClose }: { state: LinkState; project: Project; tender: Tender; partner: Partner | null; onClose: () => void }) {
  const org = useCurrentOrg();
  const initial = invitationMessage({ orgName: org.name, projectName: project.name, projectCity: project.city, tenderTitle: tender.title, deadline: tender.deadline, contact: partner?.contact_name ?? "" }, state.url, state.reminder);
  const [body, setBody] = useState(initial.body);
  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={t(state.reminder ? "consultations.link.titleReminder" : "consultations.link.title", { name: partner?.name ?? "" })}
      footer={
        <button type="button" className="btn-accent" onClick={onClose}>
          {t("consultations.link.done")}
        </button>
      }
    >
      <div className="space-y-4">
        <p className="text-sm text-muted">{t("consultations.link.once")}</p>
        <Field label={t("consultations.link.url")}>
          <div className="flex flex-wrap gap-2">
            <input className="input min-w-0 flex-1" readOnly value={state.url} onFocus={(e) => e.currentTarget.select()} />
            <CopyButton text={state.url} label={t("consultations.link.copyUrl")} />
          </div>
        </Field>
        <Field label={t("consultations.link.message")} hint={t("consultations.link.noMail")}>
          <textarea className="input h-auto py-2" rows={10} value={body} onChange={(e) => setBody(e.target.value)} />
        </Field>
        <div className="flex flex-wrap items-start gap-2">
          {partner?.email && <SendEmailButton draft={{ orgId: org.id, projectId: project.id, kind: state.reminder ? "consultation_relance" : "consultation", to: partner.email, toName: partner.contact_name ?? "", subject: initial.subject, body }} />}
          <CopyButton text={body} label={t("consultations.link.copyMessage")} />
          {partner?.email && (
            <a className="btn-outline" href={mailto(partner.email, initial.subject, body)}>
              <Mail className="h-4 w-4" />
              {t("consultations.link.openMail")}
            </a>
          )}
        </div>
      </div>
    </Modal>
  );
}
