/**
 * Structure du chantier : lots → postes → sous-postes, éditée comme un tableur.
 * Clavier : Entrée passe à la ligne suivante (et en crée une en fin de lot), Alt + ↑ / ↓ déplace la ligne,
 * Ctrl ou ⌘ + D la duplique. Chaque cellule s'enregistre à la sortie du champ.
 */
import { useEffect, useMemo, useState, type KeyboardEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, BookOpen, Copy, CornerDownRight, FileText, Plus, RefreshCw, Ruler, Trash2 } from "lucide-react";
import { t } from "@/i18n";
import { cn } from "@/lib/utils";
import { useOrg } from "@/app/org";
import { useCountrySetting, useItems, useLots, usePriceRegions, usePriceWorkTypes, useTrades } from "@/app/api";
import { fmtEur, fmtNum, fmtPct } from "@/lib/format";
import { itemTitle, type Item, type Lot, type Project } from "@/domain/types";
import { Badge, Card, EmptyState, ErrorNote, Spinner, Stat } from "@/components/ui";
import { STEP, positionBetween, useAddItems, useDeleteItem, useDeleteLot, useLibrary, useReorder, useSaveLot, useUpdateItem, type ItemInput } from "./api";
import { buildTree, classPrice, lineSale, marginPct, priceClass, priceForMargin, round2, totals, type ItemNode, type LotNode } from "./calc";
import { IconButton, NumCell, TextCell, cellColumn } from "./parts";
import { ItemDialog } from "./ItemDialog";
import { LibraryPicker } from "./LibraryPicker";
import { categoryOf, libraryCategories, matchTrade } from "./libraryMatch";
import type { VatRate } from "./types";

/** Lots proposés sur un chantier vide (§ 3.2), avec le métier du socle auquel ils se rattachent quand il existe. */
const DEFAULT_LOTS: { key: string; trade?: string }[] = [
  { key: "demolition", trade: "demolition" },
  { key: "installation", trade: "installation" },
  { key: "grosOeuvre", trade: "gros_oeuvre" },
  { key: "sanitaire", trade: "sanitaire" },
  { key: "chauffage", trade: "chauffage" },
  { key: "electricite", trade: "electricite" },
  { key: "menuiserie", trade: "menuiserie" },
  { key: "plafonnage", trade: "plafonnage" },
  { key: "carrelage", trade: "carrelage" },
  { key: "finitions", trade: "peinture" },
];

const byPosition = (a: Item, b: Item) => a.position - b.position || a.id.localeCompare(b.id);

