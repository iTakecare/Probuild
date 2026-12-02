/** Fiche d'un poste : tout ce qui ne tient pas sur la ligne (type, métier, cahier des charges) et le lien avec la bibliothèque. */
import { useState } from "react";
import { BookOpen } from "lucide-react";
import { t } from "@/i18n";
import { useOrg } from "@/app/org";
import { useCountrySetting, useTrades } from "@/app/api";
import { fmtEur, fmtNum } from "@/lib/format";
import type { Item, Project } from "@/domain/types";
import { Badge, ErrorNote, Field, Modal } from "@/components/ui";
import { useLibrary, useSaveLibraryItem, useUpdateItem } from "./api";
import { basePriceFrom, parseNumber, type PriceClass } from "./calc";
import type { VatRate } from "./types";

const SPEC_FIELDS = ["spec_description", "spec_materials", "spec_standards", "spec_execution", "spec_included", "spec_excluded", "spec_interfaces"] as const;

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
  const set = (k: keyof typeof form, v: string) => setForm((f) => ({ ...f, [k]: v }));
  const linked = (library.data ?? []).find((l) => l.id === item.library_item_id) ?? null;
  const isText = form.kind === "text";

  const values = (): Partial<Item> => ({
    kind: form.kind,
    code: form.code.trim(),
    label: form.label.trim(),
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
          <Field label={t("devis.trade")} className="sm:max-w-xs">
            <select className="input" value={form.trade_id} onChange={(e) => set("trade_id", e.target.value)}>
              <option value="">{t("devis.noTrade")}</option>
              {(trades.data ?? []).map((tr) => (
                <option key={tr.id} value={tr.id}>
                  {tr.label}
                </option>
              ))}
            </select>
          </Field>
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
