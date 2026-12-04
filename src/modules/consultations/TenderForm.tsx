/**
 * Nouvel appel d'offres (§ 4.2 à 4.4) : un lot, ses postes (description figée, identique pour tous, jamais de prix de vente),
 * les sous-traitants consultés choisis à la main, le délai de remise, les options et les clauses.
 */
import { useMemo, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { t } from "@/i18n";
import { useCurrentOrg } from "@/app/org";
import { useItems, useLots, usePartnerTrades, usePartners, useTrades } from "@/app/api";
import { itemTitle, type Project } from "@/domain/types";
import { Badge, ErrorNote, Field, Modal, Spinner } from "@/components/ui";
import { VoiceDictation, VoiceNoteList } from "@/components/VoiceDictation";
import { useAttachVoiceNotes, type VoiceNote } from "@/lib/voice";
import { fmtNum } from "@/lib/format";
import { useClauses, useCreateTender } from "./api";
import { specText, tenderableLines } from "./logic";
import { Check2, fromLocalInput, parseNum } from "./shared";
import type { Tender } from "./types";

export function specLabels() {
  return {
    materials: t("consultations.spec.materials"),
    standards: t("consultations.spec.standards"),
    execution: t("consultations.spec.execution"),
    included: t("consultations.spec.included"),
    excluded: t("consultations.spec.excluded"),
    interfaces: t("consultations.spec.interfaces"),
  };
}

export function TenderForm({ project, existingCount, base, onClose }: { project: Project; existingCount: number; base: string; onClose: () => void }) {
  const org = useCurrentOrg();
  const navigate = useNavigate();
  const lots = useLots(project.id);
  const items = useItems(project.id);
  const partners = usePartners(org.id);
  const partnerTrades = usePartnerTrades(org.id);
  const trades = useTrades(org.id);
  const clauses = useClauses(org.id);
  const create = useCreateTender();

  const [lotId, setLotId] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  // Messages dictés pour la présentation : rattachés à l'appel d'offres une fois celui-ci créé.
  const [voiceNotes, setVoiceNotes] = useState<VoiceNote[]>([]);
  const attachVoice = useAttachVoiceNotes();
  const addText = (text: string) => setDescription((d) => (d.trim() ? `${d.trim()}\n\n${text}` : text));
  const [origin, setOrigin] = useState<Tender["origin"]>("visit");
  const [deadline, setDeadline] = useState("");
  const [reminder, setReminder] = useState("3");
  const [margin, setMargin] = useState("");
  const [publicQa, setPublicQa] = useState(false);
  const [partial, setPartial] = useState(false);
  const [acceptance, setAcceptance] = useState(false);
  const [itemIds, setItemIds] = useState<Set<string>>(new Set());
  const [partnerIds, setPartnerIds] = useState<Set<string>>(new Set());
  const [clauseIds, setClauseIds] = useState<Set<string>>(new Set());
  const [allTrades, setAllTrades] = useState(false);

  const lot = (lots.data ?? []).find((l) => l.id === lotId);
  const lines = useMemo(() => tenderableLines(items.data ?? [], lotId), [items.data, lotId]);
  const lotItems = useMemo(() => lines.filter((l) => !l.group), [lines]);
  const tradeLabel = new Map((trades.data ?? []).map((x) => [x.id, x.label]));
  const tradesOf = (partnerId: string) => (partnerTrades.data ?? []).filter((x) => x.partner_id === partnerId).map((x) => x.trade_id);

  const candidates = useMemo(() => {
    const list = (partners.data ?? []).filter((p) => p.kind === "subcontractor" && p.status !== "archived");
    const match = (id: string) => !!lot?.trade_id && (partnerTrades.data ?? []).some((x) => x.partner_id === id && x.trade_id === lot.trade_id);
    const rank = (p: (typeof list)[number]) => (match(p.id) ? 0 : p.is_general ? 1 : 2);
    return list.map((p) => ({ partner: p, rank: rank(p) })).sort((a, b) => a.rank - b.rank || a.partner.name.localeCompare(b.partner.name));
  }, [partners.data, partnerTrades.data, lot]);
  const hasMatch = candidates.some((c) => c.rank < 2);
  const shown = allTrades || !hasMatch ? candidates : candidates.filter((c) => c.rank < 2 || partnerIds.has(c.partner.id));

  const chooseLot = (id: string) => {
    setLotId(id);
    const l = (lots.data ?? []).find((x) => x.id === id);
    // Les options du devis restent à cocher : on ne les fait chiffrer que si on le veut.
    setItemIds(new Set(tenderableLines(items.data ?? [], id).filter((l) => !l.group && l.item.kind !== "option").map((l) => l.item.id)));
    if (l && !title.trim()) setTitle(l.name);
  };
  const toggle = (set: Set<string>, update: (s: Set<string>) => void, id: string, on: boolean) => {
    const next = new Set(set);
    if (on) next.add(id);
    else next.delete(id);
    update(next);
  };

  const chosen = lotItems.filter((l) => itemIds.has(l.item.id));
  const ready = !!lotId && title.trim().length > 0 && chosen.length > 0;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    const labels = specLabels();
    create.mutate(
      {
        tender: {
          project_id: project.id,
          lot_id: lotId,
          number: `AO-${project.code || "X"}-${String(existingCount + 1).padStart(2, "0")}`,
          title: title.trim(),
          description: description.trim(),
          origin,
          deadline: fromLocalInput(deadline),
          reminder_every_days: Math.max(1, Math.round(parseNum(reminder) ?? 1)),
          public_qa: publicQa,
          partial_allowed: partial,
          clauses_acceptance_required: acceptance && clauseIds.size > 0,
          target_margin_pct: parseNum(margin),
        },
        // Copie figée : ce que le sous-traitant lira ne change plus si le devis évolue. Aucun prix n'est copié.
        items: chosen.map(({ item: i, label }, index) => ({ item_id: i.id, code: i.code, label, unit: i.unit, quantity: i.quantity, description: specText(i, labels), position: index })),
        partnerIds: [...partnerIds],
        clauseIds: [...clauseIds],
      },
      {
        onSuccess: (tender) => {
          if (voiceNotes.length) attachVoice.mutate({ ids: voiceNotes.map((n) => n.id), tenderId: tender.id });
          navigate(`${base}/ao/${tender.id}`);
        },
      },
    );
  };

  const loading = lots.isLoading || items.isLoading || partners.isLoading;
  const activeClauses = (clauses.data ?? []).filter((c) => c.active);

  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={t("consultations.new")}
      footer={
        <>
          <button type="button" className="btn-ghost" onClick={onClose}>
            {t("common.cancel")}
          </button>
          <button type="submit" form="tender-form" className="btn-accent" disabled={!ready || create.isPending}>
            {create.isPending ? t("common.saving") : t("consultations.form.create")}
          </button>
        </>
      }
    >
      {loading ? (
        <Spinner />
      ) : (lots.data ?? []).length === 0 ? (
        <p className="text-sm text-muted">{t("consultations.form.noLots")}</p>
      ) : (
        <form id="tender-form" onSubmit={submit} className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("consultations.form.lot")}>
              <select className="input" value={lotId} onChange={(e) => chooseLot(e.target.value)} required>
                <option value="">{t("consultations.form.chooseLot")}</option>
                {(lots.data ?? []).map((l) => (
                  <option key={l.id} value={l.id}>
                    {[l.code, l.name].filter(Boolean).join(" · ")}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t("consultations.form.title")}>
              <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} required />
            </Field>
            <Field label={t("consultations.form.origin")} hint={t("consultations.form.originHint")}>
              <select className="input" value={origin} onChange={(e) => setOrigin(e.target.value as Tender["origin"])}>
                <option value="visit">{t("consultations.origins.visit")}</option>
                <option value="document">{t("consultations.origins.document")}</option>
                <option value="reassign">{t("consultations.origins.reassign")}</option>
              </select>
            </Field>
            <Field label={t("consultations.form.deadline")} hint={t("consultations.form.deadlineHint")}>
              <input type="datetime-local" className="input" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
            </Field>
            <Field label={t("consultations.form.reminder")} hint={t("consultations.form.reminderHint")}>
              <input className="input" inputMode="numeric" value={reminder} onChange={(e) => setReminder(e.target.value)} />
            </Field>
            <Field label={t("consultations.form.margin")} hint={t("consultations.form.marginHint")}>
              <input className="input" inputMode="decimal" value={margin} onChange={(e) => setMargin(e.target.value)} placeholder={t("common.optional")} />
            </Field>
            <Field label={t("consultations.form.description")} hint={t("consultations.form.descriptionHint")} className="sm:col-span-2">
              <textarea className="input h-auto py-2" rows={description.length > 240 ? 8 : 3} value={description} onChange={(e) => setDescription(e.target.value)} />
            </Field>
            <div className="sm:col-span-2">
              <VoiceDictation
                orgId={org.id}
                projectId={project.id}
                context="tender_presentation"
                hint={{ lot: lots.data?.find((l) => l.id === lotId)?.name, title, items: chosen.map((c) => c.label) }}
                onNote={(note) => {
                  setVoiceNotes((list) => [note, ...list]);
                  if (note.text) addText(note.text);
                }}
              />
              <VoiceNoteList notes={voiceNotes} onUse={(note) => addText(note.text)} onChange={(note) => setVoiceNotes((list) => list.map((n) => (n.id === note.id ? note : n)))} />
            </div>
          </div>

          {lotId && (
            <fieldset>
              <legend className="eyebrow mb-2">{t("consultations.form.items", { n: chosen.length, total: lotItems.length })}</legend>
              {lotItems.length === 0 ? (
                <p className="text-sm text-muted">{t("consultations.form.noItems")}</p>
              ) : (
                <div className="divide-y divide-line/70 rounded-xl border border-line">
                  {lines.map(({ item: i, group, child }) =>
                    group ? (
                      <div key={i.id} className="bg-surface-2/60 px-3 py-2 text-sm font-medium">
                        {i.code && <span className="num mr-2 text-muted">{i.code}</span>}
                        {itemTitle(i)}
                      </div>
                    ) : (
                      <div key={i.id} className={child ? "py-2 pl-8 pr-3" : "px-3 py-2"}>
                        <Check2 checked={itemIds.has(i.id)} onChange={(on) => toggle(itemIds, setItemIds, i.id, on)}>
                          <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                            <span>
                              {i.code && <span className="num mr-2 text-muted">{i.code}</span>}
                              {itemTitle(i)}
                              {i.kind === "option" && <Badge className="ml-2">{t("consultations.form.option")}</Badge>}
                            </span>
                            <span className="num text-xs text-muted">
                              {fmtNum(Number(i.quantity), Number.isInteger(Number(i.quantity)) ? 0 : 2)} {i.unit}
                            </span>
                          </span>
                        </Check2>
                      </div>
                    ),
                  )}
                </div>
              )}
              <p className="mt-2 text-xs text-faint">{t("consultations.form.itemsHint")}</p>
            </fieldset>
          )}

          <fieldset>
            <legend className="eyebrow mb-2">{t("consultations.form.partners", { n: partnerIds.size })}</legend>
            {candidates.length === 0 ? (
              <p className="text-sm text-muted">{t("consultations.form.noPartners")}</p>
            ) : (
              <div className="divide-y divide-line/70 rounded-xl border border-line">
                {shown.map(({ partner: p, rank }) => (
                  <div key={p.id} className="px-3 py-2">
                    <Check2 checked={partnerIds.has(p.id)} onChange={(on) => toggle(partnerIds, setPartnerIds, p.id, on)}>
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="font-medium">{p.name}</span>
                        {rank === 0 && <Badge tone="accent">{t("consultations.form.lotTrade")}</Badge>}
                        {p.is_general && <Badge>{t("consultations.form.general")}</Badge>}
                        <span className="text-xs text-muted">
                          {tradesOf(p.id)
                            .map((id) => tradeLabel.get(id))
                            .filter(Boolean)
                            .join(", ")}
                        </span>
                      </span>
                    </Check2>
                  </div>
                ))}
              </div>
            )}
            {hasMatch && candidates.length > shown.length && (
              <button type="button" className="btn-ghost mt-2 text-xs" onClick={() => setAllTrades(true)}>
                {t("consultations.form.showAll", { n: candidates.length - shown.length })}
              </button>
            )}
            <p className="mt-2 text-xs text-faint">{t("consultations.form.partnersHint")}</p>
          </fieldset>

          <fieldset className="space-y-1">
            <legend className="eyebrow mb-2">{t("consultations.form.options")}</legend>
            <Check2 checked={partial} onChange={setPartial}>
              {t("consultations.form.partial")}
            </Check2>
            <Check2 checked={publicQa} onChange={setPublicQa}>
              {t("consultations.form.publicQa")}
            </Check2>
          </fieldset>

          <fieldset>
            <legend className="eyebrow mb-2">{t("consultations.form.clauses", { n: clauseIds.size })}</legend>
            {activeClauses.length === 0 ? (
              <p className="text-sm text-muted">{t("consultations.form.noClauses")}</p>
            ) : (
              <>
                <div className="divide-y divide-line/70 rounded-xl border border-line">
                  {activeClauses.map((c) => (
                    <div key={c.id} className="px-3 py-2">
                      <Check2 checked={clauseIds.has(c.id)} onChange={(on) => toggle(clauseIds, setClauseIds, c.id, on)}>
                        <span className="font-medium">{c.title}</span>
                        {c.category && <span className="ml-2 text-xs text-muted">{c.category}</span>}
                      </Check2>
                    </div>
                  ))}
                </div>
                <div className="mt-2">
                  <Check2 checked={acceptance && clauseIds.size > 0} disabled={clauseIds.size === 0} onChange={setAcceptance}>
                    {t("consultations.form.acceptance")}
                  </Check2>
                </div>
              </>
            )}
          </fieldset>
          <ErrorNote error={create.error} />
        </form>
      )}
    </Modal>
  );
}
