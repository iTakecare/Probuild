/** Documents du chantier, rangés par dossier : dépôt, aperçu, visibilité par rôle. */
import { useMemo, useState, type FormEvent } from "react";
import { Eye, FileText, FolderOpen, Image as ImageIcon, Pencil, Search, Trash2, Upload } from "lucide-react";
import { t } from "@/i18n";
import { useOrg } from "@/app/org";
import { useLots } from "@/app/api";
import { fmtDate } from "@/lib/format";
import type { Project, ProjectRole } from "@/domain/types";
import { Badge, Card, EmptyState, ErrorNote, Field, Modal, Spinner } from "@/components/ui";
import { useDeleteDocument, useDocuments, useSaveDocument, useUploadDocuments } from "./api";
import { DOC_CATEGORIES, SHARE_ROLES, isImage, type DocumentRow } from "./types";
import { FilePreview, fmtSize } from "./files";

interface Draft {
  id?: string;
  files: File[];
  category: string;
  title: string;
  comment: string;
  lot_id: string | null;
  room: string;
  visible_to: ProjectRole[];
}
const blank: Draft = { files: [], category: "other", title: "", comment: "", lot_id: null, room: "", visible_to: [] };

export function RolesPicker({ value, onChange, roles = SHARE_ROLES }: { value: ProjectRole[]; onChange: (v: ProjectRole[]) => void; roles?: ProjectRole[] }) {
  return (
    <div className="grid gap-1.5 sm:grid-cols-2">
      {roles.map((r) => (
        <label key={r} className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={value.includes(r)} onChange={(e) => onChange(e.target.checked ? [...value, r] : value.filter((x) => x !== r))} />
          {t(`roles.project.${r}`)}
        </label>
      ))}
    </div>
  );
}

