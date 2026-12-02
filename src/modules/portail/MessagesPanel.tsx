/** Messagerie du chantier (personnel de l'entreprise) : un fil par public, plus un fil privé par intervenant. */
import { useMemo, useState } from "react";
import { t } from "@/i18n";
import { useAuth } from "@/app/auth";
import { useLots, useProjectMembers } from "@/app/api";
import type { Project } from "@/domain/types";
import { ErrorNote, Spinner } from "@/components/ui";
import { useMessages, useSendMessage } from "./api";
import { Thread } from "./Thread";

export function MessagesPanel({ project }: { project: Project }) {
  const { userId } = useAuth();
  const messages = useMessages(project.id);
  const members = useProjectMembers(project.id);
  const lots = useLots(project.id);
  const send = useSendMessage(project.id, userId);
  const [thread, setThread] = useState("general");
  const [lotId, setLotId] = useState("");

  const lotName = useMemo(() => new Map((lots.data ?? []).map((l) => [l.id, `${l.code} ${l.name}`.trim()])), [lots.data]);
  const active = (members.data ?? []).filter((m) => m.status !== "removed");
  const threads = [
    { key: "general", label: t("portail.messages.threads.general"), audience: t("portail.messages.audience.general") },
    { key: "client_questions", label: t("portail.messages.threads.client_questions"), audience: t("portail.messages.audience.client_questions") },
    { key: "internal", label: t("portail.messages.threads.internal"), audience: t("portail.messages.audience.internal") },
    ...active.map((m) => ({ key: `direct:${m.id}`, label: m.display_name || t(`roles.project.${m.role}`), audience: t("portail.messages.audience.direct", { name: m.display_name || t(`roles.project.${m.role}`) }) })),
  ];
  const current = threads.find((x) => x.key === thread) ?? threads[0];
  const memberId = current.key.startsWith("direct:") ? current.key.slice(7) : null;
  const all = messages.data ?? [];
  const inThread = (key: string) => (key.startsWith("direct:") ? all.filter((m) => m.member_id === key.slice(7)) : all.filter((m) => m.thread === key && !m.member_id));
  const shown = inThread(current.key);

  if (messages.isLoading) return <Spinner />;
  return (
    <div className="space-y-3">
      <ErrorNote error={messages.error} />
      <div className="scrollbar-none -mx-1 flex gap-1.5 overflow-x-auto px-1">
        {threads.map((x) => (
          <button key={x.key} type="button" onClick={() => setThread(x.key)} className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium ${current.key === x.key ? "border-accent bg-accent/10 text-accent" : "border-line text-muted hover:text-fg"}`}>
            {x.label}
            <span className="num text-faint">{inThread(x.key).length || ""}</span>
          </button>
        ))}
      </div>
      <Thread
        messages={shown}
        userId={userId}
        error={send.error}
        audience={current.audience}
        tag={(m) => (m.lot_id ? lotName.get(m.lot_id) : undefined)}
        onSend={(body) => send.mutateAsync({ thread: memberId ? "direct" : current.key, member_id: memberId, lot_id: current.key === "general" && lotId ? lotId : null, body })}
        extra={
          current.key === "general" && (lots.data ?? []).length > 0 ? (
            <label className="flex flex-wrap items-center gap-2 text-xs text-muted">
              {t("portail.messages.aboutLot")}
              <select className="input h-8 w-auto text-xs" value={lotId} onChange={(e) => setLotId(e.target.value)}>
                <option value="">{t("portail.messages.allLots")}</option>
                {(lots.data ?? []).map((l) => (
                  <option key={l.id} value={l.id}>
                    {lotName.get(l.id)}
                  </option>
                ))}
              </select>
            </label>
          ) : undefined
        }
      />
    </div>
  );
}
