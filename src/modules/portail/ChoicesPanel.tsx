/** Choix des finitions : l'entreprise propose des options (incluse ou avec supplément), le client choisit dans son espace, l'entreprise confirme. */
import { useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Palette, Pencil, Plus, Send, Trash2 } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { run } from "@/lib/db";
import { t } from "@/i18n";
import { useOrg } from "@/app/org";
import { fmtDate, fmtDateTime, fmtEur } from "@/lib/format";
import type { Project } from "@/domain/types";
import { Badge, Card, EmptyState, ErrorNote, Field, Modal, Spinner } from "@/components/ui";
import { useDeleteRow, useFinishChoices, useFinishOptions, useSaveRow } from "./api";
import { choiceTone, type FinishChoice, type FinishOption } from "./types";

interface OptionDraft {
  id?: string;
  label: string;
  description: string;
  is_included: boolean;
  price_delta: string;
}
interface Draft {
  id?: string;
  title: string;
  description: string;
  deadline: string;
  options: OptionDraft[];
}

export const priceLabel = (o: { is_included: boolean; price_delta: number | string | null }) => {
  const n = Number(o.price_delta ?? 0);
  if (o.is_included || !n) return t("portail.choices.included");
  return `${n > 0 ? "+ " : "− "}${fmtEur(Math.abs(n))}`;
};

