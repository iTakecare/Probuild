/**
 * Indicateur toujours visible quand l'application est hors connexion ou qu'il reste des envois en attente :
 * « Hors connexion · 2 éléments en attente ». Un toucher ouvre la liste (ce qui attend, ce qui a été refusé et pourquoi).
 */
import { useState } from "react";
import { CloudOff, RefreshCw, TriangleAlert, X } from "lucide-react";
import { t } from "@/i18n";
import { fmtDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useOnline } from "./net";
import { dismissOutboxItem, flushOutbox, outboxUserId, retryOutboxItem, useOutbox } from "./outbox";

export function OfflineBadge() {
  const online = useOnline();
  const items = useOutbox();
  const [open, setOpen] = useState(false);
  const pending = items.filter((i) => i.state === "pending");
  const failed = items.filter((i) => i.state === "failed");
  if (online && items.length === 0) return null;

  const label = !online
    ? pending.length
      ? t("suivi.offline.offlinePending", { n: pending.length })
      : t("suivi.offline.offline")
    : pending.length
      ? t("suivi.offline.pending", { n: pending.length })
      : t("suivi.offline.refused", { n: failed.length });
  const Icon = !online ? CloudOff : pending.length ? RefreshCw : TriangleAlert;
  const me = outboxUserId();

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[45] flex flex-col items-center gap-2 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] print:hidden">
      {open && (
        <div className="pointer-events-auto w-full max-w-md rounded-2xl border border-line bg-surface p-4 text-sm shadow-pop" role="dialog" aria-label={t("suivi.offline.title")}>
          <div className="mb-2 flex items-center justify-between gap-3">
            <h2 className="font-semibold">{t("suivi.offline.title")}</h2>
            <button type="button" className="btn-ghost h-8 w-8 px-0" onClick={() => setOpen(false)} aria-label={t("common.close")}>
              <X className="h-4 w-4" />
            </button>
          </div>
          <p className="text-xs text-muted">{online ? t("suivi.offline.helpOnline") : t("suivi.offline.helpOffline")}</p>
          {items.length > 0 && (
            <ul className="mt-3 max-h-64 divide-y divide-line/60 overflow-y-auto">
              {items.map((i) => (
                <li key={i.id} className="flex items-start gap-2 py-2">
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{i.label}</div>
                    <div className="text-xs text-muted">
                      {fmtDateTime(i.createdAt)}
                      {i.state === "pending" && i.userId && me !== i.userId && ` · ${t("suivi.offline.waitsForAuthor")}`}
                    </div>
                    {i.state === "failed" && <div className="mt-0.5 text-xs text-bad">{t("suivi.offline.refusedBecause", { reason: i.error ?? "—" })}</div>}
                  </div>
                  {i.state === "failed" && (
                    <button type="button" className="btn-ghost h-8 px-2 text-xs" onClick={() => void retryOutboxItem(i.id)}>
                      {t("suivi.offline.retry")}
                    </button>
                  )}
                  {i.state === "failed" && (
                    <button type="button" className="btn-ghost h-8 px-2 text-xs text-bad" onClick={() => void dismissOutboxItem(i.id)}>
                      {t("suivi.offline.dismiss")}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
          {online && pending.length > 0 && (
            <button type="button" className="btn-outline mt-3 h-9 w-full text-xs" onClick={() => void flushOutbox()}>
              <RefreshCw className="h-3.5 w-3.5" />
              {t("suivi.offline.sendNow")}
            </button>
          )}
        </div>
      )}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className={cn(
          "pointer-events-auto inline-flex max-w-full items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-medium shadow-pop",
          !online ? "border-warn/40 bg-surface text-fg" : failed.length && !pending.length ? "border-bad/40 bg-surface text-bad" : "border-line bg-surface text-fg",
        )}
      >
        <Icon className={cn("h-3.5 w-3.5 shrink-0", !online && "text-warn")} />
        <span className="truncate" role="status">
          {label}
        </span>
      </button>
    </div>
  );
}
