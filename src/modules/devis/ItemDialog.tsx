/** Fiche d'un poste : tout ce qui ne tient pas sur la ligne (type, métier, cahier des charges) et le lien avec la bibliothèque. */
import { useState } from "react";
import { BookOpen, Plus, Trash2 } from "lucide-react";
import { t } from "@/i18n";
import { useOrg } from "@/app/org";
import { useCountrySetting, useTrades } from "@/app/api";
import { fmtEur, fmtNum } from "@/lib/format";
import type { Item, MeasureRow, Project } from "@/domain/types";
import { Badge, ErrorNote, Field, Modal } from "@/components/ui";
import { useLibrary, useSaveLibraryItem, useUpdateItem } from "./api";
import { basePriceFrom, measureRowValue, measureTotal, parseNumber, type PriceClass } from "./calc";
import type { VatRate } from "./types";

const SPEC_FIELDS = ["spec_description", "spec_materials", "spec_standards", "spec_execution", "spec_included", "spec_excluded", "spec_interfaces"] as const;

/** Ligne de métré en cours de saisie (texte), et sa valeur une fois lue. */
interface MeasureDraft {
  label: string;
  count: string;
  a: string;
  b: string;
  c: string;
  minus: boolean;
}
const numText = (n: number | null | undefined) => (n === null || n === undefined ? "" : String(Number(n)).replace(".", ","));
const toDraft = (r: MeasureRow): MeasureDraft => ({ label: r.label ?? "", count: numText(r.count), a: numText(r.a), b: numText(r.b), c: numText(r.c), minus: !!r.minus });
const toRow = (d: MeasureDraft): MeasureRow => ({ label: d.label.trim(), count: parseNumber(d.count), a: parseNumber(d.a), b: parseNumber(d.b), c: parseNumber(d.c), minus: d.minus });
const blankRow = (): MeasureDraft => ({ label: "", count: "", a: "", b: "", c: "", minus: false });
const filled = (d: MeasureDraft) => d.label.trim() !== "" || [d.count, d.a, d.b, d.c].some((v) => v.trim() !== "");

