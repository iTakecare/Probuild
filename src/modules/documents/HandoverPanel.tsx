/** Dossier de fin de chantier (DIU) : liste des pièces attendues, complétude, validation, remise au client, export. */
import { useMemo, useState, type FormEvent } from "react";
import { CheckCircle2, ClipboardList, Download, Eye, Pencil, Plus, Printer, Trash2 } from "lucide-react";
import { t } from "@/i18n";
import { useOrg } from "@/app/org";
import { useLots, useProjectMembers } from "@/app/api";
import { fmtDate, fmtPct } from "@/lib/format";
import type { Project } from "@/domain/types";
import { Badge, Card, EmptyState, ErrorNote, Field, Modal, Spinner, Stat } from "@/components/ui";
import { useAddHandoverItems, useDeleteHandoverItem, useDocuments, useHandoverItems, useSaveHandoverItem } from "./api";
import { HANDOVER_CATEGORIES, HANDOVER_STATUSES, type HandoverItem, type HandoverStatus } from "./types";
import { FilePreview } from "./files";

const TONE: Record<HandoverStatus, "bad" | "warn" | "ok" | "accent"> = { missing: "bad", to_validate: "warn", validated: "ok", released: "accent" };
/** Liste type proposée sur un dossier vide : [catégorie, clé du libellé]. */
const TEMPLATE: [HandoverItem["category"], string][] = [
  ["diu", "asBuilt"],
  ["diu", "technicalNotes"],
  ["diu", "maintenance"],
  ["attestation", "electrical"],
  ["attestation", "gas"],
  ["attestation", "waterproofing"],
  ["technical_sheet", "materials"],
  ["warranty", "equipment"],
  ["warranty", "tenYear"],
  ["peb", "pebReport"],
  ["plan", "finalPlans"],
];

const csvCell = (v: string) => `"${v.replace(/"/g, '""')}"`;

