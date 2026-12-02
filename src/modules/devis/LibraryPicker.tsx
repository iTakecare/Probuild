/** Choix de postes dans la bibliothèque : le prix de base est porté à la classe de prix du chantier (§ 3.4). */
import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { t } from "@/i18n";
import { cn } from "@/lib/utils";
import { fmtEur, fmtNum } from "@/lib/format";
import type { Lot, Project } from "@/domain/types";
import { EmptyState, ErrorNote, Modal, Spinner } from "@/components/ui";
import { useLibrary, type ItemInput } from "./api";
import { classPrice, type PriceClass } from "./calc";
import type { LibraryItem } from "./types";

const plain = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Poste de chantier créé à partir d'un poste de bibliothèque, au prix de la classe du chantier. */
export function fromLibrary(lib: LibraryItem, pc: PriceClass, cctb: boolean): Omit<ItemInput, "lot_id"> {
  return {
    code: cctb && lib.cctb_code ? lib.cctb_code : lib.code,
    label: lib.label,
    unit: lib.unit,
    quantity: 1,
    unit_price: classPrice(Number(lib.base_price), pc),
    cost_price: lib.cost_price,
    vat_rate: lib.vat_rate,
    trade_id: lib.trade_id,
    origin: "library",
    library_item_id: lib.id,
    spec_description: lib.spec_description,
    spec_materials: lib.spec_materials,
    spec_standards: lib.spec_standards,
    spec_execution: lib.spec_execution,
    spec_included: lib.spec_included,
    spec_excluded: lib.spec_excluded,
    spec_interfaces: lib.spec_interfaces,
  };
}

export function LibraryPicker({ project, lot, priceClass, onClose, onInsert }: { project: Project; lot: Lot; priceClass: PriceClass; onClose: () => void; onInsert: (rows: Omit<ItemInput, "lot_id">[]) => void }) {
  const library = useLibrary(project.org_id);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string | null>(null);
  const [onlyTrade, setOnlyTrade] = useState(!!lot.trade_id);
  const [cctb, setCctb] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);

  const active = useMemo(() => (library.data ?? []).filter((l) => l.active), [library.data]);
  const categories = useMemo(() => [...new Set(active.map((l) => l.category).filter(Boolean))].sort((a, b) => a.localeCompare(b)), [active]);
  const hasTradeMatch = active.some((l) => l.trade_id && l.trade_id === lot.trade_id);
  const shown = useMemo(() => {
    const q = plain(query.trim());
    return active.filter((l) => (!category || l.category === category) && (!onlyTrade || !hasTradeMatch || l.trade_id === lot.trade_id) && (!q || plain(`${l.code} ${l.cctb_code} ${l.label} ${l.category}`).includes(q)));
  }, [active, query, category, onlyTrade, hasTradeMatch, lot.trade_id]);
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={t("devis.picker.title", { lot: lot.name })}
      footer={
        <>
          <span className="mr-auto text-xs text-muted">{t("devis.picker.classHint", { factor: fmtNum(priceClass.factor, 3) })}</span>
          <button type="button" className="btn-ghost" onClick={onClose}>
            {t("common.cancel")}
          </button>
          <button type="button" className="btn-primary" disabled={!picked.length} onClick={() => onInsert(picked.map((id) => fromLibrary(active.find((l) => l.id === id)!, priceClass, cctb)))}>
            {t("devis.picker.insert", { n: picked.length })}
          </button>
        </>
      }
    >
      <div className="space-y-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-faint" />
          <input className="input pl-9" autoFocus placeholder={t("devis.picker.search")} value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button type="button" className={cn("rounded-full px-3 py-1 text-xs font-medium", !category ? "bg-fg text-bg" : "bg-surface-2 text-muted")} onClick={() => setCategory(null)}>
            {t("devis.library.allCategories")}
          </button>
          {categories.map((c) => (
            <button key={c} type="button" className={cn("rounded-full px-3 py-1 text-xs font-medium", category === c ? "bg-fg text-bg" : "bg-surface-2 text-muted")} onClick={() => setCategory(c)}>
              {c}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-4 text-xs text-muted">
          {hasTradeMatch && (
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={onlyTrade} onChange={(e) => setOnlyTrade(e.target.checked)} />
              {t("devis.picker.onlyTrade")}
            </label>
          )}
          {active.some((l) => l.cctb_code) && (
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={cctb} onChange={(e) => setCctb(e.target.checked)} />
              {t("devis.picker.cctb")}
            </label>
          )}
        </div>
        {library.isLoading ? (
          <Spinner />
        ) : library.error ? (
          <ErrorNote error={library.error} />
        ) : shown.length === 0 ? (
          <EmptyState title={t("devis.picker.empty")} body={t("devis.picker.emptyBody")} />
        ) : (
          <ul className="divide-y divide-line/60 rounded-xl border border-line">
            {shown.map((l) => (
              <li key={l.id}>
                <label className="flex cursor-pointer items-center gap-3 px-3 py-2 text-sm hover:bg-surface-2/60">
                  <input type="checkbox" checked={picked.includes(l.id)} onChange={() => toggle(l.id)} />
                  <span className="num w-20 shrink-0 text-xs text-muted">{cctb && l.cctb_code ? l.cctb_code : l.code}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{l.label}</span>
                    {l.category && <span className="block truncate text-xs text-muted">{l.category}</span>}
                  </span>
                  <span className="num shrink-0 text-right">
                    <span className="block font-medium">
                      {fmtEur(classPrice(Number(l.base_price), priceClass))} / {l.unit}
                    </span>
                    {priceClass.factor !== 1 && <span className="block text-xs text-muted">{t("devis.picker.base", { price: fmtEur(Number(l.base_price)) })}</span>}
                  </span>
                </label>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  );
}
