/**
 * Attribution (§ 4.7, 5.4) : l'offre retenue, le bon de commande en brouillon (rien n'est envoyé), le coût attribué
 * reporté dans le budget du lot, et les documents obligatoires demandés au sous-traitant.
 * Un document manquant ou expiré n'empêche pas d'attribuer, mais il est signalé et doit être reconnu.
 */
import { useState } from "react";
import { AlertTriangle } from "lucide-react";
import { t } from "@/i18n";
import { useCurrentOrg } from "@/app/org";
import type { Partner } from "@/domain/types";
import { Badge, ErrorNote, Modal } from "@/components/ui";
import { fmtDate, fmtEur, fmtNum, todayIso } from "@/lib/format";
import { useAward, usePartnerDocuments } from "./api";
import { requirementState, type ComparisonColumn } from "./logic";
import { Check2, COMPLIANCE_TONE } from "./shared";
import { DOCUMENT_KINDS, type DocumentRequirement, type Tender } from "./types";

const DEFAULT_KINDS = ["onss_30bis", "fiscal_30bis", "rc_pro"];

export function AwardModal({ tender, column, partner, lotName, onClose }: { tender: Tender; column: ComparisonColumn; partner: Partner | null; lotName: string; onClose: () => void }) {
  const org = useCurrentOrg();
  const docs = usePartnerDocuments(org.id);
  const award = useAward(tender);
  const [createOrder, setCreateOrder] = useState(true);
  const [updateBudget, setUpdateBudget] = useState(true);
  const [kinds, setKinds] = useState<Set<string>>(new Set(DEFAULT_KINDS));
  const [aware, setAware] = useState(false);

  const today = todayIso();
  const stateOf = (kind: string) => requirementState({ partner_id: column.invitation.partner_id, kind, status: "requested", partner_document_id: null } as DocumentRequirement, docs.data ?? [], today);
  const blocking = [...kinds].filter((k) => ["missing", "expired", "to_validate"].includes(stateOf(k).state));
  const needsAck = blocking.length > 0 || !column.complete;

  const confirm = () => award.mutate({ offerId: column.offer.id, createOrder, updateBudget, documentKinds: [...kinds] }, { onSuccess: onClose });

  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={t("consultations.award.title", { name: partner?.name ?? "—" })}
      footer={
        <>
          <button type="button" className="btn-ghost" onClick={onClose}>
            {t("common.cancel")}
          </button>
          <button type="button" className="btn-accent" disabled={award.isPending || docs.isLoading || (needsAck && !aware)} onClick={confirm}>
            {award.isPending ? t("common.saving") : t("consultations.award.confirm")}
          </button>
        </>
      }
    >
      <div className="space-y-5">
        <div className="grid gap-3 rounded-xl bg-surface-2 p-4 text-sm sm:grid-cols-3">
          <div>
            <div className="eyebrow">{t("consultations.award.amount")}</div>
            <div className="num mt-1 text-lg font-semibold">{fmtEur(column.total)}</div>
          </div>
          <div>
            <div className="eyebrow">{t("consultations.compare.vsBudget")}</div>
            <div className="num mt-1 text-lg font-semibold">{column.vsBudgetPct === null ? "—" : `${column.vsBudgetPct > 0 ? "+" : ""}${fmtNum(column.vsBudgetPct, 1)} %`}</div>
          </div>
          <div>
            <div className="eyebrow">{t("consultations.compare.leadTime")}</div>
            <div className="num mt-1 text-lg font-semibold">{column.offer.lead_time_days != null ? t("consultations.days", { n: column.offer.lead_time_days }) : "—"}</div>
          </div>
        </div>

        {!column.complete && (
          <div className="flex items-start gap-2 rounded-xl border border-warn/40 bg-warn/10 px-3 py-2 text-sm">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warn" />
            <span>{t("consultations.award.partialWarning", { n: column.missingCount })}</span>
          </div>
        )}

        <fieldset className="space-y-1">
          <legend className="eyebrow mb-2">{t("consultations.award.effects")}</legend>
          <Check2 checked={createOrder} onChange={setCreateOrder}>
            {t("consultations.award.createOrder")}
            <span className="block text-xs text-muted">{t("consultations.award.createOrderHint")}</span>
          </Check2>
          <Check2 checked={updateBudget} onChange={setUpdateBudget}>
            {t("consultations.award.updateBudget", { lot: lotName || "—" })}
            <span className="block text-xs text-muted">{t("consultations.award.updateBudgetHint")}</span>
          </Check2>
        </fieldset>

        <fieldset>
          <legend className="eyebrow mb-2">{t("consultations.award.documents")}</legend>
          <div className="divide-y divide-line/70 rounded-xl border border-line">
            {DOCUMENT_KINDS.filter((k) => k !== "other").map((kind) => {
              const { state, doc } = stateOf(kind);
              return (
                <div key={kind} className="px-3 py-2">
                  <Check2
                    checked={kinds.has(kind)}
                    onChange={(on) => {
                      const next = new Set(kinds);
                      if (on) next.add(kind);
                      else next.delete(kind);
                      setKinds(next);
                    }}
                  >
                    <span className="flex flex-wrap items-center justify-between gap-2">
                      <span>{t(`consultations.docKinds.${kind}`)}</span>
                      <span className="flex items-center gap-2">
                        {doc?.expires_at && <span className="text-xs text-muted">{t("consultations.docs.expiresOn", { date: fmtDate(doc.expires_at) })}</span>}
                        <Badge tone={COMPLIANCE_TONE[state]}>{t(`consultations.docStates.${state}`)}</Badge>
                      </span>
                    </span>
                  </Check2>
                </div>
              );
            })}
          </div>
          <p className="mt-2 text-xs text-faint">{t("consultations.award.documentsHint")}</p>
        </fieldset>

        {blocking.length > 0 && (
          <div className="flex items-start gap-2 rounded-xl border border-bad/30 bg-bad/5 px-3 py-2 text-sm">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-bad" />
            <span>{t("consultations.award.blocking", { n: blocking.length, list: blocking.map((k) => t(`consultations.docKinds.${k}`)).join(", ") })}</span>
          </div>
        )}
        {needsAck && (
          <Check2 checked={aware} onChange={setAware}>
            {t("consultations.award.aware")}
          </Check2>
        )}
        <p className="text-xs text-muted">{t("consultations.award.nothingSent")}</p>
        <ErrorNote error={award.error ?? docs.error} />
      </div>
    </Modal>
  );
}