export function ItemDialog({ project, item, hasChildren, priceClass, onClose }: { project: Project; item: Item; hasChildren: boolean; priceClass: PriceClass; onClose: () => void }) {
  const { canEdit, canSeeCosts, canEditCosts } = useOrg();
  const trades = useTrades(project.org_id);
  const vatRates = useCountrySetting<VatRate[]>(project.country || "BE", "vat_rates");
  const library = useLibrary(project.org_id);
  const update = useUpdateItem(project.id, project.org_id);
  const saveLibrary = useSaveLibraryItem(project.org_id);
  const [form, setForm] = useState({
    kind: item.kind,
    code: item.code,
    label: item.label,
    location: item.location ?? "",
    unit: item.unit,
    quantity: String(Number(item.quantity)),
    unit_price: String(Number(item.unit_price)),
    cost_price: item.cost_price === null || item.cost_price === undefined ? "" : String(Number(item.cost_price)),
    vat_rate: item.vat_rate === null || item.vat_rate === undefined ? "" : String(Number(item.vat_rate)),
    trade_id: item.trade_id ?? "",
    spec_description: item.spec_description,
    spec_materials: item.spec_materials,
    spec_standards: item.spec_standards,
    spec_execution: item.spec_execution,
    spec_included: item.spec_included,
    spec_excluded: item.spec_excluded,
    spec_interfaces: item.spec_interfaces,
  });
  const [libraryDone, setLibraryDone] = useState<string | null>(null);
  const [measure, setMeasure] = useState<MeasureDraft[]>(() => (item.measure?.rows ?? []).map(toDraft));
  const set = (k: keyof typeof form, v: string) => setForm((f) => ({ ...f, [k]: v }));
  const measureRows = measure.filter(filled).map(toRow);
  const measured = measureTotal({ rows: measureRows });
  /** Le métré donne la quantité : chaque changement la recalcule (elle reste modifiable à la main ensuite). */
  const setMeasureRows = (next: MeasureDraft[]) => {
    setMeasure(next);
    const rows = next.filter(filled).map(toRow);
    if (rows.length) setForm((f) => ({ ...f, quantity: numText(measureTotal({ rows })) }));
  };
  const patchRow = (index: number, values: Partial<MeasureDraft>) => setMeasureRows(measure.map((r, i) => (i === index ? { ...r, ...values } : r)));
  const linked = (library.data ?? []).find((l) => l.id === item.library_item_id) ?? null;
  const isText = form.kind === "text";

  const values = (): Partial<Item> => ({
    kind: form.kind,
    code: form.code.trim(),
    label: form.label.trim(),
    location: form.location.trim(),
    measure: measureRows.length ? { rows: measureRows } : null,
    unit: form.unit.trim(),
    quantity: parseNumber(form.quantity) ?? 0,
    unit_price: parseNumber(form.unit_price) ?? 0,
    ...(canEditCosts ? { cost_price: form.cost_price.trim() === "" ? null : parseNumber(form.cost_price) } : {}),
    vat_rate: form.vat_rate === "" ? null : Number(form.vat_rate),
    trade_id: form.trade_id || null,
    ...Object.fromEntries(SPEC_FIELDS.map((k) => [k, form[k]])),
  });

  const submit = async () => {
    await update.mutateAsync({ id: item.id, ...values() });
    onClose();
  };

  /** Envoie le poste vers la bibliothèque (nouveau poste, ou mise à jour du poste d'origine) : toujours une décision de l'utilisateur. */
  const toLibrary = async () => {
    const v = values();
    const payload = {
      code: v.code ?? "",
      label: v.label ?? "",
      unit: v.unit ?? "pce",
      base_price: basePriceFrom(Number(v.unit_price ?? 0), priceClass),
      cost_price: v.cost_price === undefined ? item.cost_price : v.cost_price,
      vat_rate: v.vat_rate ?? null,
      trade_id: v.trade_id ?? null,
      ...Object.fromEntries(SPEC_FIELDS.map((k) => [k, form[k]])),
    };
    const saved = await saveLibrary.mutateAsync(linked ? { id: linked.id, ...payload } : payload);
    if (!linked) await update.mutateAsync({ id: item.id, library_item_id: saved.id });
    setLibraryDone(t(linked ? "devis.dialog.libraryUpdated" : "devis.dialog.libraryAdded", { price: fmtEur(Number(saved.base_price)) }));
  };

  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={
        <span className="flex flex-wrap items-center gap-2">
          {t("devis.dialog.title")}
          <Badge tone={item.origin === "library" ? "accent" : "neutral"}>{t(`devis.origins.${item.origin}`)}</Badge>
          {item.source_ref && <Badge>{t("devis.dialog.sourceRef", { ref: item.source_ref })}</Badge>}
        </span>
      }
      footer={
        <>
          <button type="button" className="btn-ghost" onClick={onClose}>
            {t(canEdit ? "common.cancel" : "common.close")}
          </button>
          {canEdit && (
            <button type="button" className="btn-primary" onClick={() => void submit()} disabled={update.isPending || !form.label.trim()}>
              {t("common.save")}
            </button>
          )}
        </>
      }
    >
      <fieldset disabled={!canEdit} className="space-y-5">
        <div className="grid gap-3 sm:grid-cols-4">
          <Field label={t("devis.dialog.kind")}>
            <select className="input" value={form.kind} disabled={hasChildren || !!item.parent_id} onChange={(e) => set("kind", e.target.value)}>
              {(["item", "option", "text"] as const).map((k) => (
                <option key={k} value={k}>
                  {t(`devis.kinds.${k}`)}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t("devis.cols.code")}>
            <input className="input num" value={form.code} onChange={(e) => set("code", e.target.value)} />
          </Field>
          <Field label={t("devis.cols.label")} className="sm:col-span-2">
            <input className="input" value={form.label} onChange={(e) => set("label", e.target.value)} />
          </Field>
        </div>
        {!isText && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <Field label={t("devis.cols.unit")}>
              <input className="input" value={form.unit} disabled={hasChildren} onChange={(e) => set("unit", e.target.value)} />
            </Field>
            <Field label={t("devis.cols.quantity")}>
              <input className="input num text-right" inputMode="decimal" value={form.quantity} disabled={hasChildren} onChange={(e) => set("quantity", e.target.value)} />
            </Field>
            {canSeeCosts && (
              <Field label={t("devis.cols.cost")}>
                <input className="input num text-right" inputMode="decimal" value={form.cost_price} disabled={hasChildren || !canEditCosts} onChange={(e) => set("cost_price", e.target.value)} />
              </Field>
            )}
            <Field label={t("devis.cols.unitPrice")}>
              <input className="input num text-right" inputMode="decimal" value={form.unit_price} disabled={hasChildren} onChange={(e) => set("unit_price", e.target.value)} />
            </Field>
            <Field label={t("devis.cols.vat")}>
              <select className="input" value={form.vat_rate} disabled={hasChildren || project.reverse_charge} onChange={(e) => set("vat_rate", e.target.value)}>
                <option value="">{t("devis.dialog.vatDefault", { rate: fmtNum(Number(project.default_vat_rate)) })}</option>
                {(vatRates.data ?? []).map((v) => (
                  <option key={v.rate} value={String(Number(v.rate))}>
                    {fmtNum(Number(v.rate))} % · {v.label}
                  </option>
                ))}
              </select>
            </Field>
          </div>
        )}
        {hasChildren && <p className="text-xs text-muted">{t("devis.dialog.parentHint")}</p>}
        {!isText && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t("devis.location")} hint={t("devis.locationHint")}>
              <input className="input" value={form.location} placeholder={t("devis.locationPlaceholder")} onChange={(e) => set("location", e.target.value)} />
            </Field>
            <Field label={t("devis.trade")}>
              <select className="input" value={form.trade_id} onChange={(e) => set("trade_id", e.target.value)}>
                <option value="">{t("devis.noTrade")}</option>
                {(trades.data ?? []).map((tr) => (
                  <option key={tr.id} value={tr.id}>
                    {tr.label}
                  </option>
                ))}
              </select>
            </Field>
          </div>
        )}
        {!isText && !hasChildren && (
          <div>
            <div className="eyebrow mb-1">{t("devis.measure.title")}</div>
            <p className="mb-2 text-xs text-muted">{t("devis.measure.help")}</p>
            {measure.length > 0 && (
              <div className="overflow-x-auto">
                <div className="min-w-[620px] space-y-1.5">
                  <div className="eyebrow grid grid-cols-[minmax(120px,1fr)_64px_76px_76px_76px_96px_84px_32px] gap-1.5 px-1">
                    <div>{t("devis.measure.label")}</div>
                    <div className="text-right">{t("devis.measure.count")}</div>
                    <div className="text-right">{t("devis.measure.a")}</div>
                    <div className="text-right">{t("devis.measure.b")}</div>
                    <div className="text-right">{t("devis.measure.c")}</div>
                    <div>{t("devis.measure.sign")}</div>
                    <div className="text-right">{t("devis.measure.result")}</div>
                    <div />
                  </div>
                  {measure.map((r, i) => (
                    <div key={i} className="grid grid-cols-[minmax(120px,1fr)_64px_76px_76px_76px_96px_84px_32px] items-center gap-1.5">
                      <input className="input h-9" value={r.label} placeholder={t("devis.measure.labelPlaceholder")} aria-label={t("devis.measure.label")} onChange={(e) => patchRow(i, { label: e.target.value })} />
                      {(["count", "a", "b", "c"] as const).map((k) => (
                        <input key={k} className="input num h-9 text-right" inputMode="decimal" value={r[k]} aria-label={t(`devis.measure.${k}`)} onChange={(e) => patchRow(i, { [k]: e.target.value })} />
                      ))}
                      <select className="input h-9 px-2 text-xs" value={r.minus ? "minus" : "plus"} aria-label={t("devis.measure.sign")} onChange={(e) => patchRow(i, { minus: e.target.value === "minus" })}>
                        <option value="plus">{t("devis.measure.plus")}</option>
                        <option value="minus">{t("devis.measure.minus")}</option>
                      </select>
                      <div className="num pr-1 text-right text-sm">{filled(r) ? fmtNum(measureRowValue(toRow(r)), 2) : "—"}</div>
                      <button type="button" className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-surface-2 hover:text-bad" title={t("common.remove")} aria-label={t("common.remove")} onClick={() => setMeasureRows(measure.filter((_, j) => j !== i))}>
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <button type="button" className="btn-outline h-9" onClick={() => setMeasure([...measure, blankRow()])}>
                <Plus className="h-4 w-4" />
                {t("devis.measure.add")}
              </button>
              {measureRows.length > 0 && (
                <span className="text-sm">
                  {t("devis.measure.total")} <span className="num font-semibold">{fmtNum(measured, 2)} {form.unit}</span>
                </span>
              )}
            </div>
          </div>
        )}
        {!isText && (
          <div>
            <div className="eyebrow mb-2">{t("devis.dialog.spec")}</div>
            <div className="grid gap-3 sm:grid-cols-2">
              {SPEC_FIELDS.map((k) => (
                <Field key={k} label={t(`devis.spec.${k}`)} className={k === "spec_description" ? "sm:col-span-2" : undefined}>
                  <textarea className="input h-auto min-h-[64px] py-2" rows={k === "spec_description" ? 3 : 2} value={form[k]} onChange={(e) => set(k, e.target.value)} />
                </Field>
              ))}
            </div>
          </div>
        )}
        {!isText && !hasChildren && canEditCosts && (
          <div className="rounded-xl border border-line bg-surface-2/50 p-3 text-sm">
            <p className="text-muted">{linked ? t("devis.dialog.libraryLinked", { label: linked.label, price: fmtEur(Number(linked.base_price)) }) : t("devis.dialog.libraryFree")}</p>
            <button type="button" className="btn-outline mt-2 h-9" onClick={() => void toLibrary()} disabled={saveLibrary.isPending || !form.label.trim()}>
              <BookOpen className="h-4 w-4" />
              {t(linked ? "devis.dialog.updateLibrary" : "devis.dialog.addToLibrary")}
            </button>
            {libraryDone && <p className="mt-2 text-xs text-ok">{libraryDone}</p>}
          </div>
        )}
      </fieldset>
      <div className="mt-3 space-y-2">
        <ErrorNote error={update.error} />
        <ErrorNote error={saveLibrary.error} />
      </div>
    </Modal>
  );
}
