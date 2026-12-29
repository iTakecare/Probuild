/**
 * Bibliothèque de l'entreprise (§ 3.3) et classes de prix (§ 3.4).
 * Les prix de la bibliothèque sont des prix de base : chaque chantier les multiplie par sa classe (région × type).
 */
import { useMemo, useRef, useState } from "react";
import { Download, Plus, Search, Trash2, Upload } from "lucide-react";
import { t } from "@/i18n";
import { cn } from "@/lib/utils";
import { useCurrentOrg, useOrg } from "@/app/org";
import { useCountrySetting, usePriceRegions, usePriceWorkTypes, useTrades } from "@/app/api";
import { fmtEur, fmtNum, fmtPct } from "@/lib/format";
import type { PriceRegion } from "@/domain/types";
import { Badge, Card, EmptyState, ErrorNote, Field, Modal, PageHeader, Spinner, TabBar, tabClass } from "@/components/ui";
import { useAddLibraryItems, useDeleteLibraryItem, useLibrary, usePriceClassAdmin, useSaveLibraryItem } from "./api";
import { marginPct, parseNumber, round2 } from "./calc";
import { detectHeader, readGrid, toImportRows } from "./importFile";
import { downloadLibraryExample } from "./libraryExample";
import { duplicateIds, planLibraryImport, type ImportPlan } from "./libraryMatch";
import { IconButton, NumCell, TextCell } from "./parts";
import type { LibraryItem, VatRate } from "./types";

const SPEC_FIELDS = ["spec_description", "spec_materials", "spec_standards", "spec_execution", "spec_included", "spec_excluded", "spec_interfaces"] as const;
const plain = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

type Form = Record<"code" | "cctb_code" | "label" | "unit" | "category" | "base_price" | "cost_price" | "vat_rate" | "trade_id" | (typeof SPEC_FIELDS)[number], string> & { id?: string; active: boolean };

const emptyForm = (category = ""): Form => ({
  code: "", cctb_code: "", label: "", unit: "pce", category, base_price: "", cost_price: "", vat_rate: "", trade_id: "", active: true,
  spec_description: "", spec_materials: "", spec_standards: "", spec_execution: "", spec_included: "", spec_excluded: "", spec_interfaces: "",
});
const toForm = (l: LibraryItem): Form => ({
  id: l.id, code: l.code, cctb_code: l.cctb_code, label: l.label, unit: l.unit, category: l.category, active: l.active,
  base_price: String(Number(l.base_price)), cost_price: l.cost_price === null ? "" : String(Number(l.cost_price)), vat_rate: l.vat_rate === null ? "" : String(Number(l.vat_rate)), trade_id: l.trade_id ?? "",
  spec_description: l.spec_description, spec_materials: l.spec_materials, spec_standards: l.spec_standards, spec_execution: l.spec_execution, spec_included: l.spec_included, spec_excluded: l.spec_excluded, spec_interfaces: l.spec_interfaces,
});

export function LibraryPage() {
  const [tab, setTab] = useState<"items" | "classes">("items");
  return (
    <div>
      <PageHeader title={t("devis.libraryTitle")} subtitle={t("devis.library.subtitle")} />
      <TabBar>
        <button type="button" className={tabClass(tab === "items")} onClick={() => setTab("items")}>
          {t("devis.library.tabItems")}
        </button>
        <button type="button" className={tabClass(tab === "classes")} onClick={() => setTab("classes")}>
          {t("devis.library.tabClasses")}
        </button>
      </TabBar>
      {tab === "items" ? <LibraryItems /> : <PriceClasses />}
    </div>
  );
}

// ----- Postes de la bibliothèque -----

