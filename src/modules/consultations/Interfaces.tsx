/**
 * Matrice des interfaces (§ 5.2) : les tâches « entre deux métiers » (saignées, rebouchages, percements, nettoyage…)
 * et qui en répond. Modèle au niveau de l'entreprise (projectId null), repris puis ajusté chantier par chantier.
 * Chaque sous-traitant consulté voit, sur son lien, les lignes qui concernent son métier.
 */
import { useState, type FormEvent } from "react";
import { Copy, Pencil, Plus, Split, Trash2 } from "lucide-react";
import { t } from "@/i18n";
import { useOrg } from "@/app/org";
import { useTrades } from "@/app/api";
import { Badge, EmptyState, ErrorNote, Field, Modal, Spinner } from "@/components/ui";
import { useDeleteInterfaceTask, useInterfaceTasks, useSaveInterfaceTasks } from "./api";
import { Check2 } from "./shared";
import type { InterfaceTask } from "./types";

type Draft = Pick<InterfaceTask, "label" | "trade_ids" | "responsible" | "note"> & { id?: string };
const RESPONSIBLES: InterfaceTask["responsible"][] = ["trades", "general_contractor", "each_subcontractor"];

export function InterfaceMatrix({ orgId, projectId }: { orgId: string; projectId: string | null }) {
  const { canEdit } = useOrg();
  const rows = useInterfaceTasks(orgId, projectId);
  const model = useInterfaceTasks(orgId, null);
  const trades = useTrades(orgId);
  const save = useSaveInterfaceTasks(orgId);
  const remove = useDeleteInterfaceTask(orgId);
  const [draft, setDraft] = useState<Draft | null>(null);

  const tradeLabel = new Map((trades.data ?? []).map((x) => [x.id, x.label]));
  const list = rows.data ?? [];
  const missingFromModel = projectId ? (model.data ?? []).filter((m) => !list.some((r) => r.label.trim().toLowerCase() === m.label.trim().toLowerCase())) : [];

  const copyModel = () => save.mutate(missingFromModel.map((m, i) => ({ label: m.label, trade_ids: m.trade_ids, responsible: m.responsible, note: m.note, project_id: projectId, position: list.length + i })));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!draft || !draft.label.trim()) return;
    const { id, ...values } = draft;
    save.mutate([{ ...values, label: values.label.trim(), ...(id ? { id } : { project_id: projectId, position: list.length }) }], { onSuccess: () => setDraft(null) });
  };

  const actions = canEdit && (
    <div className="flex flex-wrap gap-2">
      {projectId && missingFromModel.length > 0 && (
        <button type="button" className="btn-outline" onClick={copyModel} disabled={save.isPending}>
          <Copy className="h-4 w-4" />
          {t("consultations.interfaces.copyModel", { n: missingFromModel.length })}
        </button>
      )}
      <button type="button" className="btn-accent" onClick={() => setDraft({ label: "", trade_ids: [], responsible: "trades", note: "" })}>
        <Plus className="h-4 w-4" />
        {t("consultations.interfaces.add")}
      </button>
    </div>
  );

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-sm text-muted">{projectId ? t("consultations.interfaces.introProject") : t("consultations.interfaces.introModel")}</p>
        {actions}
      </div>
      <ErrorNote error={rows.error ?? save.error ?? remove.error} />
      {rows.isLoading ? (
        <Spinner />
      ) : list.length === 0 ? (
        <EmptyState icon={<Split className="h-8 w-8" />} title={t("consultations.interfaces.empty")} body={projectId && missingFromModel.length > 0 ? t("consultations.interfaces.emptyWithModel") : t("consultations.interfaces.emptyBody")} />
      ) : (
        <div className="card divide-y divide-line/70 overflow-hidden">
          {list.map((r) => (
            <div key={r.id} className="flex flex-wrap items-start gap-x-4 gap-y-2 px-5 py-3.5">
              <div className="min-w-0 flex-1">
                <div className="font-medium">{r.label}</div>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <Badge tone={r.responsible === "general_contractor" ? "accent" : r.responsible === "each_subcontractor" ? "info" : "neutral"}>{t(`consultations.responsibles.${r.responsible}`)}</Badge>
                  {r.trade_ids.map((id) => (
                    <Badge key={id}>{tradeLabel.get(id) ?? "—"}</Badge>
                  ))}
                </div>
                {r.note && <p className="mt-1 text-xs text-muted">{r.note}</p>}
              </div>
              {canEdit && (
                <div className="flex gap-1">
                  <button type="button" className="btn-ghost h-9 w-9 px-0" aria-label={t("common.edit")} onClick={() => setDraft({ id: r.id, label: r.label, trade_ids: r.trade_ids, responsible: r.responsible, note: r.note })}>
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button type="button" className="btn-ghost h-9 w-9 px-0 text-bad" aria-label={t("common.delete")} disabled={remove.isPending} onClick={() => window.confirm(t("consultations.interfaces.deleteConfirm")) && remove.mutate(r.id)}>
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
          onClose={() => setDraft(null)}
          title={draft.id ? t("consultations.interfaces.edit") : t("consultations.interfaces.add")}
          footer={
            <>
              <button type="button" className="btn-ghost" onClick={() => setDraft(null)}>
                {t("common.cancel")}
              </button>
              <button type="submit" form="interface-form" className="btn-accent" disabled={save.isPending || !draft.label.trim()}>
                {save.isPending ? t("common.saving") : t("common.save")}
              </button>
            </>
          }
        >
          <form id="interface-form" onSubmit={submit} className="space-y-4">
            <Field label={t("consultations.interfaces.label")} hint={t("consultations.interfaces.labelHint")}>
              <input className="input" value={draft.label} onChange={(e) => setDraft({ ...draft, label: e.target.value })} required autoFocus />
            </Field>
            <Field label={t("consultations.interfaces.responsible")}>
              <select className="input" value={draft.responsible} onChange={(e) => setDraft({ ...draft, responsible: e.target.value as InterfaceTask["responsible"] })}>
                {RESPONSIBLES.map((r) => (
                  <option key={r} value={r}>
                    {t(`consultations.responsibles.${r}`)}
                  </option>
                ))}
              </select>
            </Field>
            <fieldset>
              <legend className="mb-1.5 block text-xs font-medium text-muted">{t("consultations.interfaces.trades")}</legend>
              <div className="grid max-h-56 gap-x-4 overflow-y-auto rounded-xl border border-line px-3 py-2 sm:grid-cols-2">
                {(trades.data ?? []).map((tr) => (
                  <Check2 key={tr.id} checked={draft.trade_ids.includes(tr.id)} onChange={(on) => setDraft({ ...draft, trade_ids: on ? [...draft.trade_ids, tr.id] : draft.trade_ids.filter((x) => x !== tr.id) })}>
                    {tr.label}
                  </Check2>
                ))}
              </div>
            </fieldset>
            <Field label={t("common.notes")}>
              <textarea className="input h-auto py-2" rows={2} value={draft.note} onChange={(e) => setDraft({ ...draft, note: e.target.value })} />
            </Field>
            <ErrorNote error={save.error} />
          </form>
        </Modal>
      )}
    </>
  );
}
