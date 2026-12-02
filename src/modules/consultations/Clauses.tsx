/** Bibliothèque de clauses générales de l'entreprise (§ 5.3) : sous-traitance, pénalités, nettoyage, sécurité, horaires… choisies appel d'offres par appel d'offres. */
import { useState, type FormEvent } from "react";
import { Pencil, Plus, ScrollText, Trash2 } from "lucide-react";
import { t } from "@/i18n";
import { useOrg } from "@/app/org";
import { Badge, EmptyState, ErrorNote, Field, Modal, Spinner } from "@/components/ui";
import { useClauses, useDeleteClause, useSaveClause } from "./api";
import { Check2 } from "./shared";
import type { Clause } from "./types";

type Draft = Pick<Clause, "category" | "title" | "body" | "active"> & { id?: string };

export function Clauses({ orgId }: { orgId: string }) {
  const { canEditCosts } = useOrg();
  const clauses = useClauses(orgId);
  const save = useSaveClause(orgId);
  const remove = useDeleteClause(orgId);
  const [draft, setDraft] = useState<Draft | null>(null);
  const list = clauses.data ?? [];
  const categories = [...new Set(list.map((c) => c.category).filter(Boolean))];

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!draft || !draft.title.trim()) return;
    save.mutate({ ...draft, title: draft.title.trim(), category: draft.category.trim(), ...(draft.id ? {} : { position: list.length }) }, { onSuccess: () => setDraft(null) });
  };

  const newButton = canEditCosts && (
    <button type="button" className="btn-accent" onClick={() => setDraft({ category: "", title: "", body: "", active: true })}>
      <Plus className="h-4 w-4" />
      {t("consultations.clauses.add")}
    </button>
  );

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-sm text-muted">{t("consultations.clauses.intro")}</p>
        {newButton}
      </div>
      <ErrorNote error={clauses.error ?? remove.error} />
      {clauses.isLoading ? (
        <Spinner />
      ) : list.length === 0 ? (
        <EmptyState icon={<ScrollText className="h-8 w-8" />} title={t("consultations.clauses.empty")} body={t("consultations.clauses.emptyBody")} action={newButton || undefined} />
      ) : (
        <div className="card divide-y divide-line/70 overflow-hidden">
          {list.map((c) => (
            <div key={c.id} className="flex flex-wrap items-start gap-x-4 gap-y-2 px-5 py-3.5">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{c.title}</span>
                  {c.category && <Badge>{c.category}</Badge>}
                  {!c.active && <Badge tone="warn">{t("consultations.clauses.inactive")}</Badge>}
                </div>
                {c.body && <p className="mt-1 line-clamp-3 whitespace-pre-line text-sm text-muted">{c.body}</p>}
              </div>
              {canEditCosts && (
                <div className="flex gap-1">
                  <button type="button" className="btn-ghost h-9 w-9 px-0" aria-label={t("common.edit")} onClick={() => setDraft({ id: c.id, category: c.category, title: c.title, body: c.body, active: c.active })}>
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button type="button" className="btn-ghost h-9 w-9 px-0 text-bad" aria-label={t("common.delete")} disabled={remove.isPending} onClick={() => window.confirm(t("consultations.clauses.deleteConfirm")) && remove.mutate(c.id)}>
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      {draft && (
        <Modal
          open
          wide
          onClose={() => setDraft(null)}
          title={draft.id ? t("consultations.clauses.edit") : t("consultations.clauses.add")}
          footer={
            <>
              <button type="button" className="btn-ghost" onClick={() => setDraft(null)}>
                {t("common.cancel")}
              </button>
              <button type="submit" form="clause-form" className="btn-accent" disabled={save.isPending || !draft.title.trim()}>
                {save.isPending ? t("common.saving") : t("common.save")}
              </button>
            </>
          }
        >
          <form id="clause-form" onSubmit={submit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t("consultations.clauses.titleField")}>
                <input className="input" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} required autoFocus />
              </Field>
              <Field label={t("consultations.clauses.category")} hint={t("consultations.clauses.categoryHint")}>
                <input className="input" list="clause-categories" value={draft.category} onChange={(e) => setDraft({ ...draft, category: e.target.value })} />
                <datalist id="clause-categories">
                  {categories.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </Field>
            </div>
            <Field label={t("consultations.clauses.body")}>
              <textarea className="input h-auto py-2" rows={8} value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} />
            </Field>
            <Check2 checked={draft.active} onChange={(active) => setDraft({ ...draft, active })}>
              {t("consultations.clauses.active")}
            </Check2>
            <ErrorNote error={save.error} />
          </form>
        </Modal>
      )}
    </>
  );
}
