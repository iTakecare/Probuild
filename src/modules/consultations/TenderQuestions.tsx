/** Questions des consultés et réponses (§ 4.5) : privées par défaut, visibles de tous sans le nom du demandeur en mode marché public. */
import { useState } from "react";
import { t } from "@/i18n";
import type { Partner } from "@/domain/types";
import { Badge, Card, ErrorNote, Spinner } from "@/components/ui";
import { fmtDateTime } from "@/lib/format";
import { useAnswerQuestion } from "./api";
import type { Tender, TenderInvitation, TenderItem, TenderQuestion } from "./types";

export function QuestionsCard({ tender, questions, invitations, tenderItems, partnerById, loading, error, canEdit }: {
  tender: Tender;
  questions: TenderQuestion[];
  invitations: TenderInvitation[];
  tenderItems: TenderItem[];
  partnerById: Map<string, Partner>;
  loading: boolean;
  error: unknown;
  canEdit: boolean;
}) {
  const answer = useAnswerQuestion(tender.id);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState<string | null>(null);
  const open = questions.filter((q) => !q.answered_at).length;
  const who = (q: TenderQuestion) => partnerById.get(invitations.find((i) => i.id === q.invitation_id)?.partner_id ?? "")?.name ?? "—";
  const item = (q: TenderQuestion) => tenderItems.find((i) => i.id === q.tender_item_id);

  return (
    <Card title={t("consultations.qa.title", { n: questions.length })} actions={open > 0 ? <Badge tone="warn">{t("consultations.qa.open", { n: open })}</Badge> : undefined} padded={false}>
      {loading ? (
        <Spinner />
      ) : (
        <>
          {error ? (
            <div className="p-5">
              <ErrorNote error={error} />
            </div>
          ) : null}
          {questions.length === 0 && <p className="px-5 py-4 text-sm text-muted">{t("consultations.qa.empty")}</p>}
          <ul className="divide-y divide-line/70">
            {questions.map((q) => {
              const it = item(q);
              const writing = !q.answered_at || editing === q.id;
              const value = drafts[q.id] ?? q.answer;
              return (
                <li key={q.id} className="px-5 py-4 text-sm">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                    <span className="font-medium text-fg">{who(q)}</span>
                    <span>{fmtDateTime(q.asked_at)}</span>
                    {it && <span>{t("consultations.qa.about", { item: [it.code, it.label].filter(Boolean).join(" ") })}</span>}
                  </div>
                  <p className="mt-1 whitespace-pre-line">{q.question}</p>
                  {q.answered_at && !writing && (
                    <div className="mt-2 rounded-xl bg-surface-2 px-3 py-2">
                      <p className="whitespace-pre-line">{q.answer}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-muted">
                        <span>{t("consultations.qa.answeredOn", { date: fmtDateTime(q.answered_at) })}</span>
                        {canEdit && (
                          <button type="button" className="underline" onClick={() => setEditing(q.id)}>
                            {t("common.edit")}
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                  {writing && canEdit && (
                    <div className="mt-2 space-y-2">
                      <textarea className="input h-auto py-2" rows={3} value={value} placeholder={t("consultations.qa.placeholder")} onChange={(e) => setDrafts((d) => ({ ...d, [q.id]: e.target.value }))} />
                      <button
                        type="button"
                        className="btn-outline"
                        disabled={!value.trim() || answer.isPending}
                        onClick={() => answer.mutate({ id: q.id, answer: value.trim() }, { onSuccess: () => setEditing(null) })}
                      >
                        {t("consultations.qa.answer")}
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          {answer.error ? (
            <div className="px-5 pb-4">
              <ErrorNote error={answer.error} />
            </div>
          ) : null}
          <p className="border-t border-line/70 px-5 py-3 text-xs text-faint">{tender.public_qa ? t("consultations.qa.publicHint") : t("consultations.qa.privateHint")}</p>
        </>
      )}
    </Card>
  );
}
