/**
 * Fiche d'un appel d'offres : consultés et liens personnels, questions, demandes de modification,
 * tableau comparatif, attribution et suites (bon de commande, documents exigés, offres non retenues).
 */
import { useMemo, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Ban, Lock, LockOpen, Settings2, Trash2 } from "lucide-react";
import { t } from "@/i18n";
import { useCurrentOrg, useOrg } from "@/app/org";
import { useItems, useLots, usePartners } from "@/app/api";
import type { Project } from "@/domain/types";
import { Badge, Card, EmptyState, ErrorNote, Field, Modal, Spinner, Stat } from "@/components/ui";
import { fmtDateTime, fmtEur, fmtNum, fmtPct } from "@/lib/format";
import { VoiceDictation, VoiceNoteList } from "@/components/VoiceDictation";
import { useTenderVoiceNotes } from "@/lib/voice";
import { useClauses, useDeleteTender, useTender, useTenderClauseIds, useTenderInvitations, useTenderItems, useTenderOfferItems, useTenderOffers, useTenderQuestions, useUpdateTender } from "./api";
import { buildComparison, isOverdue, type ComparisonColumn } from "./logic";
import { Check2, fromLocalInput, parseNum, TENDER_TONE, toLocalInput } from "./shared";
import type { Tender } from "./types";
import { InvitationsCard } from "./TenderInvitations";
import { QuestionsCard } from "./TenderQuestions";
import { ChangesCard } from "./TenderChanges";
import { ComparisonTable } from "./ComparisonTable";
import { AwardModal } from "./AwardModal";
import { AwardSummary } from "./AwardSummary";
import { UnawardModal } from "./UnawardModal";

