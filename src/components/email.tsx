/**
 * Envoi d'e-mails par BuildFlow (fonction send_email de la base, Resend).
 * Le bouton n'apparaît que si le serveur sait envoyer : sinon les écrans gardent « copier » et « préparer l'e-mail ».
 * La base seule décide qui peut envoyer (bureau de l'entreprise) et applique les plafonds.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Send } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { errorMessage, run } from "@/lib/db";
import { cn } from "@/lib/utils";
import { t } from "@/i18n";
import { fmtDateTime } from "@/lib/format";
import { Badge, Card, Spinner } from "@/components/ui";

export function useEmailConfigured() {
  return useQuery({ queryKey: ["email_configured"], queryFn: () => run<boolean>(supabase.rpc("email_configured")), staleTime: 5 * 60_000 });
}

export interface EmailDraft {
  orgId: string;
  projectId?: string | null;
  to: string;
  toName?: string;
  subject: string;
  body: string;
  /** Lien du bouton du message : uniquement une adresse de l'application. */
  actionUrl?: string;
  actionLabel?: string;
  kind?: string;
}

interface SendResult {
  id: string;
  status: "sent" | "failed" | "queued";
  error: string | null;
}

export async function sendEmail(d: EmailDraft): Promise<SendResult> {
  const r = await run<SendResult>(
    supabase.rpc("send_email", {
      p_org: d.orgId,
      p_to: d.to,
      p_subject: d.subject,
      p_body: d.body,
      p_project: d.projectId ?? null,
      p_kind: d.kind ?? "message",
      p_action_url: d.actionUrl ?? null,
      p_action_label: d.actionLabel ?? null,
      p_to_name: d.toName ?? "",
    }),
  );
  if (r.status !== "sent") throw new Error(r.error || t("email.failed"));
  return r;
}

/** « Envoyer par e-mail » : rien si le serveur n'envoie pas ou s'il n'y a pas d'adresse. */
export function SendEmailButton({ draft, className, onSent }: { draft: EmailDraft; className?: string; onSent?: () => void }) {
  const qc = useQueryClient();
  const configured = useEmailConfigured();
  const send = useMutation({
    mutationFn: () => sendEmail(draft),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["email_outbox", draft.orgId] });
      onSent?.();
    },
  });
  if (!configured.data || !draft.to.trim()) return null;
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button type="button" className={cn(send.isSuccess ? "btn-outline" : "btn-accent", className)} disabled={send.isPending} onClick={() => send.mutate()}>
        {send.isSuccess ? <Check className="h-4 w-4" /> : <Send className="h-4 w-4" />}
        {send.isPending ? t("email.sending") : send.isSuccess ? t("email.sentTo", { email: draft.to.trim() }) : t("email.send")}
      </button>
      {send.isSuccess && <span className="text-xs text-muted">{t("email.again")}</span>}
      {send.error ? <span className="text-xs text-bad">{errorMessage(send.error)}</span> : null}
    </span>
  );
}

interface OutboxRow {
  id: string;
  kind: string;
  to_email: string;
  subject: string;
  status: "queued" | "sent" | "failed";
  error: string | null;
  created_at: string;
}

/** Journal des e-mails partis de l'entreprise (Paramètres, administrateur). */
export function EmailJournalCard({ orgId }: { orgId: string }) {
  const configured = useEmailConfigured();
  const list = useQuery({
    queryKey: ["email_outbox", orgId],
    queryFn: () => run<OutboxRow[]>(supabase.from("email_outbox").select("id, kind, to_email, subject, status, error, created_at").eq("org_id", orgId).order("created_at", { ascending: false }).limit(30)),
  });
  return (
    <Card title={t("email.journal")} actions={<Badge tone={configured.data ? "ok" : "warn"}>{configured.data ? t("email.on") : t("email.off")}</Badge>} padded={false}>
      <p className="px-5 pt-4 text-sm text-muted">{configured.data ? t("email.journalHelp") : t("email.offHelp")}</p>
      {list.isLoading ? (
        <div className="p-5">
          <Spinner />
        </div>
      ) : !list.data?.length ? (
        <p className="px-5 py-4 text-sm text-muted">{t("email.none")}</p>
      ) : (
        <ul className="mt-3 divide-y divide-line/70 border-t border-line/70">
          {list.data.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-2.5 text-sm">
              <div className="min-w-0">
                <p className="truncate font-medium">{m.subject}</p>
                <p className="truncate text-xs text-muted">
                  {m.to_email} · {fmtDateTime(m.created_at)}
                  {m.status === "failed" && m.error ? ` · ${m.error}` : ""}
                </p>
              </div>
              <Badge tone={m.status === "sent" ? "ok" : m.status === "failed" ? "bad" : "neutral"}>{t(`email.status.${m.status}`)}</Badge>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
