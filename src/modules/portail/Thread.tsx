/** Fil de messages : bulles et zone de saisie. Sert à l'onglet Échanges et à l'espace des intervenants. */
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Send } from "lucide-react";
import { t } from "@/i18n";
import { cn } from "@/lib/utils";
import { fmtDateTime } from "@/lib/format";
import { ErrorNote } from "@/components/ui";
import type { Message } from "./types";
import { DraftForm } from "@/components/FormDraft";

interface Props {
  messages: Message[];
  userId: string | null;
  onSend: (body: string) => Promise<unknown>;
  error?: unknown;
  /** Qui lit ce fil */
  audience?: ReactNode;
  /** Complément de la zone de saisie (choix du lot…) */
  extra?: ReactNode;
  tag?: (m: Message) => string | undefined;
}

export function Thread({ messages, userId, onSend, error, audience, extra, tag }: Props) {
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => endRef.current?.scrollIntoView({ block: "nearest" }), [messages.length]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const text = body.trim();
    if (!text || sending) return;
    setSending(true);
    try {
      await onSend(text);
      setBody("");
    } catch {
      /* l'erreur est affichée par l'appelant */
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="card flex flex-col">
      {audience && <div className="border-b border-line/70 px-4 py-2.5 text-xs text-muted">{audience}</div>}
      <div className="max-h-[55vh] min-h-40 space-y-3 overflow-y-auto p-4">
        {messages.length === 0 && <p className="py-8 text-center text-sm text-muted">{t("portail.messages.empty")}</p>}
        {messages.map((m) => {
          const mine = m.author_id === userId;
          const label = tag?.(m);
          return (
            <div key={m.id} className={cn("flex", mine ? "justify-end" : "justify-start")}>
              <div className={cn("max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm", mine ? "bg-accent/10" : "bg-surface-2")}>
                <div className="mb-0.5 flex flex-wrap items-baseline gap-x-2 text-xs text-muted">
                  <span className="font-medium text-fg">{mine ? t("portail.messages.me") : m.author_name || "—"}</span>
                  <span className="num">{fmtDateTime(m.created_at)}</span>
                  {label && <span className="rounded-full bg-surface px-1.5 py-px">{label}</span>}
                </div>
                <p className="whitespace-pre-wrap break-words">{m.body}</p>
              </div>
            </div>
          );
        })}
        <div ref={endRef} />
      </div>
      <DraftForm draftLabel="thread" onSubmit={submit} className="space-y-2 border-t border-line/70 p-3">
        <ErrorNote error={error} />
        {extra}
        <div className="flex items-end gap-2">
          <textarea
            className="input h-auto min-h-11 flex-1 py-2.5"
            rows={2}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder={t("portail.messages.placeholder")}
            aria-label={t("portail.messages.placeholder")}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void submit(e);
            }}
          />
          <button type="submit" className="btn-accent h-11" disabled={sending || !body.trim()}>
            <Send className="h-4 w-4" />
            <span className="hidden sm:inline">{t("portail.messages.send")}</span>
          </button>
        </div>
      </DraftForm>
    </div>
  );
}
