/**
 * Suppression d'un chantier (administrateur) : la fenêtre montre ce que la suppression emporte, refuse quand le
 * chantier porte des pièces comptables (il se passe alors en « Annulé ») et demande le nom du chantier pour confirmer.
 * Les règles sont tenues par la base (project_delete, trigger projects_delete_guard) : l'écran ne fait que les montrer.
 */
import { useState } from "react";
import { AlertTriangle } from "lucide-react";
import { t } from "@/i18n";
import { useDeleteProject, useProjectDeleteSummary, useSaveProject } from "@/app/api";
import type { Project } from "@/domain/types";
import { ErrorNote, Modal, Spinner } from "@/components/ui";

const COUNT_ORDER = ["lots", "items", "quotes", "tenders", "purchase_orders", "change_orders", "draft_invoices", "schedule_tasks", "journal_entries", "attendance", "progress_statements", "reserves", "meeting_minutes", "messages", "documents", "plans", "members", "files"];

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export function ProjectDeleteModal({ project, onClose, onDeleted }: { project: Project; onClose: () => void; onDeleted?: () => void }) {
  const summary = useProjectDeleteSummary(project.id);
  const remove = useDeleteProject();
  const save = useSaveProject();
  const [typed, setTyped] = useState("");

  const blockers = Object.entries(summary.data?.blockers ?? {}).filter(([, n]) => n > 0);
  const blocked = blockers.length > 0;
  const counts = COUNT_ORDER.map((key) => [key, summary.data?.counts[key] ?? 0] as const).filter(([, n]) => n > 0);
  const supplierKept = summary.data?.counts.supplier_invoices ?? 0;
  const ready = !!summary.data && !blocked && same(typed, project.name);

  const confirm = async () => {
    try {
      await remove.mutateAsync({ project, name: typed });
    } catch {
      return; // l'erreur est affichée dans la fenêtre
    }
    onDeleted?.();
    onClose();
  };
  const cancelInstead = async () => {
    try {
      await save.mutateAsync({ id: project.id, org_id: project.org_id, status: "cancelled" });
    } catch {
      return;
    }
    onClose();
  };

  return (
    <Modal
      open
      draft={false}
      onClose={onClose}
      title={t("projects.delete.title", { name: project.name })}
      footer={
        <>
          <button type="button" className="btn-ghost" onClick={onClose}>
            {t(blocked ? "common.close" : "common.cancel")}
          </button>
          {blocked
            ? project.status !== "cancelled" && (
                <button type="button" className="btn-accent" disabled={save.isPending} onClick={() => void cancelInstead()}>
                  {save.isPending ? t("common.saving") : t("projects.delete.cancelInstead")}
                </button>
              )
            : summary.data && (
                <button type="button" className="btn bg-bad text-white hover:brightness-110" disabled={!ready || remove.isPending} onClick={() => void confirm()}>
                  {remove.isPending ? t("projects.delete.deleting") : t("projects.delete.confirm")}
                </button>
              )}
        </>
      }
    >
      {summary.isLoading ? (
        <Spinner />
      ) : summary.error ? (
        <ErrorNote error={summary.error} />
      ) : blocked ? (
        <div className="space-y-3 text-sm">
          <p className="flex items-start gap-2 font-medium">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warn" />
            {t("projects.delete.blockedTitle")}
          </p>
          <ul className="list-disc space-y-0.5 pl-9">
            {blockers.map(([key, n]) => (
              <li key={key}>{t(`projects.delete.blockers.${key}`, { n })}</li>
            ))}
          </ul>
          <p className="text-muted">{t("projects.delete.blockedHelp")}</p>
          {project.status === "cancelled" && <p className="text-muted">{t("projects.delete.alreadyCancelled")}</p>}
          <ErrorNote error={save.error} />
        </div>
      ) : (
        <div className="space-y-4 text-sm">
          <p className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-bad" />
            {t("projects.delete.intro")}
          </p>
          {counts.length === 0 ? (
            <p className="text-muted">{t("projects.delete.nothing")}</p>
          ) : (
            <div>
              <p className="mb-1.5 text-muted">{t("projects.delete.contains")}</p>
              <ul className="grid grid-cols-2 gap-x-4 gap-y-0.5 rounded-xl border border-line px-4 py-3">
                {counts.map(([key, n]) => (
                  <li key={key}>{t(`projects.delete.counts.${key}`, { n })}</li>
                ))}
              </ul>
            </div>
          )}
          {supplierKept > 0 && <p className="text-muted">{t("projects.delete.supplierKept", { n: supplierKept })}</p>}
          {summary.data?.loge && <p className="text-muted">{t("projects.delete.loge")}</p>}
          <label className="block">
            <span className="mb-1.5 block">
              {t("projects.delete.typeName")} <span className="font-semibold">{project.name}</span>
            </span>
            <input className="input" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" autoFocus aria-label={t("projects.delete.typeName")} />
          </label>
          <ErrorNote error={remove.error} />
        </div>
      )}
    </Modal>
  );
}