function LibraryItems() {
  const org = useCurrentOrg();
  const { canSeeCosts, canEditCosts } = useOrg();
  const library = useLibrary(org.id);
  const trades = useTrades(org.id);
  const vatRates = useCountrySetting<VatRate[]>(org.country || "BE", "vat_rates");
  const save = useSaveLibraryItem(org.id);
  const addMany = useAddLibraryItems(org.id);
  const remove = useDeleteLibraryItem(org.id);

  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string | null>(null);
  const [showInactive, setShowInactive] = useState(false);
  const [form, setForm] = useState<Form | null>(null);
  const [incoming, setIncoming] = useState<{ fileName: string; plan: ImportPlan; updatePrices: boolean } | null>(null);
  const [onlyDuplicates, setOnlyDuplicates] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const all = useMemo(() => library.data ?? [], [library.data]);
  const categories = useMemo(() => [...new Set(all.map((l) => l.category).filter(Boolean))].sort((a, b) => a.localeCompare(b)), [all]);
  // Postes présents plusieurs fois (même libellé, même unité, même catégorie) : signalés, jamais supprimés d'office.
  const duplicates = useMemo(() => duplicateIds(all.filter((l) => l.active)), [all]);
  const shown = useMemo(() => {
    const q = plain(query.trim());
    return all
      .filter((l) => (showInactive || l.active) && (!category || l.category === category) && (!q || plain(`${l.code} ${l.cctb_code} ${l.label} ${l.category}`).includes(q)) && (!onlyDuplicates || duplicates.has(l.id)))
      .sort((a, b) => (onlyDuplicates ? a.label.localeCompare(b.label) : 0));
  }, [all, query, category, showInactive, onlyDuplicates, duplicates]);
  const tradeLabel = (id: string | null) => (trades.data ?? []).find((x) => x.id === id)?.label ?? "";
  const set = (k: keyof Form, v: string | boolean) => setForm((f) => (f ? { ...f, [k]: v } : f));

  const submit = async () => {
    if (!form) return;
    setError(null);
    try {
      await save.mutateAsync({
        id: form.id,
        code: form.code.trim(),
        cctb_code: form.cctb_code.trim(),
        label: form.label.trim(),
        unit: form.unit.trim() || "pce",
        category: form.category.trim(),
        base_price: parseNumber(form.base_price) ?? 0,
        cost_price: form.cost_price.trim() === "" ? null : parseNumber(form.cost_price),
        vat_rate: form.vat_rate === "" ? null : Number(form.vat_rate),
        trade_id: form.trade_id || null,
        active: form.active,
        ...Object.fromEntries(SPEC_FIELDS.map((k) => [k, form[k]])),
      });
      setForm(null);
    } catch (e) {
      setError(e);
    }
  };

  /** Fichier de prix (Excel, CSV) : code, libellé, unité, prix, catégorie. Seuls les postes absents de la bibliothèque sont proposés à l'ajout. */
  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    try {
      const grid = await readGrid(file);
      const { headerRow, mapping } = detectHeader(grid);
      if (headerRow < 0) throw new Error("header");
      const rows = toImportRows(grid, headerRow, mapping, { exactTotals: false }).map((r) => ({ code: r.ref, label: r.label, unit: r.unit || "pce", base_price: r.unit_price ?? 0, category: r.lot, spec_description: r.description }));
      setIncoming({ fileName: file.name, plan: planLibraryImport(rows, all), updatePrices: false });
    } catch (e) {
      const code = e instanceof Error ? e.message : "";
      setError(new Error(code === "unsupported" ? t("devis.import.errors.unsupported") : code === "scanned" ? t("devis.import.errors.scanned") : code === "header" ? t("devis.library.importNoHeader") : t("devis.import.errors.unreadable")));
    }
  };

  /** Ajoute les nouveaux postes et, si c'est demandé, reporte les prix qui ont changé sur les postes déjà présents. */
  const confirmImport = async () => {
    if (!incoming) return;
    setError(null);
    setImporting(true);
    try {
      if (incoming.plan.fresh.length) await addMany.mutateAsync(incoming.plan.fresh);
      if (incoming.updatePrices) for (const c of incoming.plan.priceChanges) await save.mutateAsync({ id: c.id, base_price: c.to });
      setIncoming(null);
    } catch (e) {
      setError(e);
    } finally {
      setImporting(false);
    }
  };

  if (library.isLoading) return <Spinner />;
  if (library.error) return <ErrorNote error={library.error} />;

  const formMargin = form ? marginPct(parseNumber(form.base_price) ?? 0, parseNumber(form.cost_price) ?? 0) : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-faint" />
          <input className="input pl-9" placeholder={t("devis.picker.search")} value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        {canEditCosts && (
          <>
            <input ref={fileInput} type="file" accept=".xlsx,.xlsm,.csv,.txt,.tsv,.pdf" className="hidden" onChange={(e) => void onFile(e.target.files?.[0]).then(() => (e.target.value = ""))} />
            <button type="button" className="btn-outline" onClick={() => fileInput.current?.click()}>
              <Upload className="h-4 w-4" />
              {t("devis.library.importFile")}
            </button>
            <button type="button" className="btn-ghost" onClick={downloadLibraryExample} title={t("devis.library.exampleTitle")}>
              <Download className="h-4 w-4" />
              {t("devis.library.exampleFile")}
            </button>
            <button type="button" className="btn-accent" onClick={() => setForm(emptyForm(category ?? ""))}>
              <Plus className="h-4 w-4" />
              {t("devis.library.add")}
            </button>
          </>
        )}
      </div>
      {canEditCosts && <p className="text-xs text-muted">{t("devis.library.importHelp")}</p>}
      <div className="flex flex-wrap items-center gap-1.5">
        <button type="button" className={cn("rounded-full px-3 py-1 text-xs font-medium", !category ? "bg-fg text-bg" : "bg-surface-2 text-muted")} onClick={() => setCategory(null)}>
          {t("devis.library.allCategories")} · {all.filter((l) => showInactive || l.active).length}
        </button>
        {categories.map((c) => (
          <button key={c} type="button" className={cn("rounded-full px-3 py-1 text-xs font-medium", category === c ? "bg-fg text-bg" : "bg-surface-2 text-muted")} onClick={() => setCategory(c)}>
            {c}
          </button>
        ))}
        {all.some((l) => !l.active) && (
          <label className="ml-auto flex items-center gap-1.5 text-xs text-muted">
            <input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} />
            {t("devis.library.showInactive")}
          </label>
        )}
      </div>
      {(duplicates.size > 0 || onlyDuplicates) && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warn/40 bg-warn/10 px-4 py-2.5 text-sm">
          <span>{t(duplicates.size > 0 ? "devis.library.duplicates" : "devis.library.duplicatesNone", { n: duplicates.size })}</span>
          <button type="button" className="btn-outline h-8 px-3 text-xs" onClick={() => setOnlyDuplicates((v) => !v)}>
            {t(onlyDuplicates ? "devis.library.duplicatesHide" : "devis.library.duplicatesShow")}
          </button>
        </div>
      )}
      {!form && !incoming && <ErrorNote error={error ?? remove.error} />}

      {shown.length === 0 ? (
        <EmptyState title={t(all.length ? "devis.picker.empty" : "devis.library.emptyTitle")} body={all.length ? undefined : t("devis.library.emptyBody")} />
      ) : (
        <Card padded={false}>
          <ul className="divide-y divide-line/60">
            {shown.map((l) => {
              const m = l.cost_price === null ? null : marginPct(Number(l.base_price), Number(l.cost_price));
              return (
                <li key={l.id} className={cn("flex items-center gap-3 px-4 py-2.5 text-sm", !l.active && "opacity-50")}>
                  <button type="button" className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1 text-left" onClick={() => setForm(toForm(l))}>
                    <span className="num w-20 shrink-0 text-xs text-muted">
                      {l.code || "—"}
                      {l.cctb_code && <span className="block text-faint">{l.cctb_code}</span>}
                    </span>
                    <span className="min-w-[160px] flex-1">
                      <span className="block font-medium">{l.label}</span>
                      <span className="block text-xs text-muted">{[l.category, tradeLabel(l.trade_id)].filter(Boolean).join(" · ")}</span>
                    </span>
                    {!l.active && <Badge>{t("devis.library.inactive")}</Badge>}
                    <span className="num shrink-0 text-right">
                      <span className="block font-medium">
                        {fmtEur(Number(l.base_price))} / {l.unit}
                      </span>
                      {canSeeCosts && l.cost_price !== null && <span className="block text-xs text-muted">{t("devis.library.costLine", { cost: fmtEur(Number(l.cost_price)), margin: fmtPct(m) })}</span>}
                    </span>
                  </button>
                  {canEditCosts && (
                    <IconButton
                      label={t("common.delete")}
                      tone="bad"
                      onClick={() => {
                        if (window.confirm(t("devis.library.confirmDelete", { label: l.label }))) remove.mutate(l.id);
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </IconButton>
                  )}
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      {form && (
        <Modal
          open
          wide
          onClose={() => setForm(null)}
          title={t(form.id ? "devis.library.editTitle" : "devis.library.addTitle")}
          footer={
            <>
              <button type="button" className="btn-ghost" onClick={() => setForm(null)}>
                {t(canEditCosts ? "common.cancel" : "common.close")}
              </button>
              {canEditCosts && (
                <button type="button" className="btn-primary" onClick={() => void submit()} disabled={save.isPending || !form.label.trim()}>
                  {t("common.save")}
                </button>
              )}
            </>
          }
        >
          <fieldset disabled={!canEditCosts} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-4">
              <Field label={t("devis.cols.code")}>
                <input className="input num" value={form.code} onChange={(e) => set("code", e.target.value)} />
              </Field>
              <Field label={t("devis.library.cctbCode")} hint={t("common.optional")}>
                <input className="input num" value={form.cctb_code} onChange={(e) => set("cctb_code", e.target.value)} />
              </Field>
              <Field label={t("devis.cols.label")} className="sm:col-span-2">
                <input className="input" autoFocus={!form.id} value={form.label} onChange={(e) => set("label", e.target.value)} />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Field label={t("devis.cols.unit")}>
                <input className="input" value={form.unit} onChange={(e) => set("unit", e.target.value)} />
              </Field>
              <Field label={t("devis.library.basePrice")}>
                <input className="input num text-right" inputMode="decimal" value={form.base_price} onChange={(e) => set("base_price", e.target.value)} />
              </Field>
              {canSeeCosts && (
                <Field label={t("devis.cols.cost")} hint={formMargin === null ? undefined : t("devis.marginShort", { pct: fmtPct(formMargin) })}>
                  <input className="input num text-right" inputMode="decimal" value={form.cost_price} onChange={(e) => set("cost_price", e.target.value)} />
                </Field>
              )}
              <Field label={t("devis.cols.vat")}>
                <select className="input" value={form.vat_rate} onChange={(e) => set("vat_rate", e.target.value)}>
                  <option value="">{t("devis.library.vatProject")}</option>
                  {(vatRates.data ?? []).map((v) => (
                    <option key={v.rate} value={String(Number(v.rate))}>
                      {fmtNum(Number(v.rate))} % · {v.label}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t("devis.library.category")}>
                <input className="input" list="devis-categories" value={form.category} onChange={(e) => set("category", e.target.value)} />
                <datalist id="devis-categories">
                  {categories.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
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
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={form.active} onChange={(e) => set("active", e.target.checked)} />
              {t("devis.library.active")}
            </label>
          </fieldset>
          <div className="mt-3">
            <ErrorNote error={error} />
          </div>
        </Modal>
      )}

      {incoming && (
        <Modal
          open
          onClose={() => setIncoming(null)}
          title={t("devis.library.importTitle", { file: incoming.fileName })}
          footer={
            <>
              <button type="button" className="btn-ghost" onClick={() => setIncoming(null)}>
                {t(incoming.plan.fresh.length || incoming.plan.priceChanges.length ? "common.cancel" : "common.close")}
              </button>
              {(incoming.plan.fresh.length > 0 || incoming.plan.priceChanges.length > 0) && (
                <button type="button" className="btn-primary" disabled={importing || (incoming.plan.fresh.length === 0 && !incoming.updatePrices)} onClick={() => void confirmImport()}>
                  {incoming.plan.fresh.length > 0 ? t("devis.library.importConfirm", { n: incoming.plan.fresh.length }) : t("devis.library.importConfirmPrices", { n: incoming.plan.priceChanges.length })}
                </button>
              )}
            </>
          }
        >
          <p className="text-sm">{t(incoming.plan.fresh.length ? "devis.library.importBody" : "devis.library.importNothing", { n: incoming.plan.fresh.length })}</p>
          {incoming.plan.known > 0 && <p className="mt-1 text-sm text-muted">{t("devis.library.importKnown", { n: incoming.plan.known })}</p>}
          {incoming.plan.repeated > 0 && <p className="mt-1 text-sm text-muted">{t("devis.library.importRepeated", { n: incoming.plan.repeated })}</p>}
          {incoming.plan.fresh.length > 0 && (
            <ul className="mt-3 max-h-64 divide-y divide-line/60 overflow-y-auto rounded-xl border border-line text-sm">
              {incoming.plan.fresh.slice(0, 100).map((r, i) => (
                <li key={i} className="flex items-center gap-3 px-3 py-1.5">
                  {r.code && <span className="num w-16 shrink-0 text-xs text-muted">{r.code}</span>}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{r.label}</span>
                    {r.category && <span className="block truncate text-xs text-muted">{r.category}</span>}
                  </span>
                  <span className="num shrink-0">
                    {fmtEur(Number(r.base_price))} / {r.unit}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {incoming.plan.priceChanges.length > 0 && (
            <div className="mt-4">
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" className="mt-1" checked={incoming.updatePrices} onChange={(e) => setIncoming({ ...incoming, updatePrices: e.target.checked })} />
                <span>{t("devis.library.importPrices", { n: incoming.plan.priceChanges.length })}</span>
              </label>
              <ul className="mt-2 max-h-40 divide-y divide-line/60 overflow-y-auto rounded-xl border border-line text-sm">
                {incoming.plan.priceChanges.map((c) => (
                  <li key={c.id} className="flex items-center gap-3 px-3 py-1.5">
                    <span className="min-w-0 flex-1 truncate">{c.label}</span>
                    <span className="num shrink-0 text-muted">
                      {fmtEur(c.from)} → <span className="font-medium text-fg">{fmtEur(c.to)}</span> / {c.unit}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="mt-3">
            <ErrorNote error={error} />
          </div>
        </Modal>
      )}
    </div>
  );
}

// ----- Classes de prix -----

function PriceClasses() {
  const org = useCurrentOrg();
  const { canEditCosts } = useOrg();
  const regions = usePriceRegions(org.id);
  const workTypes = usePriceWorkTypes(org.id);
  const [regionId, setRegionId] = useState("");
  const [typeId, setTypeId] = useState("");
  const [base, setBase] = useState<number | null>(100);

  if (regions.isLoading || workTypes.isLoading) return <Spinner />;
  if (regions.error || workTypes.error) return <ErrorNote error={regions.error ?? workTypes.error} />;

  const region = (regions.data ?? []).find((r) => r.id === regionId) ?? regions.data?.[0];
  const type = (workTypes.data ?? []).find((w) => w.id === typeId) ?? workTypes.data?.[0];
  const factor = Number(region?.coefficient ?? 1) * Number(type?.coefficient ?? 1);

  return (
    <div className="space-y-6">
      <p className="max-w-3xl text-sm text-muted">{t("devis.classes.lead")}</p>
      <div className="grid gap-4 lg:grid-cols-2">
        <ClassList table="price_regions" title={t("devis.classes.regions")} rows={regions.data ?? []} orgId={org.id} canEdit={canEditCosts} />
        <ClassList table="price_work_types" title={t("devis.classes.workTypes")} rows={workTypes.data ?? []} orgId={org.id} canEdit={canEditCosts} />
      </div>
      {region && type && (
        <Card title={t("devis.classes.example")}>
          <div className="grid items-end gap-3 sm:grid-cols-4">
            <Field label={t("devis.classes.region")}>
              <select className="input" value={region.id} onChange={(e) => setRegionId(e.target.value)}>
                {(regions.data ?? []).map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} (× {fmtNum(Number(r.coefficient), 3)})
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t("devis.classes.workType")}>
              <select className="input" value={type.id} onChange={(e) => setTypeId(e.target.value)}>
                {(workTypes.data ?? []).map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} (× {fmtNum(Number(w.coefficient), 3)})
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t("devis.library.basePrice")}>
              <div className="rounded-xl border border-line">
                <NumCell value={base} onCommit={setBase} nullable ariaLabel={t("devis.library.basePrice")} className="h-10" />
              </div>
            </Field>
            <div className="pb-1">
              <div className="eyebrow">{t("devis.classes.result", { factor: fmtNum(factor, 3) })}</div>
              <div className="num text-xl font-semibold">{fmtEur(round2((base ?? 0) * factor))}</div>
            </div>
          </div>
          <p className="mt-3 text-xs text-muted">{t("devis.classes.exampleHint")}</p>
        </Card>
      )}
    </div>
  );
}

function ClassList({ table, title, rows, orgId, canEdit }: { table: "price_regions" | "price_work_types"; title: string; rows: PriceRegion[]; orgId: string; canEdit: boolean }) {
  const { save, remove } = usePriceClassAdmin(table, orgId);
  const [name, setName] = useState("");
  const add = () => {
    if (!name.trim()) return;
    save.mutate({ name: name.trim(), coefficient: 1, position: rows.reduce((m, r) => Math.max(m, r.position), 0) + 1 }, { onSuccess: () => setName("") });
  };
  return (
    <Card title={title} padded={false}>
      {rows.length === 0 && <p className="px-4 py-4 text-sm text-muted">{t("devis.classes.empty")}</p>}
      <ul className="divide-y divide-line/60">
        {rows.map((r) => (
          <li key={r.id} className="flex items-center gap-2 px-3 py-1.5">
            <div className="min-w-0 flex-1">
              <TextCell value={r.name} onCommit={(v) => v.trim() && save.mutate({ id: r.id, name: v.trim() })} disabled={!canEdit} ariaLabel={t("common.name")} className="font-medium" />
            </div>
            <span className="text-xs text-muted">×</span>
            <div className="w-20">
              <NumCell value={Number(r.coefficient)} onCommit={(v) => v !== null && v > 0 && save.mutate({ id: r.id, coefficient: v })} decimals={3} disabled={!canEdit} ariaLabel={t("devis.classes.coefficient")} />
            </div>
            {canEdit && (
              <IconButton
                label={t("common.delete")}
                tone="bad"
                onClick={() => {
                  if (window.confirm(t("devis.classes.confirmDelete", { name: r.name }))) remove.mutate(r.id);
                }}
              >
                <Trash2 className="h-4 w-4" />
              </IconButton>
            )}
          </li>
        ))}
      </ul>
      {canEdit && (
        <form
          className="flex gap-2 border-t border-line/60 px-3 py-2.5"
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
        >
          <input className="input h-9" placeholder={t("devis.classes.addPlaceholder")} value={name} onChange={(e) => setName(e.target.value)} />
          <button type="submit" className="btn-outline h-9" disabled={!name.trim() || save.isPending}>
            <Plus className="h-4 w-4" />
            {t("common.add")}
          </button>
        </form>
      )}
      {(save.error || remove.error) && (
        <div className="px-3 pb-3">
          <ErrorNote error={save.error ?? remove.error} />
        </div>
      )}
    </Card>
  );
}
