/** Notifications dans l'application de la personne connectée (pas d'e-mail) : liste, lu / non lu, lien vers l'écran concerné. */
import { Link } from "react-router-dom";
import { Bell, CheckCheck } from "lucide-react";
import { t } from "@/i18n";
import { useAuth } from "@/app/auth";
import { fmtDateTime } from "@/lib/format";
import { Card, ErrorNote, Spinner } from "@/components/ui";
import { useMarkNotificationsRead, useNotifications } from "./api";

export function NotificationsPanel({ projectId }: { projectId?: string }) {
  const { userId } = useAuth();
  const list = useNotifications(userId, projectId);
  const mark = useMarkNotificationsRead(userId);
  const unread = (list.data ?? []).filter((n) => !n.read_at);
  return (
    <Card
      title={t("portail.notifications.title")}
      padded={false}
      actions={
        unread.length > 0 && (
          <button type="button" className="btn-outline h-8 px-3 text-xs" disabled={mark.isPending} onClick={() => mark.mutate(unread.map((n) => n.id))}>
            <CheckCheck className="h-3.5 w-3.5" />
            {t("portail.notifications.markAll")}
          </button>
        )
      }
    >
      <ErrorNote error={list.error ?? mark.error} />
      {list.isLoading ? (
        <Spinner />
      ) : (list.data ?? []).length === 0 ? (
        <div className="flex flex-col items-center gap-2 px-5 py-10 text-sm text-muted">
          <Bell className="h-7 w-7 text-faint" />
          {t("portail.notifications.empty")}
        </div>
      ) : (
        <ul className="divide-y divide-line/70">
          {(list.data ?? []).map((n) => {
            const inner = (
              <>
                <div className="flex items-baseline justify-between gap-3">
                  <span className={`text-sm ${n.read_at ? "" : "font-semibold"}`}>
                    {!n.read_at && <span className="mr-2 inline-block h-2 w-2 rounded-full bg-accent align-middle" />}
                    {n.title}
                  </span>
                  <span className="num shrink-0 text-xs text-muted">{fmtDateTime(n.created_at)}</span>
                </div>
                {n.body && <p className="mt-0.5 line-clamp-2 text-sm text-muted">{n.body}</p>}
              </>
            );
            return (
              <li key={n.id}>
                {n.href ? (
                  <Link to={n.href} className="block px-5 py-3 hover:bg-surface-2" onClick={() => !n.read_at && mark.mutate([n.id])}>
                    {inner}
                  </Link>
                ) : (
                  <button type="button" className="block w-full px-5 py-3 text-left hover:bg-surface-2" onClick={() => !n.read_at && mark.mutate([n.id])}>
                    {inner}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
