/**
 * Affiche une version de plan (image ou PDF) avec ses points numérotés. Coordonnées relatives (0..1) à la page affichée,
 * pour que le point reste au bon endroit quelle que soit la taille de l'écran. Le moteur PDF n'est chargé qu'à l'ouverture d'un PDF.
 */
import { useEffect, useRef, useState, type MouseEvent } from "react";
import { ChevronLeft, ChevronRight, Download } from "lucide-react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { t } from "@/i18n";
import { cn } from "@/lib/utils";
import { ErrorNote, Spinner } from "@/components/ui";
import { useSignedUrl } from "./files";

export interface Pin {
  id: string;
  number: number | null;
  page: number;
  x: number;
  y: number;
  status: string;
}

interface Props {
  path: string;
  format: string;
  pins: Pin[];
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  /** Mode « poser un point » : un clic sur le plan rend la page et la position. */
  onPick?: (at: { page: number; x: number; y: number }) => void;
  /** Point en cours de saisie */
  pending?: { page: number; x: number; y: number } | null;
}

const pinTone = (status: string) => (status === "closed" ? "bg-ok text-white" : status === "answered" ? "bg-info text-white" : "bg-bad text-white");

export function PlanCanvas({ path, format, pins, selectedId, onSelect, onPick, pending }: Props) {
  const url = useSignedUrl(path);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const docRef = useRef<{ url: string; doc: Promise<PDFDocumentProxy> } | null>(null);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [rendering, setRendering] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const isPdf = format === "pdf";
  const isImage = format === "image";

  useEffect(() => setPage(1), [path]);

  // Le point sélectionné amène sa page.
  useEffect(() => {
    const p = pins.find((x) => x.id === selectedId);
    if (p && isPdf && p.page !== page) setPage(p.page);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  useEffect(() => {
    if (!isPdf || !url.data) return;
    let cancelled = false;
    let task: { cancel: () => void } | null = null;
    setRendering(true);
    setError(null);
    (async () => {
      const [pdfjs, worker] = await Promise.all([import("pdfjs-dist"), import("pdfjs-dist/build/pdf.worker.min.mjs?url")]);
      pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
      // Le document n'est téléchargé qu'une fois par lien : changer de page ne le recharge pas.
      if (docRef.current?.url !== url.data) docRef.current = { url: url.data!, doc: pdfjs.getDocument({ url: url.data }).promise };
      const doc = await docRef.current.doc;
      if (cancelled) return;
      setPages(doc.numPages);
      const pg = await doc.getPage(Math.min(page, doc.numPages));
      const canvas = canvasRef.current;
      const wrap = wrapRef.current;
      if (cancelled || !canvas || !wrap) return;
      const base = pg.getViewport({ scale: 1 });
      const width = Math.max(320, wrap.clientWidth);
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const viewport = pg.getViewport({ scale: (width / base.width) * ratio });
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      canvas.style.width = "100%";
      const r = pg.render({ canvas, viewport });
      task = r;
      await r.promise;
    })()
      .catch((e) => !cancelled && (e as { name?: string })?.name !== "RenderingCancelledException" && setError(e))
      .finally(() => !cancelled && setRendering(false));
    return () => {
      cancelled = true;
      task?.cancel();
    };
  }, [isPdf, url.data, page]);

  const pick = (e: MouseEvent<HTMLDivElement>) => {
    if (!onPick) return;
    const r = e.currentTarget.getBoundingClientRect();
    if (!r.width || !r.height) return;
    onPick({ page: isPdf ? page : 1, x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) });
  };

  if (url.isLoading) return <Spinner />;
  if (url.error) return <ErrorNote error={new Error(t("documents.files.denied"))} />;
  if (!url.data) return null;

  if (!isPdf && !isImage)
    return (
      <div className="rounded-xl border border-dashed border-line p-6 text-center text-sm text-muted">
        <p>{t("documents.plans.noViewer", { format: format.toUpperCase() })}</p>
        <a className="btn-outline mt-3 inline-flex" href={`${url.data}&download=`} rel="noopener noreferrer">
          <Download className="h-4 w-4" />
          {t("documents.files.download")}
        </a>
      </div>
    );

  const visible = pins.filter((p) => (isPdf ? Number(p.page) === page : true));
  const dot = (p: { x: number; y: number }, label: string, cls: string, key: string, onClick?: () => void) => (
    <button
      key={key}
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick?.();
      }}
      className={cn("absolute flex h-6 min-w-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full px-1 text-[11px] font-bold shadow-pop ring-2 ring-white", cls)}
      style={{ left: `${Number(p.x) * 100}%`, top: `${Number(p.y) * 100}%` }}
    >
      {label}
    </button>
  );

  return (
    <div ref={wrapRef}>
      {isPdf && pages > 1 && (
        <div className="mb-2 flex items-center justify-center gap-2 text-sm">
          <button type="button" className="btn-ghost h-8 w-8 px-0" disabled={page <= 1} onClick={() => setPage(page - 1)} aria-label={t("documents.plans.prevPage")}>
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="num">{t("documents.plans.pageOf", { page, pages })}</span>
          <button type="button" className="btn-ghost h-8 w-8 px-0" disabled={page >= pages} onClick={() => setPage(page + 1)} aria-label={t("documents.plans.nextPage")}>
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      )}
      <ErrorNote error={error ? new Error(t("documents.plans.renderError")) : null} />
      <div className={cn("relative overflow-hidden rounded-lg border border-line bg-white", onPick && "cursor-crosshair")} onClick={pick}>
        {isPdf ? <canvas ref={canvasRef} className="block w-full" /> : <img src={url.data} alt="" className="block w-full select-none" draggable={false} />}
        {isPdf && rendering && (
          <div className="absolute inset-0 flex items-center justify-center bg-white/60">
            <Spinner />
          </div>
        )}
        {visible.map((p) => dot(p, String(p.number ?? "•"), cn(pinTone(p.status), selectedId === p.id && "scale-125 ring-accent"), p.id, () => onSelect?.(p.id)))}
        {pending && (!isPdf || pending.page === page) && dot(pending, "+", "bg-accent text-white", "pending")}
      </div>
    </div>
  );
}
