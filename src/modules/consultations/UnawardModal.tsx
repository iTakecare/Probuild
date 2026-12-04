/**
 * Annulation d'une attribution : la consultation est rouverte pour consulter d'autres entreprises et attribuer à nouveau.
 * Ce que l'attribution avait déclenché est défait (bon de commande annulé, coût budgété d'avant, équipe du chantier),
 * et le sous-traitant qui avait été retenu peut être prévenu par e-mail.
 */
import { useState } from "react";
import { t } from "@/i18n";
import { useCurrentOrg } from "@/app/org";
import type { Partner, Project } from "@/domain/types";
import { ErrorNote, Field, Modal } from "@/components/ui";
import { errorMessage } from "@/lib/db";
import { sendEmail, useEmailConfigured } from "@/components/email";
import { useProjectOrders, useUnaward } from "./api";
import { unawardMessage } from "./messages";
import { Check2 } from "./shared";
import type { Tender } from "./types";

export function UnawardModal({ project, tender, partner, wasNotified, onClose }: { project: Project; tender: Tender; partner: Partner | null; wasNotified: boolean; onClose: () => void }) {
  const org = useCurrentOrg();
  const orders = useProjectOrders(project.id);
  const emailOn = useEmailConfigured();
  const unaward = useUnaward(tender);
  // L'offre retenue est notée à l'ouverture : après l'annulation, la consultation n'en a plus.
  const [offerId] = useState(tender.awarded_offer_id);
  const [reason, setReason] = useState("");
  const email = partner?.email?.trim() ?? "";
  const canNotify = !!emailOn.data && email !== "";
  // Par défaut, on ne prévient de l'annulation que celui à qui l'attribution avait été annoncée.
  const [notify, setNotify] = useState(wasNotified);
  const [notifyError, setNotifyError] = useState<string | null>(null);
  const name = partner?.name ?? "—";
  const order = (orders.data ?? []).find((o) => o.tender_offer_id === offerId && o.status !== "cancelled");

  const confirm = async () => {
    try {
      await unaward.mutateAsync(reason.trim());
    } catch {
      return; // l'erreur est affichée sous le formulaire
    }
    if (notify && canNotify) {
      const message = unawardMessage({ orgName: org.name, projectName: project.name, projectCity: project.city, tenderTitle: tender.title, deadline: tender.deadline, contact: partner?.contact_name ?? "" });
      try {
        await sendEmail({ orgId: org.id, projectId: project.id, kind: "consultation_annulation", to: email, toName: partner?.contact_name ?? "", subject: message.subject, body: message.body });
      } catch (e) {
        setNotifyError(errorMessage(e));
        return;
      }
    }
    onClose();
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={t("consultations.awarded.undoTitle", { name })}
      footer={
        <>
          <button type="button" className="btn-ghost" onClick={onClose}>
            {t(notifyError ? "common.close" : "consultations.awarded.undoKeep")}
          </button>
          {!notifyError && (
            <button type="button" className="btn-accent" disabled={unaward.isPending} onClick={() => void confirm()}>
              {unaward.isPending ? t("common.saving") : t("consultations.awarded.undoConfirm")}
            </button>
          )}
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-sm">{t("consultations.awarded.undoBody")}</p>
        <div>
          <div className="eyebrow mb-1.5">{t("consultations.awarded.undoEffects")}</div>
          <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
            {order && <li>{t("consultations.awarded.undoOrder", { number: order.number })}</li>}
            <li>{t("consultations.awarded.undoBudget")}</li>
            <li>{t("consultations.awarded.undoTeam", { name })}</li>
            <li>{t("consultations.awarded.undoDocs")}</li>
          </ul>
        </div>
        <Field label={t("consultations.awarded.undoReason")}>
          <textarea className="input h-auto py-2" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
        {canNotify && (
          <Check2 checked={notify} onChange={setNotify}>
            {t("consultations.awarded.undoNotify", { name })}
            <span className="block text-xs text-muted">{email}</span>
          </Check2>
        )}
        {notifyError && <div className="rounded-xl border border-warn/40 bg-warn/10 px-3 py-2 text-sm">{t("email.failed")} {notifyError}</div>}
        <ErrorNote error={unaward.error ?? orders.error} />
      </div>
    </Modal>
  );
}