export function HandoverPanel({ project }: { project: Project }) {
  const { canEdit } = useOrg();
  const items = useHandoverItems(project.id);
  const docs = useDocuments(project.id);
  const lots = useLots(project.id);
  const members = useProjectMembers(project.id);
  const save = useSaveHandoverItem(project.id);
  const addMany = useAddHandoverItems(project.id);
  const remove = useDeleteHandoverItem(project.id);
  const [draft, setDraft] = useState<Partial<HandoverItem> | null>(null);
  const [preview, setPreview] = useState<{ path: string; mime: string; title: string } | null>(null);

  const docOf = useMemo(() => new Map((docs.data ?? []).map((d) => [d.id, d])), [docs.data]);
  const lotName = useMemo(() => new Map((lots.data ?? []).map((l) => [l.id, `${l.code} ${l.name}`.trim()])), [lots.data]);
  const memberName = useMemo(() => new Map((members.data ?? []).map((m) => [m.id, m.display_name || t(`roles.project.${m.role}`)])), [members.data]);
  const list = items.data ?? [];
  const provided = list.filter((i) => i.status !== "missing").length;
  const validated = list.filter((i) => i.status === "validated" || i.status === "released").length;
  const released = list.filter((i) => i.status === "released").length;
  const pct = list.length ? (validated / list.length) * 100 : 0;

  const setStatus = (i: HandoverItem, status: HandoverStatus) => save.mutate({ id: i.id, status });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    const status = draft.status === "missing" && draft.document_id ? "to_validate" : draft.status;
    save.mutate({ id: draft.id, category: draft.category, title: (draft.title ?? "").trim(), document_id: draft.document_id ?? null, lot_id: draft.lot_id ?? null, contributor_member_id: draft.contributor_member_id ?? null, status, ...(draft.id ? {} : { position: list.length }) }, { onSuccess: () => setDraft(null) });
  };
  const exportCsv = () => {
    const head = [t("documents.handover.category"), t("documents.handover.piece"), t("documents.lot"), t("documents.handover.contributor"), t("common.status"), t("documents.handover.document"), t("documents.handover.validatedAt"), t("documents.handover.releasedAt")];
    const rows = list.map((i) => [t(`documents.handoverCategories.${i.category}`), i.title, i.lot_id ? (lotName.get(i.lot_id) ?? "") : "", i.contributor_member_id ? (memberName.get(i.contributor_member_id) ?? "") : "", t(`documents.handoverStatuses.${i.status}`), i.document_id ? (docOf.get(i.document_id)?.title ?? "") : "", i.validated_at ? fmtDate(i.validated_at) : "", i.released_at ? fmtDate(i.released_at) : ""]);
    const csv = "﻿" + [head, ...rows].map((r) => r.map(csvCell).join(";")).join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    a.download = `${t("documents.handover.fileName")}-${project.code || project.name}.csv`.replace(/[^\w.-]+/g, "-");
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label={t("documents.handover.completeness")} value={fmtPct(pct, 0)} hint={t("documents.handover.completenessHint", { validated, total: list.length })} tone={list.length === 0 ? undefined : pct >= 100 ? "ok" : pct >= 50 ? "warn" : "bad"} />
        <Stat label={t("documents.handover.provided")} value={`${provided} / ${list.length}`} hint={t("documents.handover.providedHint")} />
        <Stat label={t("documents.handover.released")} value={`${released} / ${list.length}`} hint={t("documents.handover.releasedHint")} />
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2 print:hidden">
        {list.length > 0 && (
          <>
            <button type="button" className="btn-outline" onClick={exportCsv}>
              <Download className="h-4 w-4" />
              {t("documents.handover.exportCsv")}
            </button>
            <button type="button" className="btn-outline" onClick={() => window.print()}>
              <Printer className="h-4 w-4" />
              {t("documents.handover.print")}
            </button>
          </>
        )}
        {canEdit && (
          <button type="button" className="btn-accent" onClick={() => setDraft({ category: "diu", title: "", status: "missing" })}>
            <Plus className="h-4 w-4" />
            {t("documents.handover.add")}
          </button>
        )}
      </div>

      <ErrorNote error={items.error ?? save.error ?? remove.error ?? addMany.error} />
      {items.isLoading ? (
        <Spinner />
      ) : list.length === 0 ? (
        <EmptyState
          icon={<ClipboardList className="h-8 w-8" />}
          title={t("documents.handover.empty")}
          body={t("documents.handover.emptyBody")}
          action={
            canEdit && (
              <button type="button" className="btn-accent" disabled={addMany.isPending} onClick={() => addMany.mutate(TEMPLATE.map(([category, key], position) => ({ category, title: t(`documents.handoverTemplate.${key}`), status: "missing", position })))}>
                {t("documents.handover.useTemplate")}
              </button>
            )
          }
        />
      ) : (
        HANDOVER_CATEGORIES.filter((c) => list.some((i) => i.category === c)).map((c) => (
          <Card key={c} title={t(`documents.handoverCategories.${c}`)} padded={false}>
            <ul className="divide-y divide-line/70">
              {list.filter((i) => i.category === c).map((i) => {
                const doc = i.document_id ? docOf.get(i.document_id) : undefined;
                return (
                  <li key={i.id} className="flex flex-wrap items-center gap-3 px-4 py-3 sm:px-5">
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium">{i.title}</div>
                      <div className="mt-0.5 text-xs text-muted">
                        {[i.lot_id ? lotName.get(i.lot_id) : "", i.contributor_member_id ? t("documents.handover.by", { name: memberName.get(i.contributor_member_id) ?? "—" }) : "", doc ? doc.title : t("documents.handover.noDocument"), i.validated_at ? t("documents.handover.validatedOn", { date: fmtDate(i.validated_at) }) : "", i.released_at ? t("documents.handover.releasedOn", { date: fmtDate(i.released_at) }) : ""].filter(Boolean).join(" · ")}
                      </div>
                    </div>
                    <Badge tone={TONE[i.status]}>{t(`documents.handoverStatuses.${i.status}`)}</Badge>
                    <div className="flex shrink-0 flex-wrap gap-1 print:hidden">
                      {doc && (
                        <button type="button" className="btn-ghost h-8 w-8 px-0" onClick={() => setPreview({ path: doc.file_path, mime: doc.mime_type, title: doc.title })} aria-label={t("common.open")} title={t("common.open")}>
                          <Eye className="h-4 w-4" />
                        </button>
                      )}
                      {canEdit && i.status === "to_validate" && (
                        <button type="button" className="btn-outline h-8 px-2.5 text-xs" onClick={() => setStatus(i, "validated")}>
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          {t("documents.handover.validate")}
                        </button>
                      )}
                      {canEdit && i.status === "validated" && (
                        <button type="button" className="btn-outline h-8 px-2.5 text-xs" onClick={() => setStatus(i, "released")}>
                          {t("documents.handover.release")}
                        </button>
                      )}
                      {canEdit && (
                        <>
                          <button type="button" className="btn-ghost h-8 w-8 px-0" onClick={() => setDraft(i)} aria-label={t("common.edit")} title={t("common.edit")}>
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button type="button" className="btn-ghost h-8 w-8 px-0 text-bad" onClick={() => window.confirm(t("documents.handover.deleteConfirm", { title: i.title })) && remove.mutate(i.id)} aria-label={t("common.delete")} title={t("common.delete")}>
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </Card>
        ))
      )}

      <Modal open={!!draft} onClose={() => setDraft(null)} title={draft?.id ? t("documents.handover.editTitle") : t("documents.handover.add")}>
        {draft && (
          <form onSubmit={submit} className="space-y-4">
            <Field label={t("documents.handover.category")}>
              <select className="input" value={draft.category} onChange={(e) => setDraft({ ...draft, category: e.target.value as HandoverItem["category"] })}>
                {HANDOVER_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {t(`documents.handoverCategories.${c}`)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t("documents.handover.piece")}>
              <input className="input" value={draft.title ?? ""} onChange={(e) => setDraft({ ...draft, title: e.target.value })} required />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t("documents.lot")}>
                <select className="input" value={draft.lot_id ?? ""} onChange={(e) => setDraft({ ...draft, lot_id: e.target.value || null })}>
                  <option value="">—</option>
                  {(lots.data ?? []).map((l) => (
                    <option key={l.id} value={l.id}>
                      {lotName.get(l.id)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t("documents.handover.contributor")}>
                <select className="input" value={draft.contributor_member_id ?? ""} onChange={(e) => setDraft({ ...draft, contributor_member_id: e.target.value || null })}>
                  <option value="">—</option>
                  {(members.data ?? []).filter((m) => m.status !== "removed").map((m) => (
                    <option key={m.id} value={m.id}>
                      {memberName.get(m.id)}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <Field label={t("documents.handover.document")} hint={t("documents.handover.documentHelp")}>
              <select className="input" value={draft.document_id ?? ""} onChange={(e) => setDraft({ ...draft, document_id: e.target.value || null })}>
                <option value="">{t("documents.handover.noDocument")}</option>
                {(docs.data ?? []).map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.title} — {t(`documents.categories.${d.category}`)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t("common.status")}>
              <select className="input" value={draft.status} onChange={(e) => setDraft({ ...draft, status: e.target.value as HandoverStatus })}>
                {HANDOVER_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {t(`documents.handoverStatuses.${s}`)}
                  </option>
                ))}
              </select>
            </Field>
            <ErrorNote error={save.error} />
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-outline" onClick={() => setDraft(null)}>
                {t("common.cancel")}
              </button>
              <button type="submit" className="btn-accent" disabled={save.isPending}>
                {save.isPending ? t("common.saving") : t("common.save")}
              </button>
            </div>
          </form>
        )}
      </Modal>
      <FilePreview file={preview} onClose={() => setPreview(null)} />
    </div>
  );
}