export function DocumentsPanel({ project }: { project: Project }) {
  const { canEdit } = useOrg();
  const docs = useDocuments(project.id);
  const lots = useLots(project.id);
  const upload = useUploadDocuments(project.org_id, project.id);
  const save = useSaveDocument(project.id);
  const remove = useDeleteDocument(project.id);
  const [category, setCategory] = useState("all");
  const [search, setSearch] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [preview, setPreview] = useState<DocumentRow | null>(null);

  const lotName = useMemo(() => new Map((lots.data ?? []).map((l) => [l.id, `${l.code} ${l.name}`.trim()])), [lots.data]);
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const d of docs.data ?? []) m.set(d.category, (m.get(d.category) ?? 0) + 1);
    return m;
  }, [docs.data]);
  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (docs.data ?? []).filter((d) => (category === "all" || d.category === category) && (!q || `${d.title} ${d.comment} ${d.room}`.toLowerCase().includes(q)));
  }, [docs.data, category, search]);
  const folders = DOC_CATEGORIES.filter((c) => counts.has(c));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    const values = { category: draft.category, title: draft.title.trim(), comment: draft.comment.trim(), lot_id: draft.lot_id, room: draft.room.trim(), visible_to: draft.visible_to, client_visible: draft.visible_to.includes("client") };
    if (draft.id) save.mutate({ id: draft.id, ...values }, { onSuccess: () => setDraft(null) });
    else if (draft.files.length) upload.mutate({ files: draft.files, values }, { onSuccess: () => setDraft(null) });
  };
  const busy = upload.isPending || save.isPending;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" />
          <input className="input pl-9" placeholder={t("common.search")} value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        {canEdit && (
          <button type="button" className="btn-accent ml-auto" onClick={() => setDraft({ ...blank, category: category === "all" ? "other" : category })}>
            <Upload className="h-4 w-4" />
            {t("documents.docs.upload")}
          </button>
        )}
      </div>

      {folders.length > 0 && (
        <div className="scrollbar-none -mx-1 flex gap-1.5 overflow-x-auto px-1">
          {["all", ...folders].map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCategory(c)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium ${category === c ? "border-accent bg-accent/10 text-accent" : "border-line text-muted hover:text-fg"}`}
            >
              <FolderOpen className="h-3.5 w-3.5" />
              {c === "all" ? t("common.all") : t(`documents.categories.${c}`)}
              <span className="num text-faint">{c === "all" ? (docs.data ?? []).length : counts.get(c)}</span>
            </button>
          ))}
        </div>
      )}

      <ErrorNote error={docs.error ?? remove.error} />
      {docs.isLoading ? (
        <Spinner />
      ) : shown.length === 0 ? (
        <EmptyState icon={<FileText className="h-8 w-8" />} title={(docs.data ?? []).length === 0 ? t("documents.docs.empty") : t("documents.docs.noMatch")} body={(docs.data ?? []).length === 0 ? t("documents.docs.emptyBody") : undefined} />
      ) : (
        <Card padded={false}>
          <ul className="divide-y divide-line/70">
            {shown.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center gap-3 px-4 py-3 sm:px-5">
                <button type="button" className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => setPreview(d)}>
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-surface-2 text-muted">
                    {isImage(d.mime_type, d.file_path) ? <ImageIcon className="h-4 w-4" /> : <FileText className="h-4 w-4" />}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">{d.title || t("documents.docs.untitled")}</span>
                    <span className="block truncate text-xs text-muted">
                      {[t(`documents.categories.${d.category}`), d.lot_id ? lotName.get(d.lot_id) : "", d.room, fmtDate(d.created_at), fmtSize(d.size_bytes)].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                </button>
                <div className="flex flex-wrap items-center gap-1">
                  {d.visible_to.length === 0 && !d.client_visible ? <Badge>{t("documents.docs.internalOnly")}</Badge> : (d.client_visible && !d.visible_to.includes("client") ? ["client" as ProjectRole, ...d.visible_to] : d.visible_to).map((r) => <Badge key={r} tone={r === "client" ? "accent" : "info"}>{t(`roles.project.${r}`)}</Badge>)}
                </div>
                <div className="flex shrink-0 gap-1">
                  <button type="button" className="btn-ghost h-8 w-8 px-0" onClick={() => setPreview(d)} aria-label={t("common.open")} title={t("common.open")}>
                    <Eye className="h-4 w-4" />
                  </button>
                  {canEdit && (
                    <>
                      <button
                        type="button"
                        className="btn-ghost h-8 w-8 px-0"
                        onClick={() => setDraft({ id: d.id, files: [], category: d.category, title: d.title, comment: d.comment, lot_id: d.lot_id, room: d.room, visible_to: d.client_visible && !d.visible_to.includes("client") ? ["client", ...d.visible_to] : d.visible_to })}
                        aria-label={t("common.edit")}
                        title={t("common.edit")}
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button type="button" className="btn-ghost h-8 w-8 px-0 text-bad" onClick={() => window.confirm(t("documents.docs.deleteConfirm", { title: d.title })) && remove.mutate(d)} aria-label={t("common.delete")} title={t("common.delete")}>
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Modal open={!!draft} onClose={() => setDraft(null)} title={draft?.id ? t("documents.docs.editTitle") : t("documents.docs.upload")}>
        {draft && (
          <form onSubmit={submit} className="space-y-4">
            {!draft.id && (
              <Field label={t("documents.docs.files")} hint={t("documents.docs.filesHelp")}>
                <input className="input h-auto py-2" type="file" multiple required onChange={(e) => setDraft({ ...draft, files: Array.from(e.target.files ?? []) })} />
              </Field>
            )}
            <Field label={t("documents.docs.folder")}>
              <select className="input" value={draft.category} onChange={(e) => setDraft({ ...draft, category: e.target.value })}>
                {DOC_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {t(`documents.categories.${c}`)}
                  </option>
                ))}
              </select>
            </Field>
            {(draft.id || draft.files.length <= 1) && (
              <Field label={t("documents.docs.titleField")} hint={draft.id ? undefined : t("documents.docs.titleHelp")}>
                <input className="input" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} required={!!draft.id} />
              </Field>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t("documents.lot")}>
                <select className="input" value={draft.lot_id ?? ""} onChange={(e) => setDraft({ ...draft, lot_id: e.target.value || null })}>
                  <option value="">{t("documents.wholeProject")}</option>
                  {(lots.data ?? []).map((l) => (
                    <option key={l.id} value={l.id}>
                      {lotName.get(l.id)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t("documents.docs.room")}>
                <input className="input" value={draft.room} onChange={(e) => setDraft({ ...draft, room: e.target.value })} />
              </Field>
            </div>
            <Field label={t("documents.docs.comment")}>
              <textarea className="input h-20 py-2" value={draft.comment} onChange={(e) => setDraft({ ...draft, comment: e.target.value })} />
            </Field>
            <div>
              <div className="mb-1.5 text-xs font-medium text-muted">{t("documents.visibleTo")}</div>
              <RolesPicker value={draft.visible_to} onChange={(v) => setDraft({ ...draft, visible_to: v })} />
              <p className="mt-1.5 text-xs text-faint">{t("documents.visibleHelp")}</p>
            </div>
            <ErrorNote error={upload.error ?? save.error} />
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-outline" onClick={() => setDraft(null)}>
                {t("common.cancel")}
              </button>
              <button type="submit" className="btn-accent" disabled={busy}>
                {busy ? t("common.saving") : draft.id ? t("common.save") : t("documents.docs.upload")}
              </button>
            </div>
          </form>
        )}
      </Modal>

      <FilePreview file={preview ? { path: preview.file_path, mime: preview.mime_type, title: preview.title } : null} onClose={() => setPreview(null)} />
    </div>
  );
}
