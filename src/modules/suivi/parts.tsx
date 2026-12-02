/** Pièces communes du suivi : photos rattachées à un objet (journal, réserve, check-list), choix de fichiers avant enregistrement. */
import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Camera, MapPin, Trash2, X } from "lucide-react";
import type { Project } from "@/domain/types";
import { fileUrl } from "@/lib/db";
import { fmtDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { t } from "@/i18n";
import { ErrorNote, Modal } from "@/components/ui";
import { useAddPhoto, useDeletePhoto } from "./api";
import type { Photo, PhotoRef } from "./types";

/** Même clé de cache que le module Documents : un lien déjà délivré n'est pas redemandé. */
const useSignedUrl = (path: string | null | undefined) => useQuery({ queryKey: ["file_url", path], enabled: !!path, staleTime: 8 * 60_000, gcTime: 9 * 60_000, retry: false, queryFn: () => fileUrl(path!, 600) });

function Thumb({ photo, onOpen, size }: { photo: Photo; onOpen: () => void; size: string }) {
  const url = useSignedUrl(photo.file_path);
  return (
    <button type="button" onClick={onOpen} className={cn("shrink-0 overflow-hidden rounded-lg border border-line bg-surface-2", size)} title={photo.title}>
      {url.data ? <img src={url.data} alt={photo.title} className="h-full w-full object-cover" loading="lazy" /> : <span className="flex h-full w-full items-center justify-center text-faint">{url.isError ? "!" : "…"}</span>}
    </button>
  );
}

function Viewer({ photo, onClose, onDelete }: { photo: Photo | null; onClose: () => void; onDelete?: (id: string) => void }) {
  const url = useSignedUrl(photo?.file_path);
  return (
    <Modal
      open={!!photo}
      onClose={onClose}
      wide
      title={photo?.title ?? ""}
      footer={
        photo && onDelete ? (
          <button type="button" className="btn-ghost mr-auto text-bad" onClick={() => onDelete(photo.id)}>
            <Trash2 className="h-4 w-4" />
            {t("common.delete")}
          </button>
        ) : undefined
      }
    >
      {url.data && <img src={url.data} alt={photo?.title ?? ""} className="mx-auto max-h-[70vh] rounded-lg" />}
      {url.isError && <ErrorNote error={new Error(t("suivi.photos.denied"))} />}
      {photo && (
        <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
          <span>{t("suivi.photos.takenAt", { date: fmtDateTime(photo.taken_at ?? photo.created_at) })}</span>
          {photo.room && <span>{photo.room}</span>}
          {photo.latitude !== null && photo.longitude !== null && (
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3 w-3" />
              {Number(photo.latitude).toFixed(5)}, {Number(photo.longitude).toFixed(5)}
            </span>
          )}
        </p>
      )}
    </Modal>
  );
}

/** Photos d'un objet : vignettes, agrandissement, ajout depuis l'appareil photo ou la galerie. */
export function PhotoStrip({ project, photos, refType, refId, canAdd, room, lotId, small, title, onAdded }: { project: Project; photos: Photo[]; refType: PhotoRef; refId: string; canAdd: boolean; room?: string; lotId?: string | null; small?: boolean; title?: string; onAdded?: (photo: Photo) => void }) {
  const add = useAddPhoto(project);
  const remove = useDeletePhoto(project.id);
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState<Photo | null>(null);
  const size = small ? "h-12 w-12" : "h-16 w-16";
  const onFiles = async (files: FileList | null) => {
    for (const file of Array.from(files ?? [])) {
      const photo = await add.mutateAsync({ file, refType, refId, room, lotId, title }).catch(() => null);
      if (photo) onAdded?.(photo);
    }
    if (input.current) input.current.value = "";
  };
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        {photos.map((p) => (
          <Thumb key={p.id} photo={p} size={size} onOpen={() => setOpen(p)} />
        ))}
        {canAdd && (
          <>
            <button type="button" className={cn("flex shrink-0 flex-col items-center justify-center gap-0.5 rounded-lg border border-dashed border-line text-[10px] text-muted hover:bg-surface-2", size)} onClick={() => input.current?.click()} disabled={add.isPending} title={t("suivi.photos.add")}>
              <Camera className="h-4 w-4" />
              {add.isPending ? "…" : t("suivi.photos.addShort")}
            </button>
            <input ref={input} type="file" accept="image/*" multiple className="hidden" onChange={(e) => void onFiles(e.target.files)} />
          </>
        )}
        {!canAdd && photos.length === 0 && <span className="text-xs text-faint">{t("suivi.photos.none")}</span>}
      </div>
      {(add.error || remove.error) && (
        <div className="mt-2">
          <ErrorNote error={add.error ?? remove.error} />
        </div>
      )}
      <Viewer photo={open} onClose={() => setOpen(null)} onDelete={canAdd ? (id) => remove.mutate(id, { onSuccess: () => setOpen(null) }) : undefined} />
    </div>
  );
}

/** Photos choisies avant que l'objet n'existe (nouvelle réserve, nouvelle entrée) : elles partent après l'enregistrement. */
export function FilePicker({ files, onChange }: { files: File[]; onChange: (files: File[]) => void }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        {files.map((f, i) => (
          <span key={`${f.name}-${i}`} className="inline-flex max-w-[12rem] items-center gap-1 rounded-lg border border-line px-2 py-1 text-xs">
            <span className="truncate">{f.name}</span>
            <button type="button" onClick={() => onChange(files.filter((_, j) => j !== i))} aria-label={t("common.remove")}>
              <X className="h-3 w-3" />
            </button>
          </span>
        ))}
        <button type="button" className="btn-outline h-9 text-xs" onClick={() => input.current?.click()}>
          <Camera className="h-4 w-4" />
          {t("suivi.photos.add")}
        </button>
        <input
          ref={input}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => {
            onChange([...files, ...Array.from(e.target.files ?? [])]);
            e.target.value = "";
          }}
        />
      </div>
    </div>
  );
}

/** Interrupteur à segments (filtres). */
export function Segments<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string; count?: number }[]; onChange: (v: T) => void }) {
  return (
    <div className="scrollbar-none -mx-1 flex max-w-full gap-0.5 overflow-x-auto px-1">
      <div className="inline-flex rounded-xl border border-line p-0.5">
        {options.map((o) => (
          <button key={o.value} type="button" onClick={() => onChange(o.value)} className={cn("whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-medium", value === o.value ? "bg-fg text-bg" : "text-muted")}>
            {o.label}
            {o.count !== undefined && <span className="num ml-1 opacity-70">{o.count}</span>}
          </button>
        ))}
      </div>
    </div>
  );
}