export function ChoicesPanel({ project }: { project: Project }) {
  const { canEdit } = useOrg();
  const qc = useQueryClient();
  const choices = useFinishChoices(project.id);
  const options = useFinishOptions(project.id);
  const save = useSaveRow<FinishChoice>("finish_choices", project.id);
  const remove = useDeleteRow("finish_choices", project.id, ["finish_options"]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const optionsOf = (id: string) => (options.data ?? []).filter((o) => o.choice_id === id);
  const toDraft = (c: FinishChoice): Draft => ({ id: c.id, title: c.title, description: c.description, deadline: c.deadline ?? "", options: optionsOf(c.id).map((o) => ({ id: o.id, label: o.label, description: o.description, is_included: o.is_included, price_delta: o.price_delta ? String(Number(o.price_delta)) : "" })) });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    setBusy(true);
    setError(null);
    try {
      const base = { title: draft.title.trim(), description: draft.description.trim(), deadline: draft.deadline || null };
      const choice = draft.id
        ? await run<FinishChoice>(supabase.from("finish_choices").update(base).eq("id", draft.id).select().single())
        : await run<FinishChoice>(supabase.from("finish_choices").insert({ ...base, project_id: project.id, position: (choices.data ?? []).length }).select().single());
      const kept = draft.options.filter((o) => o.label.trim());
      const gone = optionsOf(choice.id).filter((o) => !kept.some((k) => k.id === o.id));
      for (const o of gone) await run(supabase.from("finish_options").delete().eq("id", o.id).select("id"));
      for (const [position, o] of kept.entries()) {
        const values = { label: o.label.trim(), description: o.description.trim(), is_included: o.is_included, price_delta: o.is_included ? 0 : Number(o.price_delta.replace(",", ".")) || 0, position };
        if (o.id) await run(supabase.from("finish_options").update(values).eq("id", o.id).select("id"));
        else await run(supabase.from("finish_options").insert({ ...values, choice_id: choice.id, project_id: project.id }).select("id"));
      }
      await Promise.all(["finish_choices", "finish_options"].map((k) => qc.invalidateQueries({ queryKey: [k, project.id] })));
      setDraft(null);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="max-w-2xl text-sm text-muted">{t("portail.choices.intro")}</p>
        {canEdit && (
          <button type="button" className="btn-accent" onClick={() => setDraft({ title: "", description: "", deadline: "", options: [{ label: "", description: "", is_included: true, price_delta: "" }, { label: "", description: "", is_included: false, price_delta: "" }] })}>
            <Plus className="h-4 w-4" />
            {t("portail.choices.add")}
          </button>
        )}
      </div>
      <ErrorNote error={choices.error ?? options.error ?? save.error ?? remove.error} />
      {choices.isLoading || options.isLoading ? (
        <Spinner />
      ) : (choices.data ?? []).length === 0 ? (
        <EmptyState icon={<Palette className="h-8 w-8" />} title={t("portail.choices.empty")} body={t("portail.choices.emptyBody")} />
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {(choices.data ?? []).map((c) => (
            <Card key={c.id} padded={false}>
              <div className="px-5 py-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold">{c.title}</div>
                    {c.deadline && <div className="text-xs text-muted">{t("portail.choices.deadlineOn", { date: fmtDate(c.deadline) })}</div>}
                  </div>
                  <Badge tone={choiceTone(c.status)}>{t(`portail.choices.statuses.${c.status}`)}</Badge>
                </div>
                {c.description && <p className="mt-2 text-sm text-muted">{c.description}</p>}
                <ul className="mt-3 space-y-1.5">
                  {optionsOf(c.id).map((o: FinishOption) => (
                    <li key={o.id} className={`flex items-baseline justify-between gap-3 rounded-lg px-3 py-2 text-sm ${c.chosen_option_id === o.id ? "bg-ok/10 ring-1 ring-ok/40" : "bg-surface-2"}`}>
                      <span className="min-w-0">
                        <span className="font-medium">{o.label}</span>
                        {o.description && <span className="block text-xs text-muted">{o.description}</span>}
                      </span>
                      <span className="num shrink-0 text-xs">{priceLabel(o)}</span>
                    </li>
                  ))}
                </ul>
                {c.chosen_at && <p className="mt-2 text-xs text-muted">{t("portail.choices.chosenBy", { name: c.chosen_by_name || "—", date: fmtDateTime(c.chosen_at) })}</p>}
              </div>
              {canEdit && (
                <div className="flex flex-wrap items-center gap-2 border-t border-line/70 px-5 py-3">
                  {c.status === "draft" && (
                    <button type="button" className="btn-accent h-8 px-3 text-xs" disabled={optionsOf(c.id).length < 2} title={optionsOf(c.id).length < 2 ? t("portail.choices.needTwo") : undefined} onClick={() => save.mutate({ id: c.id, status: "published" })}>
                      <Send className="h-3.5 w-3.5" />
                      {t("portail.choices.publish")}
                    </button>
                  )}
                  {c.status === "chosen" && (
                    <button type="button" className="btn-accent h-8 px-3 text-xs" onClick={() => save.mutate({ id: c.id, status: "confirmed" })}>
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {t("portail.choices.confirm")}
                    </button>
                  )}
                  <div className="ml-auto flex gap-1">
                    {c.status !== "confirmed" && (
                      <button type="button" className="btn-ghost h-8 w-8 px-0" onClick={() => setDraft(toDraft(c))} aria-label={t("common.edit")} title={t("common.edit")}>
                        <Pencil className="h-4 w-4" />
                      </button>
                    )}
                    {c.status === "draft" && (
                      <button type="button" className="btn-ghost h-8 w-8 px-0 text-bad" onClick={() => window.confirm(t("portail.choices.deleteConfirm", { title: c.title })) && remove.mutate(c.id)} aria-label={t("common.delete")} title={t("common.delete")}>
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}

      <Modal open={!!draft} onClose={() => setDraft(null)} title={draft?.id ? t("portail.choices.edit") : t("portail.choices.add")} wide>
        {draft && (
          <form onSubmit={(e) => void submit(e)} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label={t("portail.choices.title")} className="sm:col-span-2">
                <input className="input" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} required placeholder={t("portail.choices.titleExample")} />
              </Field>
              <Field label={t("portail.choices.deadline")}>
                <input className="input" type="date" value={draft.deadline} onChange={(e) => setDraft({ ...draft, deadline: e.target.value })} />
              </Field>
            </div>
            <Field label={t("portail.choices.description")}>
              <textarea className="input h-20 py-2" value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
            </Field>
            <fieldset>
              <legend className="mb-1.5 flex w-full items-center justify-between text-xs font-medium text-muted">
                {t("portail.choices.options")}
                <button type="button" className="btn-ghost h-7 px-2 text-xs" onClick={() => setDraft({ ...draft, options: [...draft.options, { label: "", description: "", is_included: false, price_delta: "" }] })}>
                  <Plus className="h-3.5 w-3.5" />
                  {t("portail.choices.addOption")}
                </button>
              </legend>
              <div className="space-y-2">
                {draft.options.map((o, i) => {
                  const set = (patch: Partial<OptionDraft>) => setDraft({ ...draft, options: draft.options.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
                  return (
                    <div key={i} className="space-y-2 rounded-xl border border-line/70 p-3">
                      <div className="grid grid-cols-[1fr_auto] gap-2">
                        <input className="input" placeholder={t("portail.choices.optionLabel")} value={o.label} onChange={(e) => set({ label: e.target.value })} aria-label={t("portail.choices.optionLabel")} />
                        <button type="button" className="btn-ghost h-10 w-10 px-0 text-bad" onClick={() => setDraft({ ...draft, options: draft.options.filter((_x, j) => j !== i) })} aria-label={t("common.remove")}>
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                      <input className="input" placeholder={t("portail.choices.optionDescription")} value={o.description} onChange={(e) => set({ description: e.target.value })} aria-label={t("portail.choices.optionDescription")} />
                      <div className="flex flex-wrap items-center gap-3 text-sm">
                        <label className="flex items-center gap-2">
                          <input type="checkbox" checked={o.is_included} onChange={(e) => set({ is_included: e.target.checked })} />
                          {t("portail.choices.includedInPrice")}
                        </label>
                        {!o.is_included && <input className="input num h-9 w-36" inputMode="decimal" placeholder={t("portail.choices.priceDelta")} value={o.price_delta} onChange={(e) => set({ price_delta: e.target.value })} aria-label={t("portail.choices.priceDelta")} />}
                      </div>
                    </div>
                  );
                })}
              </div>
            </fieldset>
            <ErrorNote error={error} />
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-outline" onClick={() => setDraft(null)}>
                {t("common.cancel")}
              </button>
              <button type="submit" className="btn-accent" disabled={busy}>
                {busy ? t("common.saving") : t("common.save")}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
