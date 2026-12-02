/**
 * Messages prêts à envoyer (invitation, relance, offre non retenue). BuildFlow n'envoie rien lui-même :
 * l'utilisateur copie le texte ou l'ouvre dans sa messagerie, et décide un par un (§ 4.8).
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

export const mailto = (email: string, subject: string, body: string) => `mailto:${email.trim().replace(/[?&#\s]/g, encodeURIComponent)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
