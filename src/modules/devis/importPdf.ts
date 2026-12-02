/**
 * Lecture d'un métré en PDF (PDF contenant du texte, pas une image numérisée).
 * Les textes d'une page sont regroupés en lignes par leur hauteur, puis rangés en colonnes d'après la ligne
 * d'en-tête : chaque cellule va dans la colonne d'en-tête qu'elle recouvre le plus.
 */
import { guessMapping, type Grid } from "./importFile";

export interface PdfText {
  str: string;
  x: number;
  y: number;
  w: number;
}
interface Cell {
  text: string;
  x0: number;
  x1: number;
}

/** Écart horizontal (en points) au-delà duquel deux textes d'une même ligne sont deux cellules. */
const GAP = 7;

function pageLines(items: PdfText[]): Cell[][] {
  const sorted = items.filter((i) => i.str.trim() !== "").sort((a, b) => b.y - a.y || a.x - b.x);
  const lines: PdfText[][] = [];
  for (const it of sorted) {
    const last = lines[lines.length - 1];
    if (last && Math.abs(last[0].y - it.y) <= 2.5) last.push(it);
    else lines.push([it]);
  }
  return lines.map((line) => {
    const cells: Cell[] = [];
    for (const it of line.sort((a, b) => a.x - b.x)) {
      const prev = cells[cells.length - 1];
      const gap = prev ? it.x - prev.x1 : Infinity;
      if (prev && gap < GAP) {
        prev.text += (gap > 0.8 && !prev.text.endsWith(" ") ? " " : "") + it.str;
        prev.x1 = it.x + it.w;
      } else cells.push({ text: it.str, x0: it.x, x1: it.x + it.w });
    }
    return cells;
  });
}

/** Grille de texte à partir des textes positionnés de chaque page. */
export function pdfGrid(pages: PdfText[][]): Grid {
  const lines = pages.flatMap(pageLines);
  let header = -1;
  for (let i = 0; i < Math.min(lines.length, 60); i++) {
    const m = guessMapping(lines[i].map((c) => c.text));
    if (m.label !== undefined && Object.keys(m).length >= 2) {
      header = i;
      break;
    }
  }
  // Pas d'en-tête reconnu : on rend les cellules telles quelles, l'utilisateur choisira les colonnes.
  if (header < 0) return lines.map((l) => l.map((c) => c.text.trim()));

  const cols = lines[header];
  const lows = cols.map((c, i) => (i === 0 ? -Infinity : (cols[i - 1].x1 + c.x0) / 2));
  const colOf = (cell: Cell) => {
    let best = 0;
    let bestOverlap = -Infinity;
    for (let i = 0; i < cols.length; i++) {
      const overlap = Math.min(cell.x1, lows[i + 1] ?? Infinity) - Math.max(cell.x0, lows[i]);
      if (overlap > bestOverlap) {
        best = i;
        bestOverlap = overlap;
      }
    }
    return best;
  };
  const head = cols.map((c) => c.text.trim());
  const mapping = guessMapping(head);
  const textCols = new Set([mapping.label, mapping.description].filter((c): c is number => c !== undefined));
  const grid: Grid = [head];
  for (const line of lines.slice(header + 1)) {
    const row = cols.map(() => "");
    for (const cell of line) {
      const k = colOf(cell);
      row[k] = row[k] ? `${row[k]} ${cell.text.trim()}` : cell.text.trim();
    }
    if (row.join("|") === head.join("|")) continue; // en-tête répété en haut de page
    const filled = row.map((c, i) => (c ? i : -1)).filter((i) => i >= 0);
    const prev = grid[grid.length - 1];
    const prevIsData = grid.length > 1 && prev.some((c, i) => c && !textCols.has(i) && i !== mapping.ref);
    const text = filled.map((i) => row[i]).join(" ");
    // Suite d'un libellé coupé sur deux lignes : seulement du texte, en minuscules, sous une ligne de poste.
    if (filled.length > 0 && filled.every((i) => textCols.has(i)) && prevIsData && text !== text.toUpperCase()) {
      // Un mot coupé en fin de ligne (« oscillo- ») est recollé sans espace.
      for (const i of filled) prev[i] = !prev[i] ? row[i] : prev[i].endsWith("-") ? prev[i] + row[i] : `${prev[i]} ${row[i]}`;
      continue;
    }
    grid.push(row);
  }
  return grid;
}

/** Lit un PDF déposé. Lève « scanned » quand le PDF ne contient pas de texte (document numérisé). */
export async function parsePdf(buffer: ArrayBuffer): Promise<Grid> {
  const [pdfjs, worker] = await Promise.all([import("pdfjs-dist"), import("pdfjs-dist/build/pdf.worker.min.mjs?url")]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buffer) }).promise;
  const pages: PdfText[][] = [];
  for (let p = 1; p <= Math.min(doc.numPages, 60); p++) {
    const content = await (await doc.getPage(p)).getTextContent();
    pages.push(content.items.flatMap((it) => ("str" in it ? [{ str: it.str, x: Number(it.transform[4]), y: Number(it.transform[5]), w: Number(it.width) }] : [])));
  }
  const grid = pdfGrid(pages);
  if (grid.length < 2) throw new Error("scanned");
  return grid;
}