export function StructureEditor({ project }: { project: Project }) {
  const { canEdit, canSeeCosts, canEditCosts } = useOrg();
  const qc = useQueryClient();
  const lotsQ = useLots(project.id);
  const itemsQ = useItems(project.id);
  const trades = useTrades(project.org_id);
  const regions = usePriceRegions(project.org_id);
  const workTypes = usePriceWorkTypes(project.org_id);
  const vatRates = useCountrySetting<VatRate[]>(project.country || "BE", "vat_rates");
  const library = useLibrary(project.org_id);

  const saveLot = useSaveLot(project.id, project.org_id);
  const deleteLot = useDeleteLot(project.id, project.org_id);
  const reorderLots = useReorder("lots", project.id, project.org_id);
  const addItems = useAddItems(project.id, project.org_id);
  const updateItem = useUpdateItem(project.id, project.org_id);
  const deleteItem = useDeleteItem(project.id, project.org_id);
  const reorderItems = useReorder("items", project.id, project.org_id);

  const [focus, setFocus] = useState<string | null>(null);
  const [detail, setDetail] = useState<Item | null>(null);
  const [pickerLot, setPickerLot] = useState<Lot | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<unknown>(null);

  const lots = useMemo(() => lotsQ.data ?? [], [lotsQ.data]);
  const items = useMemo(() => itemsQ.data ?? [], [itemsQ.data]);
  const tree = useMemo(() => buildTree(lots, items), [lots, items]);
  const tot = useMemo(() => totals(tree, items, project), [tree, items, project]);
  const pc = useMemo(() => priceClass(project, regions.data ?? [], workTypes.data ?? []), [project, regions.data, workTypes.data]);
  // Les lots portent les mêmes noms que les catégories de la bibliothèque : on les propose partout où un lot se nomme.
  const categories = useMemo(() => libraryCategories(library.data ?? []), [library.data]);
  const region = (regions.data ?? []).find((r) => r.id === project.region_id);
  const workType = (workTypes.data ?? []).find((w) => w.id === project.work_type_id);

  // Le curseur suit la ligne qu'on vient de créer ou de déplacer, une fois qu'elle est à l'écran.
  useEffect(() => {
    if (!focus) return;
    const el = document.querySelector<HTMLInputElement>(`[data-cell="${focus}"]`);
    if (el) {
      el.focus();
      setFocus(null);
    }
  }, [focus, items]);

  /** Enchaîne une action et montre son erreur s'il y en a une. */
  const act = async (fn: () => Promise<unknown>) => {
    setActionError(null);
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      setActionError(e);
    } finally {
      setBusy(false);
    }
  };

  const siblings = (lotId: string, parentId: string | null) => items.filter((i) => i.lot_id === lotId && (i.parent_id ?? null) === parentId).sort(byPosition);

  /** Position libre juste après `after` (ou en fin de liste) ; renumérote la fratrie s'il n'y a plus de place. */
  const freePosition = async (lotId: string, parentId: string | null, after: Item | null): Promise<number> => {
    const sibs = siblings(lotId, parentId);
    const idx = after ? sibs.findIndex((s) => s.id === after.id) : sibs.length - 1;
    const pos = positionBetween(sibs[idx]?.position, sibs[idx + 1]?.position);
    if (pos !== null) return pos;
    await reorderItems.mutateAsync(sibs.map((s) => s.id));
    return (idx + 1) * STEP + STEP / 2;
  };

  const insertItems = async (rows: ItemInput[]) => {
    const created = await addItems.mutateAsync(rows);
    // La ligne créée s'affiche sans attendre la relecture : le curseur peut s'y poser tout de suite.
    qc.setQueryData<Item[]>(["items", project.id], (old) => [...(old ?? []).filter((o) => !created.some((c) => c.id === o.id)), ...created]);
    return created;
  };

  const addAfter = (lotId: string, parentId: string | null, after: Item | null, preset: Partial<ItemInput> = {}) =>
    act(async () => {
      const position = await freePosition(lotId, parentId, after);
      const [created] = await insertItems([{ lot_id: lotId, parent_id: parentId, label: "", unit: after?.unit ?? "pce", quantity: 0, unit_price: 0, vat_rate: after?.vat_rate ?? null, trade_id: lots.find((l) => l.id === lotId)?.trade_id ?? null, origin: "free", position, ...preset }]);
      if (!created) return;
      // Écran large : le curseur se pose dans la nouvelle ligne. Téléphone : la fiche du poste s'ouvre.
      if (window.matchMedia("(min-width: 768px)").matches) setFocus(`${created.id}:label`);
      else setDetail(created);
    });

  const duplicate = (item: Item) =>
    act(async () => {
      const position = await freePosition(item.lot_id, item.parent_id, item);
      const copy = (i: Item): ItemInput => ({
        lot_id: i.lot_id, parent_id: i.parent_id, kind: i.kind, code: i.code, source_ref: i.source_ref, label: i.label, unit: i.unit, quantity: i.quantity,
        unit_price: i.unit_price, cost_price: i.cost_price, vat_rate: i.vat_rate, trade_id: i.trade_id, origin: i.origin, library_item_id: i.library_item_id,
        spec_description: i.spec_description, spec_materials: i.spec_materials, spec_standards: i.spec_standards, spec_execution: i.spec_execution,
        spec_included: i.spec_included, spec_excluded: i.spec_excluded, spec_interfaces: i.spec_interfaces, position: i.position,
      });
      // Le même poste ailleurs dans le chantier : la copie attend son emplacement (le métré, lui, n'est pas recopié).
      const [created] = await insertItems([{ ...copy(item), position }]);
      const kids = items.filter((i) => i.parent_id === item.id).sort(byPosition);
      if (created && kids.length) await insertItems(kids.map((k) => ({ ...copy(k), parent_id: created.id, location: k.location })));
      if (created) setFocus(`${created.id}:${created.kind === "text" || kids.length ? "label" : "location"}`);
    });

  const move = (item: Item, dir: -1 | 1, col: string) =>
    act(async () => {
      const sibs = siblings(item.lot_id, item.parent_id);
      const idx = sibs.findIndex((s) => s.id === item.id);
      const other = sibs[idx + dir];
      if (!other) return;
      if (other.position !== item.position) {
        await Promise.all([updateItem.mutateAsync({ id: item.id, position: other.position }), updateItem.mutateAsync({ id: other.id, position: item.position })]);
      } else {
        const ids = sibs.map((s) => s.id);
        [ids[idx], ids[idx + dir]] = [ids[idx + dir], ids[idx]];
        await reorderItems.mutateAsync(ids);
      }
      setFocus(`${item.id}:${col}`);
    });

  const remove = (item: Item, hasChildren: boolean) => {
    if ((hasChildren || item.label.trim() !== "") && !window.confirm(hasChildren ? t("devis.confirmDeleteParent") : t("devis.confirmDeleteItem"))) return;
    void act(() => deleteItem.mutateAsync(item.id));
  };

  const moveLot = (lot: Lot, dir: -1 | 1) =>
    act(async () => {
      const ids = lots.map((l) => l.id);
      const idx = ids.indexOf(lot.id);
      if (!ids[idx + dir]) return;
      [ids[idx], ids[idx + dir]] = [ids[idx + dir], ids[idx]];
      await reorderLots.mutateAsync(ids);
    });

  const addLot = (name = "") =>
    act(async () => {
      const created = await saveLot.mutateAsync({ name: name || t("devis.newLot"), position: (lots[lots.length - 1]?.position ?? 0) + STEP });
      setFocus(`lot-${created.id}:name`);
    });

  const addDefaultLots = () =>
    act(async () => {
      let position = lots[lots.length - 1]?.position ?? 0;
      for (const d of DEFAULT_LOTS) {
        position += STEP;
        await saveLot.mutateAsync({ name: t(`devis.defaultLots.${d.key}`), trade_id: (trades.data ?? []).find((x) => x.key === d.trade)?.id ?? null, position });
      }
    });

  /** Un lot par catégorie de la bibliothèque, sous le même nom, avec le métier qui lui correspond. */
  const addLibraryLots = () =>
    act(async () => {
      let position = lots[lots.length - 1]?.position ?? 0;
      for (const c of categories.filter((x) => !lots.some((l) => categoryOf(l.name, [x])))) {
        position += STEP;
        await saveLot.mutateAsync({ name: c, trade_id: matchTrade(c, trades.data ?? [])?.id ?? null, position });
      }
    });

  /** Le lot prend le nom d'une catégorie de la bibliothèque, et le métier qui va avec quand il y en a un. */
  const nameLotFromLibrary = (lot: Lot, category: string) => {
    const trade = matchTrade(category, trades.data ?? []);
    saveLot.mutate({ id: lot.id, name: category, ...(trade ? { trade_id: trade.id } : {}) });
  };

  /** Remet les postes issus de la bibliothèque au prix de la classe du chantier (après un changement de région ou de type). */
  const reapplyClass = () => {
    const lib = new Map((library.data ?? []).map((l) => [l.id, l]));
    const changes = items.filter((i) => i.library_item_id && lib.has(i.library_item_id)).map((i) => ({ id: i.id, unit_price: classPrice(Number(lib.get(i.library_item_id!)!.base_price), pc) })).filter((c) => c.unit_price !== Number(items.find((i) => i.id === c.id)!.unit_price));
    if (!changes.length) {
      window.alert(t("devis.reapplyNone"));
      return;
    }
    if (!window.confirm(t("devis.reapplyConfirm", { n: changes.length }))) return;
    void act(() => Promise.all(changes.map((c) => updateItem.mutateAsync(c))));
  };

  /** Ligne suivante dans l'ordre affiché du lot (postes puis leurs sous-postes). */
  const nextVisible = (lotNode: LotNode, item: Item): Item | null => {
    const flat = lotNode.nodes.flatMap((n) => [n.item, ...n.children]);
    return flat[flat.findIndex((i) => i.id === item.id) + 1] ?? null;
  };

  const onRowKey = (e: KeyboardEvent, lotNode: LotNode, item: Item) => {
    if (!canEdit) return;
    const col = cellColumn(e);
    if (e.key === "Enter") {
      e.preventDefault();
      (e.target as HTMLElement).blur();
      const next = nextVisible(lotNode, item);
      if (next) setFocus(`${next.id}:${next.kind === "text" ? "label" : col}`);
      else void addAfter(item.lot_id, item.parent_id, item);
    } else if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
      e.preventDefault();
      (e.target as HTMLElement).blur();
      void move(item, e.key === "ArrowUp" ? -1 : 1, col);
    } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "d") {
      e.preventDefault();
      (e.target as HTMLElement).blur();
      void duplicate(item);
    }
  };

  if (lotsQ.isLoading || itemsQ.isLoading) return <Spinner />;
  if (lotsQ.error || itemsQ.error) return <ErrorNote error={lotsQ.error ?? itemsQ.error} />;

  const grid = canSeeCosts
    ? "grid-cols-[76px_minmax(340px,1fr)_60px_84px_92px_72px_96px_76px_108px_148px]"
    : "grid-cols-[76px_minmax(340px,1fr)_60px_84px_96px_76px_108px_148px]";
  const minWidth = canSeeCosts ? "min-w-[1160px]" : "min-w-[1000px]";
  const defaultRate = Number(project.default_vat_rate);
  const minimumFee = Number(project.minimum_fee);

  const renderRow = (lotNode: LotNode, node: ItemNode | null, item: Item, isChild: boolean) => {
    const hasChildren = !!node && node.children.length > 0;
    const isText = item.kind === "text";
    const sale = hasChildren ? node!.sale : isText ? 0 : lineSale(item);
    const cost = item.cost_price === null || item.cost_price === undefined ? null : Number(item.cost_price);
    const unitMargin = cost === null ? null : marginPct(Number(item.unit_price), cost);
    const save = (patch: Partial<Item>) => updateItem.mutate({ id: item.id, ...patch });
    const locked = !canEdit;
    return (
      <div key={item.id} role="row" className={cn("grid items-center gap-1 border-t border-line/60 px-3 py-1", grid, isChild && "bg-surface-2/40")} onKeyDown={(e) => onRowKey(e, lotNode, item)}>
        <TextCell cell={`${item.id}:code`} value={item.code} onCommit={(v) => save({ code: v })} disabled={locked} placeholder={item.source_ref} ariaLabel={t("devis.cols.code")} className="num text-xs text-muted" />
        <div className={cn("flex min-w-0 items-center gap-1", isChild && "pl-5")}>
          {isChild && <CornerDownRight className="h-3.5 w-3.5 shrink-0 text-faint" />}
          <TextCell cell={`${item.id}:label`} value={item.label} onCommit={(v) => save({ label: v })} disabled={locked} placeholder={t(isText ? "devis.textPlaceholder" : "devis.labelPlaceholder")} ariaLabel={t("devis.cols.label")} className={cn(isText && "italic text-muted", hasChildren && "font-medium")} />
          {!isText && (
            <div className="w-28 shrink-0">
              <TextCell cell={`${item.id}:location`} value={item.location ?? ""} onCommit={(v) => save({ location: v.trim() })} disabled={locked} placeholder={t("devis.locationPlaceholder")} ariaLabel={t("devis.location")} className="text-xs text-muted" />
            </div>
          )}
          {!isText && (item.measure?.rows?.length ?? 0) > 0 && (
            <button type="button" className="shrink-0 text-accent" title={t("devis.measure.badge")} aria-label={t("devis.measure.badge")} onClick={() => setDetail(item)}>
              <Ruler className="h-3.5 w-3.5" />
            </button>
          )}
          {item.kind === "option" && <Badge tone="info">{t("devis.kinds.option")}</Badge>}
        </div>
        {isText ? (
          <div className={canSeeCosts ? "col-span-7" : "col-span-5"} />
        ) : (
          <>
            <TextCell cell={`${item.id}:unit`} value={item.unit} onCommit={(v) => save({ unit: v })} disabled={locked || hasChildren} ariaLabel={t("devis.cols.unit")} className="text-center" />
            <NumCell cell={`${item.id}:quantity`} value={hasChildren ? null : Number(item.quantity)} onCommit={(v) => save({ quantity: v ?? 0 })} disabled={locked || hasChildren} decimals={Number(item.quantity) % 1 === 0 ? 0 : 2} ariaLabel={t("devis.cols.quantity")} />
            {canSeeCosts && <NumCell cell={`${item.id}:cost_price`} value={hasChildren ? null : cost} onCommit={(v) => save({ cost_price: v })} disabled={!canEditCosts || hasChildren} nullable ariaLabel={t("devis.cols.cost")} placeholder="—" />}
            {canSeeCosts && (
              <NumCell
                cell={`${item.id}:margin`}
                value={hasChildren ? marginPct(node!.sale, node!.cost) : unitMargin}
                onCommit={(v) => {
                  const price = v === null || cost === null ? null : priceForMargin(cost, v);
                  if (price !== null) save({ unit_price: price });
                }}
                disabled={!canEditCosts || hasChildren || cost === null || cost <= 0}
                decimals={1}
                nullable
                ariaLabel={t("devis.cols.margin")}
                placeholder="—"
              />
            )}
            <NumCell cell={`${item.id}:unit_price`} value={hasChildren ? null : Number(item.unit_price)} onCommit={(v) => save({ unit_price: v ?? 0 })} disabled={locked || hasChildren} ariaLabel={t("devis.cols.unitPrice")} />
            <select className="h-8 w-full rounded-lg border border-transparent bg-transparent px-1 text-sm hover:border-line focus:border-accent/60 disabled:text-muted" value={item.vat_rate === null || item.vat_rate === undefined ? "" : String(Number(item.vat_rate))} disabled={locked || hasChildren || project.reverse_charge} aria-label={t("devis.cols.vat")} onChange={(e) => save({ vat_rate: e.target.value === "" ? null : Number(e.target.value) })}>
              <option value="">{fmtNum(defaultRate)} %</option>
              {(vatRates.data ?? []).filter((v) => Number(v.rate) !== defaultRate).map((v) => (
                <option key={v.rate} value={String(Number(v.rate))} title={v.label}>
                  {fmtNum(Number(v.rate))} %
                </option>
              ))}
            </select>
            <div className={cn("num px-2 text-right text-sm", item.kind === "option" ? "text-muted" : "font-medium")}>{fmtEur(sale)}</div>
          </>
        )}
        <div className="flex items-center justify-end">
          <IconButton label={t("devis.actions.detail")} onClick={() => setDetail(item)}>
            <FileText className="h-4 w-4" />
          </IconButton>
          {canEdit && !isChild && !isText && (
            <IconButton label={t("devis.actions.addSub")} onClick={() => void addAfter(item.lot_id, item.id, null, { unit: item.unit, vat_rate: item.vat_rate })} disabled={busy}>
              <CornerDownRight className="h-4 w-4" />
            </IconButton>
          )}
          {canEdit && (
            <IconButton label={t("devis.actions.duplicate")} onClick={() => void duplicate(item)} disabled={busy}>
              <Copy className="h-4 w-4" />
            </IconButton>
          )}
          {canEdit && (
            <IconButton label={t("common.delete")} onClick={() => remove(item, hasChildren)} tone="bad" disabled={busy}>
              <Trash2 className="h-4 w-4" />
            </IconButton>
          )}
        </div>
      </div>
    );
  };

  /** Ligne compacte pour téléphone : l'essentiel, et la fiche du poste au toucher. */
  const renderCompact = (node: ItemNode | null, item: Item, isChild: boolean) => {
    const hasChildren = !!node && node.children.length > 0;
    const isText = item.kind === "text";
    const sale = hasChildren ? node!.sale : isText ? 0 : lineSale(item);
    const quantity = Number(item.quantity);
    const facts = [item.code || item.source_ref, hasChildren ? null : `${fmtNum(quantity, quantity % 1 === 0 ? 0 : 2)} ${item.unit} × ${fmtEur(Number(item.unit_price))}`, item.kind === "option" ? t("devis.kinds.option") : null].filter(Boolean);
    return (
      <li key={item.id} className={cn("flex items-center gap-1 border-t border-line/60 py-2 pl-3 pr-1", isChild && "bg-surface-2/40 pl-7")}>
        <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setDetail(item)}>
          <span className={cn("block text-sm", isText ? "italic text-muted" : "font-medium")}>{itemTitle(item) || t(isText ? "devis.textPlaceholder" : "devis.labelPlaceholder")}</span>
          {!isText && <span className="num block text-xs text-muted">{facts.join(" · ")}</span>}
        </button>
        {!isText && <span className={cn("num shrink-0 px-1 text-sm", item.kind === "option" ? "text-muted" : "font-medium")}>{fmtEur(sale)}</span>}
        {canEdit && !isChild && !isText && (
          <IconButton label={t("devis.actions.addSub")} onClick={() => void addAfter(item.lot_id, item.id, null, { unit: item.unit, vat_rate: item.vat_rate })} disabled={busy}>
            <CornerDownRight className="h-4 w-4" />
          </IconButton>
        )}
        {canEdit && (
          <IconButton label={t("common.delete")} onClick={() => remove(item, hasChildren)} tone="bad" disabled={busy}>
            <Trash2 className="h-4 w-4" />
          </IconButton>
        )}
      </li>
    );
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label={t("devis.totalExcl")} value={fmtEur(tot.sale)} hint={tot.options > 0 ? t("devis.optionsHint", { amount: fmtEur(tot.options) }) : t("devis.countHint", { lots: lots.length, items: items.filter((i) => i.kind === "item").length })} />
        <Stat label={t("devis.totalIncl")} value={fmtEur(tot.totalIncl)} hint={project.reverse_charge ? t("devis.reverseCharge") : tot.vat.map((v) => `${fmtNum(v.rate)} % : ${fmtEur(v.vat)}`).join(" · ") || "—"} />
        {canSeeCosts && <Stat label={t("devis.costTotal")} value={fmtEur(tot.cost)} hint={t("devis.grossMargin", { amount: fmtEur(round2(tot.sale - tot.cost)) })} />}
        {canSeeCosts && <Stat label={t("devis.plannedMargin")} value={fmtPct(tot.margin)} tone={tot.margin === null ? undefined : tot.margin < 10 ? "bad" : tot.margin < 18 ? "warn" : "ok"} />}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
        <p className="text-muted">
          {t("devis.priceClass")} : <span className="font-medium text-fg">{[region?.name, workType?.name].filter(Boolean).join(" · ") || t("devis.noPriceClass")}</span>
          <span className="num ml-1">(× {fmtNum(pc.factor, 3)})</span>
          {(pc.accessPct > 0 || pc.urgencyPct > 0) && <span className="ml-1">{t("devis.surcharges", { access: fmtNum(pc.accessPct, 1), urgency: fmtNum(pc.urgencyPct, 1) })}</span>}
        </p>
        {canEdit && (
          <div className="flex flex-wrap gap-2">
            {canEditCosts && items.some((i) => i.library_item_id) && (
              <button type="button" className="btn-ghost h-9 px-3 text-xs" onClick={reapplyClass} disabled={busy}>
                <RefreshCw className="h-3.5 w-3.5" />
                {t("devis.reapply")}
              </button>
            )}
            <button type="button" className="btn-outline h-9" onClick={() => void addLot()} disabled={busy}>
              <Plus className="h-4 w-4" />
              {t("devis.addLot")}
            </button>
          </div>
        )}
      </div>

      {minimumFee > 0 && tot.sale > 0 && tot.sale < minimumFee && (
        <div className="rounded-xl border border-warn/40 bg-warn/10 px-4 py-3 text-sm">{t("devis.minimumFee", { fee: fmtEur(minimumFee), total: fmtEur(tot.sale), gap: fmtEur(round2(minimumFee - tot.sale)) })}</div>
      )}
      <ErrorNote error={actionError ?? updateItem.error ?? saveLot.error} />

      {lots.length === 0 ? (
        <EmptyState
          title={t("devis.emptyTitle")}
          body={t("devis.emptyBody")}
          action={
            canEdit && (
              <div className="flex flex-wrap justify-center gap-2">
                {categories.length > 0 && (
                  <button type="button" className="btn-accent" onClick={() => void addLibraryLots()} disabled={busy}>
                    {t("devis.addLibraryLots", { n: categories.length })}
                  </button>
                )}
                <button type="button" className={categories.length > 0 ? "btn-outline" : "btn-accent"} onClick={addDefaultLots} disabled={busy}>
                  {t("devis.addDefaultLots")}
                </button>
                <button type="button" className="btn-outline" onClick={() => void addLot()} disabled={busy}>
                  {t("devis.addLot")}
                </button>
              </div>
            )
          }
        />
      ) : (
        tree.map((lotNode, lotIndex) => {
          const { lot } = lotNode;
          const lotMargin = marginPct(lotNode.sale, lotNode.cost);
          return (
            <Card key={lot.id} padded={false}>
              <div className="flex flex-wrap items-center gap-2 px-3 py-2.5">
                <div className="w-16">
                  <TextCell value={lot.code} onCommit={(v) => saveLot.mutate({ id: lot.id, code: v })} disabled={!canEdit} ariaLabel={t("devis.lotCode")} placeholder={t("devis.lotCodeShort")} className="num text-xs text-muted" />
                </div>
                <div className="min-w-[160px] flex-1">
                  <TextCell cell={`lot-${lot.id}:name`} value={lot.name} onCommit={(v) => v.trim() && saveLot.mutate({ id: lot.id, name: v.trim() })} disabled={!canEdit} ariaLabel={t("devis.lotName")} className="text-base font-semibold" />
                </div>
                {categories.length > 0 && (
                  <label className="flex items-center gap-1.5 text-xs text-muted" title={t("devis.lotFromLibraryHint")}>
                    {t("devis.lotFromLibrary")}
                    <select className="input h-8 w-44 text-xs" value={categoryOf(lot.name, categories) ?? ""} disabled={!canEdit} aria-label={t("devis.lotFromLibraryHint")} onChange={(e) => e.target.value && nameLotFromLibrary(lot, e.target.value)}>
                      <option value="">{t("devis.lotFreeName")}</option>
                      {categories.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <label className="flex items-center gap-1.5 text-xs text-muted" title={t("devis.tradeHint")}>
                  {t("devis.trade")}
                  <select className="input h-8 w-40 text-xs" value={lot.trade_id ?? ""} disabled={!canEdit} aria-label={t("devis.tradeHint")} onChange={(e) => saveLot.mutate({ id: lot.id, trade_id: e.target.value || null })}>
                    <option value="">{t("devis.noTrade")}</option>
                    {(trades.data ?? []).map((tr) => (
                      <option key={tr.id} value={tr.id}>
                        {tr.label}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="num ml-auto text-right text-sm">
                  <span className="font-semibold">{fmtEur(lotNode.sale)}</span>
                  {canSeeCosts && lotMargin !== null && <span className="ml-2 text-xs text-muted">{t("devis.marginShort", { pct: fmtPct(lotMargin) })}</span>}
                </div>
                {canEdit && (
                  <div className="flex items-center">
                    <IconButton label={t("devis.actions.moveUp")} onClick={() => void moveLot(lot, -1)} disabled={busy || lotIndex === 0}>
                      <ArrowUp className="h-4 w-4" />
                    </IconButton>
                    <IconButton label={t("devis.actions.moveDown")} onClick={() => void moveLot(lot, 1)} disabled={busy || lotIndex === tree.length - 1}>
                      <ArrowDown className="h-4 w-4" />
                    </IconButton>
                    <IconButton
                      label={t("devis.actions.deleteLot")}
                      tone="bad"
                      disabled={busy}
                      onClick={() => {
                        if (lotNode.nodes.length === 0 || window.confirm(t("devis.confirmDeleteLot", { n: lotNode.nodes.length }))) void act(() => deleteLot.mutateAsync(lot.id));
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </IconButton>
                  </div>
                )}
              </div>
              <ul className="md:hidden">{lotNode.nodes.map((node) => [renderCompact(node, node.item, false), ...node.children.map((c) => renderCompact(null, c, true))])}</ul>
              <div className="hidden overflow-x-auto md:block">
                <div className={minWidth} role="table">
                  {lotNode.nodes.length > 0 && (
                    <div role="row" className={cn("eyebrow grid gap-1 border-t border-line/60 bg-surface-2/60 px-3 py-2", grid)}>
                      <div className="px-2">{t("devis.cols.code")}</div>
                      <div className="px-2">{t("devis.cols.label")}</div>
                      <div className="text-center">{t("devis.cols.unit")}</div>
                      <div className="px-2 text-right">{t("devis.cols.quantity")}</div>
                      {canSeeCosts && <div className="px-2 text-right">{t("devis.cols.cost")}</div>}
                      {canSeeCosts && <div className="px-2 text-right">{t("devis.cols.margin")}</div>}
                      <div className="px-2 text-right">{t("devis.cols.unitPrice")}</div>
                      <div className="px-1">{t("devis.cols.vat")}</div>
                      <div className="px-2 text-right">{t("devis.cols.total")}</div>
                      <div />
                    </div>
                  )}
                  {lotNode.nodes.map((node) => [renderRow(lotNode, node, node.item, false), ...node.children.map((c) => renderRow(lotNode, null, c, true))])}
                </div>
              </div>
              {canEdit && (
                <div className="flex flex-wrap gap-2 border-t border-line/60 px-3 py-2">
                  <button type="button" className="btn-ghost h-8 px-3 text-xs" onClick={() => void addAfter(lot.id, null, null)} disabled={busy}>
                    <Plus className="h-3.5 w-3.5" />
                    {t("devis.addItem")}
                  </button>
                  <button type="button" className="btn-ghost h-8 px-3 text-xs" onClick={() => setPickerLot(lot)} disabled={busy}>
                    <BookOpen className="h-3.5 w-3.5" />
                    {t("devis.fromLibrary")}
                  </button>
                  <button type="button" className="btn-ghost h-8 px-3 text-xs" onClick={() => void addAfter(lot.id, null, null, { kind: "text", unit: "" })} disabled={busy}>
                    {t("devis.addText")}
                  </button>
                  <button type="button" className="btn-ghost h-8 px-3 text-xs" onClick={() => void addAfter(lot.id, null, null, { kind: "option" })} disabled={busy}>
                    {t("devis.addOption")}
                  </button>
                </div>
              )}
            </Card>
          );
        })
      )}

      {lots.length > 0 && (
        <Card>
          <dl className="ml-auto max-w-sm space-y-1.5 text-sm">
            <div className="flex justify-between gap-6">
              <dt className="text-muted">{t("devis.totalExcl")}</dt>
              <dd className="num font-medium">{fmtEur(tot.sale)}</dd>
            </div>
            {project.reverse_charge ? (
              <div className="flex justify-between gap-6">
                <dt className="text-muted">{t("devis.vatLabel")}</dt>
                <dd className="text-right text-xs text-muted">{t("devis.reverseCharge")}</dd>
              </div>
            ) : (
              tot.vat.map((v) => (
                <div key={v.rate} className="flex justify-between gap-6">
                  <dt className="text-muted">{t("devis.vatLine", { rate: fmtNum(v.rate), base: fmtEur(v.base) })}</dt>
                  <dd className="num">{fmtEur(v.vat)}</dd>
                </div>
              ))
            )}
            <div className="flex justify-between gap-6 border-t border-line/70 pt-2 text-base">
              <dt className="font-semibold">{t("devis.totalIncl")}</dt>
              <dd className="num font-semibold">{fmtEur(tot.totalIncl)}</dd>
            </div>
            {tot.options > 0 && (
              <div className="flex justify-between gap-6 text-muted">
                <dt>{t("devis.optionsTotal")}</dt>
                <dd className="num">{fmtEur(tot.options)}</dd>
              </div>
            )}
          </dl>
          {canEdit && <p className="mt-4 hidden text-xs text-faint md:block">{t("devis.keyboardHelp")}</p>}
        </Card>
      )}

      {detail && <ItemDialog project={project} item={items.find((i) => i.id === detail.id) ?? detail} hasChildren={items.some((i) => i.parent_id === detail.id)} priceClass={pc} onClose={() => setDetail(null)} />}
      {pickerLot && (
        <LibraryPicker
          project={project}
          lot={pickerLot}
          priceClass={pc}
          onClose={() => setPickerLot(null)}
          onInsert={(rows) =>
            act(async () => {
              const sibs = siblings(pickerLot.id, null);
              let position = sibs[sibs.length - 1]?.position ?? 0;
              await insertItems(rows.map((r) => ({ ...r, lot_id: pickerLot.id, position: (position += STEP) })));
              setPickerLot(null);
            })
          }
        />
      )}
    </div>
  );
}