export function TenderDetail({ project, base }: { project: Project; base: string }) {
  const { tenderId = "" } = useParams();
  const org = useCurrentOrg();
  const { canEditCosts } = useOrg();
  const navigate = useNavigate();
  const tender = useTender(tenderId);
  const tenderItems = useTenderItems(tenderId);
  const invitations = useTenderInvitations(tenderId);
  const offers = useTenderOffers(tenderId);
  const offerIds = useMemo(() => (offers.data ?? []).map((o) => o.id), [offers.data]);
  const offerItems = useTenderOfferItems(tenderId, offerIds);
  const questions = useTenderQuestions(tenderId);
  const partners = usePartners(org.id);
  const projectItems = useItems(project.id);
  const lots = useLots(project.id);
  const clauses = useClauses(org.id);
  const clauseIds = useTenderClauseIds(tenderId);
  const update = useUpdateTender();
  const remove = useDeleteTender();
  const [settings, setSettings] = useState(false);
  const [awarding, setAwarding] = useState<ComparisonColumn | null>(null);
  // Annulation d'attribution en cours : le sous-traitant concerné, noté avant que la consultation ne soit rouverte.
  const [undoing, setUndoing] = useState<{ partnerId: string; wasNotified: boolean } | null>(null);

  const comparison = useMemo(
    () => (tender.data ? buildComparison(tender.data, tenderItems.data ?? [], invitations.data ?? [], offers.data ?? [], offerItems.data ?? [], projectItems.data ?? []) : null),
    [tender.data, tenderItems.data, invitations.data, offers.data, offerItems.data, projectItems.data],
  );

  const back = (
    <Link to={base} className="mb-3 inline-flex items-center gap-1 text-xs text-muted hover:text-fg">
      <ArrowLeft className="h-3.5 w-3.5" />
      {t("consultations.sub.tenders")}
    </Link>
  );

  if (tender.isLoading) return <Spinner />;
  if (tender.error) return <ErrorNote error={tender.error} />;
  const td = tender.data;
  if (!td || td.project_id !== project.id) return <EmptyState title={t("consultations.notFound")} action={<Link to={base} className="btn-outline">{t("common.back")}</Link>} />;

  const partnerById = new Map((partners.data ?? []).map((p) => [p.id, p]));
  const lot = (lots.data ?? []).find((l) => l.id === td.lot_id);
  const open = td.status === "draft" || td.status === "sent" || td.status === "closed";
  const editable = canEditCosts && open;
  const inv = invitations.data ?? [];
  const answered = inv.filter((i) => i.status === "submitted" || i.status === "awarded" || i.status === "not_retained").length;
  // Les colonnes sont triées : offres complètes d'abord, de la moins chère à la plus chère.
  const best = comparison?.columns.find((c) => c.complete);
  const tenderClauses = (clauses.data ?? []).filter((c) => (clauseIds.data ?? []).includes(c.id));
  const setStatus = (status: Tender["status"]) => update.mutate({ id: td.id, status });
  const destroy = () => {
    if (window.confirm(t("consultations.detail.deleteConfirm"))) remove.mutate(td.id, { onSuccess: () => navigate(base) });
  };

  return (
    <>
      {back}
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold">{td.title}</h2>
            <Badge tone={TENDER_TONE[td.status]}>{t(`consultations.statuses.${td.status}`)}</Badge>
            {isOverdue(td) && <Badge tone="warn">{t("consultations.deadlinePassed")}</Badge>}
          </div>
          <div className="mt-1 flex flex-wrap gap-x-3 text-xs text-muted">
            {td.number && <span className="num">{td.number}</span>}
            {lot && <span>{[lot.code, lot.name].filter(Boolean).join(" · ")}</span>}
            <span>{t(`consultations.origins.${td.origin}`)}</span>
            <span>{td.deadline ? t("consultations.deadlineOn", { date: fmtDateTime(td.deadline) }) : t("consultations.noDeadline")}</span>
          </div>
        </div>
        {canEditCosts && (
          <div className="flex flex-wrap gap-2">
            {open && (
              <button type="button" className="btn-outline" onClick={() => setSettings(true)}>
                <Settings2 className="h-4 w-4" />
                {t("consultations.detail.settings")}
              </button>
            )}
            {td.status === "sent" && (
              <button type="button" className="btn-outline" onClick={() => setStatus("closed")} disabled={update.isPending}>
                <Lock className="h-4 w-4" />
                {t("consultations.detail.close")}
              </button>
            )}
            {td.status === "closed" && (
              <button type="button" className="btn-outline" onClick={() => setStatus("sent")} disabled={update.isPending}>
                <LockOpen className="h-4 w-4" />
                {t("consultations.detail.reopen")}
              </button>
            )}
            {(td.status === "sent" || td.status === "closed") && (
              <button type="button" className="btn-ghost text-bad" onClick={() => window.confirm(t("consultations.detail.cancelConfirm")) && setStatus("cancelled")} disabled={update.isPending}>
                <Ban className="h-4 w-4" />
                {t("consultations.detail.cancel")}
              </button>
            )}
            {(td.status === "draft" || td.status === "cancelled") && (
              <button type="button" className="btn-ghost text-bad" onClick={destroy} disabled={remove.isPending}>
                <Trash2 className="h-4 w-4" />
                {t("common.delete")}
              </button>
            )}
          </div>
        )}
      </div>
      <ErrorNote error={update.error ?? remove.error} />
      {td.reopened_at && td.status !== "awarded" && (
        <div className="mb-5 rounded-xl border border-line bg-surface-2/60 px-4 py-2.5 text-sm">
          {t("consultations.awarded.reopened", { date: fmtDateTime(td.reopened_at) })}
          {td.reopened_reason && <span className="ml-1 text-muted">{t("consultations.awarded.reopenedReason", { reason: td.reopened_reason })}</span>}
        </div>
      )}

      <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label={t("consultations.detail.statInvited")} value={inv.length} hint={t("consultations.detail.statAnswered", { n: answered })} />
        <Stat label={t("consultations.detail.statBest")} value={best ? fmtEur(best.total) : "—"} hint={best ? (partnerById.get(best.invitation.partner_id)?.name ?? "") : t("consultations.detail.statBestNone")} />
        <Stat
          label={t("consultations.detail.statBudget")}
          value={fmtEur(comparison?.budgetTotal ?? null)}
          hint={best && best.vsBudgetPct !== null ? t("consultations.detail.statVsBudget", { pct: `${best.vsBudgetPct > 0 ? "+" : ""}${fmtNum(best.vsBudgetPct, 1)}` }) : t("consultations.detail.statBudgetHint")}
          tone={best && best.vsBudgetPct !== null ? (best.vsBudgetPct > 0 ? "bad" : "ok") : undefined}
        />
        <Stat
          label={t("consultations.detail.statMargin")}
          value={best ? fmtPct(best.marginPct) : "—"}
          hint={comparison?.maxPurchase != null ? t("consultations.detail.statMaxPurchase", { amount: fmtEur(comparison.maxPurchase), pct: fmtNum(Number(td.target_margin_pct), 1) }) : t("consultations.detail.statMarginHint")}
          tone={best && comparison?.maxPurchase != null ? (best.total > comparison.maxPurchase ? "bad" : "ok") : undefined}
        />
      </div>

      <div className="space-y-5">
        {td.status === "awarded" && (
          <AwardSummary
            project={project}
            tender={td}
            invitations={inv}
            offers={offers.data ?? []}
            partners={partners.data ?? []}
            base={base}
            canEdit={canEditCosts}
            lotName={lot?.name ?? ""}
            onUndo={() => {
              const winner = inv.find((i) => i.status === "awarded");
              setUndoing({ partnerId: winner?.partner_id ?? "", wasNotified: !!winner?.awarded_notified_at });
            }}
          />
        )}

        <InvitationsCard project={project} tender={td} invitations={inv} offers={offers.data ?? []} partners={partners.data ?? []} loading={invitations.isLoading} error={invitations.error} canEdit={editable} hasItems={(tenderItems.data ?? []).length > 0} />

        <ChangesCard tenderItems={tenderItems.data ?? []} invitations={inv} offers={offers.data ?? []} offerItems={offerItems.data ?? []} partnerById={partnerById} tenderId={td.id} canEdit={editable} />

        <QuestionsCard tender={td} questions={questions.data ?? []} invitations={inv} tenderItems={tenderItems.data ?? []} partnerById={partnerById} loading={questions.isLoading} error={questions.error} canEdit={canEditCosts} />

        <Card title={t("consultations.compare.title")} padded={false}>
          {offers.isLoading || offerItems.isLoading ? (
            <Spinner />
          ) : offers.error || offerItems.error ? (
            <div className="p-5">
              <ErrorNote error={offers.error ?? offerItems.error} />
            </div>
          ) : !comparison || comparison.columns.length === 0 ? (
            <p className="p-5 text-sm text-muted">{t("consultations.compare.empty")}</p>
          ) : (
            <ComparisonTable comparison={comparison} partnerById={partnerById} tender={td} onAward={editable ? setAwarding : undefined} />
          )}
        </Card>

        <Card title={t("consultations.detail.items", { n: (tenderItems.data ?? []).length })} padded={false}>
          {tenderItems.isLoading ? (
            <Spinner />
          ) : (
            <>
              {td.description && <p className="whitespace-pre-line border-b border-line/70 px-5 py-3 text-sm">{td.description}</p>}
              <ul className="divide-y divide-line/70">
                {(tenderItems.data ?? []).map((i) => (
                  <li key={i.id} className="px-5 py-3 text-sm">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                      <span>
                        {i.code && <span className="num mr-2 text-muted">{i.code}</span>}
                        <span className="font-medium">{i.label}</span>
                      </span>
                      <span className="num text-xs text-muted">
                        {fmtNum(Number(i.quantity), Number.isInteger(Number(i.quantity)) ? 0 : 2)} {i.unit}
                      </span>
                    </div>
                    {i.description && <p className="mt-1 whitespace-pre-line text-xs text-muted">{i.description}</p>}
                  </li>
                ))}
              </ul>
              <p className="border-t border-line/70 px-5 py-3 text-xs text-faint">{t("consultations.detail.itemsHint")}</p>
            </>
          )}
        </Card>

        {tenderClauses.length > 0 && (
          <Card title={t("consultations.detail.clauses", { n: tenderClauses.length })}>
            <ul className="space-y-1 text-sm">
              {tenderClauses.map((c) => (
                <li key={c.id}>
                  <span className="font-medium">{c.title}</span>
                  {c.category && <span className="ml-2 text-xs text-muted">{c.category}</span>}
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-muted">{td.clauses_acceptance_required ? t("consultations.detail.acceptanceOn") : t("consultations.detail.acceptanceOff")}</p>
          </Card>
        )}
      </div>

      {settings && <SettingsModal tender={td} onClose={() => setSettings(false)} />}
      {undoing && <UnawardModal project={project} tender={td} partner={partnerById.get(undoing.partnerId) ?? null} wasNotified={undoing.wasNotified} onClose={() => setUndoing(null)} />}
      {awarding && <AwardModal project={project} tender={td} column={awarding} partner={partnerById.get(awarding.invitation.partner_id) ?? null} lotName={lot?.name ?? ""} onClose={() => setAwarding(null)} />}
    </>
  );
}

/** Réglages modifiables tant que rien n'est attribué : délai, rythme des relances, marge visée, options. */
function SettingsModal({ tender, onClose }: { tender: Tender; onClose: () => void }) {
  const update = useUpdateTender();
  const [title, setTitle] = useState(tender.title);
  const [description, setDescription] = useState(tender.description);
  const qc = useQueryClient();
  const voiceNotes = useTenderVoiceNotes(tender.id);
  const addText = (text: string) => setDescription((d) => (d.trim() ? `${d.trim()}\n\n${text}` : text));
  const [deadline, setDeadline] = useState(toLocalInput(tender.deadline));
  const [reminder, setReminder] = useState(String(tender.reminder_every_days));
  const [margin, setMargin] = useState(tender.target_margin_pct === null ? "" : String(tender.target_margin_pct));
  const [publicQa, setPublicQa] = useState(tender.public_qa);
  const [partial, setPartial] = useState(tender.partial_allowed);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    update.mutate(
      {
        id: tender.id,
        title: title.trim() || tender.title,
        description: description.trim(),
        deadline: fromLocalInput(deadline),
        reminder_every_days: Math.max(1, Math.round(parseNum(reminder) ?? 1)),
        target_margin_pct: parseNum(margin),
        public_qa: publicQa,
        partial_allowed: partial,
      },
      { onSuccess: onClose },
    );
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={t("consultations.detail.settings")}
      footer={
        <>
          <button type="button" className="btn-ghost" onClick={onClose}>
            {t("common.cancel")}
          </button>
          <button type="submit" form="tender-settings" className="btn-accent" disabled={update.isPending}>
            {update.isPending ? t("common.saving") : t("common.save")}
          </button>
        </>
      }
    >
      <form id="tender-settings" onSubmit={submit} className="space-y-4">
        <Field label={t("consultations.form.title")}>
          <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} required />
        </Field>
        <Field label={t("consultations.form.description")}>
          <textarea className="input h-auto py-2" rows={description.length > 240 ? 8 : 3} value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        <div>
          <VoiceDictation
            orgId={tender.org_id}
            projectId={tender.project_id}
            context="tender_presentation"
            tenderId={tender.id}
            hint={{ title }}
            onNote={(note) => {
              qc.invalidateQueries({ queryKey: ["voice_notes"] });
              if (note.text) addText(note.text);
            }}
          />
          <VoiceNoteList notes={voiceNotes.data ?? []} hint={{ title }} onUse={(note) => addText(note.text)} onChange={() => qc.invalidateQueries({ queryKey: ["voice_notes"] })} />
        </div>
        <Field label={t("consultations.form.deadline")} hint={t("consultations.form.deadlineHint")}>
          <input type="datetime-local" className="input" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("consultations.form.reminder")}>
            <input className="input" inputMode="numeric" value={reminder} onChange={(e) => setReminder(e.target.value)} />
          </Field>
          <Field label={t("consultations.form.margin")}>
            <input className="input" inputMode="decimal" value={margin} onChange={(e) => setMargin(e.target.value)} placeholder={t("common.optional")} />
          </Field>
        </div>
        <Check2 checked={partial} onChange={setPartial}>
          {t("consultations.form.partial")}
        </Check2>
        <Check2 checked={publicQa} onChange={setPublicQa}>
          {t("consultations.form.publicQa")}
        </Check2>
        <ErrorNote error={update.error} />
      </form>
    </Modal>
  );
}
