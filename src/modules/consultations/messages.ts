/**
 * Messages prêts à envoyer (invitation, relance, offre retenue, offre non retenue, attribution annulée).
 * Rien ne part sans une décision de l'utilisateur : il envoie par BuildFlow, copie le texte ou l'ouvre dans sa messagerie (§ 4.8).
 */
import { t } from "@/i18n";
import { fmtDateTime } from "@/lib/format";

export interface MessageContext {
  orgName: string;
  projectName: string;
  projectCity: string;
  tenderTitle: string;
  deadline: string | null;
  contact: string;
}

const base = (c: MessageContext) => ({
  org: c.orgName,
  project: c.projectCity ? `${c.projectName} (${c.projectCity})` : c.projectName,
  title: c.tenderTitle,
  hello: c.contact ? t("consultations.msg.helloName", { name: c.contact }) : t("consultations.msg.hello"),
  deadline: c.deadline ? t("consultations.msg.deadline", { date: fmtDateTime(c.deadline) }) : t("consultations.msg.noDeadline"),
});

export function invitationMessage(c: MessageContext, link: string, reminder: boolean) {
  const p = { ...base(c), link };
  return reminder
    ? { subject: t("consultations.msg.reminderSubject", p), body: t("consultations.msg.reminderBody", p) }
    : { subject: t("consultations.msg.inviteSubject", p), body: t("consultations.msg.inviteBody", p) };
}

export function refusalMessage(c: MessageContext) {
  const p = base(c);
  return { subject: t("consultations.msg.refusalSubject", p), body: t("consultations.msg.refusalBody", p) };
}

/** Au sous-traitant retenu : son offre est acceptée, avec le montant et le lot. */
export function awardMessage(c: MessageContext, amount: string, lot: string) {
  // Le lot n'est cité que s'il dit autre chose que le titre de la consultation.
  const sameAsTitle = lot.trim().toLowerCase() === c.tenderTitle.trim().toLowerCase();
  const p = { ...base(c), amount, lot: lot && !sameAsTitle ? t("consultations.msg.awardLot", { lot }) : "" };
  return { subject: t("consultations.msg.awardSubject", p), body: t("consultations.msg.awardBody", p) };
}

/** Au sous-traitant qui avait été retenu : l'attribution est annulée. */
export function unawardMessage(c: MessageContext) {
  const p = base(c);
  return { subject: t("consultations.msg.unawardSubject", p), body: t("consultations.msg.unawardBody", p) };
}

export const mailto = (email: string, subject: string, body: string) => `mailto:${email.trim().replace(/[?&#\s]/g, encodeURIComponent)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
