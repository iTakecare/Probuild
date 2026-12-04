/**
 * Après l'attribution : le sous-traitant retenu, son bon de commande, ses documents exigés, et pour chaque offre
 * non retenue un message prêt à envoyer. L'expéditeur décide un par un : rien ne part automatiquement (§ 4.8).
 */
import { useState } from "react";
import { Link } from "react-router-dom";
import { Check, Mail, Undo2 } from "lucide-react";
import { t } from "@/i18n";
import { useCurrentOrg } from "@/app/org";
import type { Partner, Project } from "@/domain/types";
import { Badge, Card, ErrorNote } from "@/components/ui";
import { fmtDateTime, fmtEur, todayIso } from "@/lib/format";
import { useMarkAwardNotified, useMarkNotified, usePartnerDocuments, useProjectOrders, useProjectRequirements } from "./api";
import { currentOffer, requirementState } from "./logic";
import { awardMessage, mailto, refusalMessage } from "./messages";
import { SendEmailButton } from "@/components/email";
import { COMPLIANCE_TONE, CopyButton, ORDER_TONE } from "./shared";
import type { Tender, TenderInvitation, TenderOffer } from "./types";

export function AwardSummary({ project, tender, invitations, offers, partners, base, canEdit, lotName, onUndo }: {
  project: Project;
  tender: Tender;
  invitations: TenderInvitation[];
  offers: TenderOffer[];
  partners: Partner[];
  base: string;
  canEdit: boolean;
  lotName: string;
  /** Annuler l'attribution (rouvre la consultation). */
  onUndo: () => void;
}) {
  const org = useCurrentOrg();
  const orders = useProjectOrders(project.id);
  const requirements = useProjectRequirements(project.id);
  const docs = usePartnerDocuments(org.id);
  const notify = useMarkNotified();
  const notifyWinner = useMarkAwardNotified();
  const [open, setOpen] = useState<string | null>(null);

  const partnerById = new Map(partners.map((p) => [p.id, p]));
  const winner = invitations.find((i) => i.status === "awarded");
  const offer = offers.find((o) => o.id === tender.awarded_offer_id) ?? (winner ? currentOffer(offers, winner.id) : null);
  const order = (orders.data ?? []).find((o) => o.tender_offer_id === tender.awarded_offer_id);
  const reqs = (requirements.data ?? []).filter((r) => r.partner_id === winner?.partner_id);
  const others = invitations.filter((i) => i.status === "not_retained");
  const today = todayIso();
  const states = reqs.map((r) => ({ r, ...requirementState(r, docs.data ?? [], today) }));
  const blocking = states.filter((s) => s.state === "missing" || s.state === "expired" || s.state === "to_validate").length;

  const winnerPartner = partnerById.get(winner?.partner_id ?? "");
  const context = { orgName: org.name, projectName: project.name, projectCity: project.city, tenderTitle: tender.title, deadline: tender.deadline };
  const winnerMessage = awardMessage({ ...context, contact: winnerPartner?.contact_name ?? "" }, fmtEur(offer ? Number(offer.total) : null), lotName);

  return (
    <Card
      title={t("consultations.awarded.title")}
      actions={
        canEdit && (
          <button type="button" className="btn-ghost h-8 px-3 text-xs text-bad" onClick={onUndo}>
            <Undo2 className="h-3.5 w-3.5" />
            {t("consultations.awarded.undo")}
          </button>
        )
      }
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-base font-semibold">{partnerById.get(winner?.partner_id ?? "")?.name ?? "—"}</div>
            <div className="text-xs text-muted">{tender.awarded_at ? t("consultations.awarded.on", { date: fmtDateTime(tender.awarded_at) }) : ""}</div>
          </div>
          <div className="num text-xl font-semibold">{fmtEur(offer ? Number(offer.total) : null)}</div>
        </div>

        {winner && (
          <div className="rounded-xl border border-line px-3 py-3 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                {winner.awarded_notified_at ? <Badge tone="ok">{t("consultations.awarded.notifiedOn", { date: fmtDateTime(winner.awarded_notified_at) })}</Badge> : <Badge tone="warn">{t("consultations.awarded.toNotify")}</Badge>}
                <Badge tone="info">{t("consultations.awarded.inTeam")}</Badge>
              </div>
              <button type="button" className="btn-ghost text-xs" onClick={() => setOpen(open === winner.id ? null : winner.id)}>
                {open === winner.id ? t("common.close") : t("consultations.awarded.winnerMessage")}
              </button>
            </div>
            {open === winner.id && (
              <div className="mt-3 space-y-2">
                <textarea className="input h-auto py-2" rows={8} readOnly value={winnerMessage.body} onFocus={(e) => e.currentTarget.select()} />
                <div className="flex flex-wrap items-start gap-2">
                  {winnerPartner?.email && canEdit && (
                    <SendEmailButton
                      draft={{ orgId: org.id, projectId: project.id, kind: "consultation_attribution", to: winnerPartner.email, toName: winnerPartner.contact_name ?? "", subject: winnerMessage.subject, body: winnerMessage.body }}
                      onSent={() => !winner.awarded_notified_at && notifyWinner.mutate(winner.id)}
                    />
                  )}
                  <CopyButton text={winnerMessage.body} label={t("consultations.link.copyMessage")} />
                  {winnerPartner?.email && (
                    <a className="btn-outline" href={mailto(winnerPartner.email, winnerMessage.subject, winnerMessage.body)}>
                      <Mail className="h-4 w-4" />
                      {t("consultations.link.openMail")}
                    </a>
                  )}
                  {canEdit && !winner.awarded_notified_at && (
                    <button type="button" className="btn-accent" disabled={notifyWinner.isPending} onClick={() => notifyWinner.mutate(winner.id)}>
                      <Check className="h-4 w-4" />
                      {t("consultations.awarded.markNotified")}
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-line p-3 text-sm">
            <div className="eyebrow mb-1">{t("consultations.awarded.order")}</div>
            {order ? (
              <div className="flex flex-wrap items-center gap-2">
                <span className="num font-medium">{order.number}</span>
                <span className="num">{fmtEur(Number(order.amount))}</span>
                <Badge tone={ORDER_TONE[order.status]}>{t(`consultations.orderStatuses.${order.status}`)}</Badge>
                <Link to={`${base}/commandes`} className="text-xs underline">
                  {t("common.open")}
                </Link>
              </div>
            ) : (
              <span className="text-muted">{t("consultations.awarded.noOrder")}</span>
            )}
          </div>
          <div className="rounded-xl border border-line p-3 text-sm">
            <div className="eyebrow mb-1">{t("consultations.awarded.documents")}</div>
            {states.length === 0 ? (
              <span className="text-muted">{t("consultations.awarded.noDocuments")}</span>
            ) : (
              <div className="flex flex-wrap items-center gap-1.5">
                {states.map((s) => (
                  <Badge key={s.r.id} tone={COMPLIANCE_TONE[s.state]}>
                    {t(`consultations.docKinds.${s.r.kind}`)} · {t(`consultations.docStates.${s.state}`)}
                  </Badge>
                ))}
                <Link to={`${base}/documents`} className="text-xs underline">
                  {t("common.open")}
                </Link>
              </div>
            )}
            {blocking > 0 && <p className="mt-2 text-xs text-bad">{t("consultations.awarded.blocking", { n: blocking })}</p>}
          </div>
        </div>

        {others.length > 0 && (
          <div>
            <div className="eyebrow mb-2">{t("consultations.awarded.others", { n: others.length })}</div>
            <ul className="divide-y divide-line/70 rounded-xl border border-line">
              {others.map((inv) => {
                const partner = partnerById.get(inv.partner_id);
                const message = refusalMessage({ ...context, contact: partner?.contact_name ?? "" });
                return (
                  <li key={inv.id} className="px-3 py-3 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium">{partner?.name ?? "—"}</span>
                        {inv.not_retained_notified_at ? <Badge tone="ok">{t("consultations.awarded.notifiedOn", { date: fmtDateTime(inv.not_retained_notified_at) })}</Badge> : <Badge tone="warn">{t("consultations.awarded.toNotify")}</Badge>}
                      </div>
                      <button type="button" className="btn-ghost text-xs" onClick={() => setOpen(open === inv.id ? null : inv.id)}>
                        {open === inv.id ? t("common.close") : t("consultations.awarded.message")}
                      </button>
                    </div>
                    {open === inv.id && (
                      <div className="mt-3 space-y-2">
                        <textarea className="input h-auto py-2" rows={8} readOnly value={message.body} onFocus={(e) => e.currentTarget.select()} />
                        <div className="flex flex-wrap items-start gap-2">
                          {partner?.email && canEdit && (
                            <SendEmailButton
                              draft={{ orgId: org.id, projectId: project.id, kind: "consultation_refus", to: partner.email, toName: partner.contact_name ?? "", subject: message.subject, body: message.body }}
                              onSent={() => !inv.not_retained_notified_at && notify.mutate(inv.id)}
                            />
                          )}
                          <CopyButton text={message.body} label={t("consultations.link.copyMessage")} />
                          {partner?.email && (
                            <a className="btn-outline" href={mailto(partner.email, message.subject, message.body)}>
                              <Mail className="h-4 w-4" />
                              {t("consultations.link.openMail")}
                            </a>
                          )}
                          {canEdit && !inv.not_retained_notified_at && (
                            <button type="button" className="btn-accent" disabled={notify.isPending} onClick={() => notify.mutate(inv.id)}>
                              <Check className="h-4 w-4" />
                              {t("consultations.awarded.markNotified")}
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
            <p className="mt-2 text-xs text-faint">{t("consultations.awarded.othersHint")}</p>
          </div>
        )}
        <ErrorNote error={orders.error ?? requirements.error ?? notify.error ?? notifyWinner.error} />
      </div>
    </Card>
  );
}
