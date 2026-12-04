/** Validation par lien personnel (/p/<jeton>), sans compte : la personne lit la demande, signe de son nom et répond. */
import { useState, type FormEvent } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { CheckCircle2, XCircle } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { run } from "@/lib/db";
import { t } from "@/i18n";
import { fmtDate, fmtDateTime, fmtEur } from "@/lib/format";
import { Badge, ErrorNote, Field, Spinner } from "@/components/ui";
import type { TokenActionProps } from "./TokenPage";
import { validationTone, type ValidationOption } from "./types";
import { DraftForm } from "@/components/FormDraft";

interface Info {
  id: string;
  kind: string;
  title: string;
  description: string;
  options: ValidationOption[];
  due_date: string | null;
  status: string;
  chosen_option: string | null;
  target_version: number;
  role: string;
  member_name: string;
  my_response: { decision: "approved" | "refused"; chosen_option: string | null; reason: string; responder_name: string; responded_at: string; target_version: number } | null;
}

export function ValidationAction({ token, info: link }: TokenActionProps) {
  const info = useQuery({ queryKey: ["token_validation_info", token], retry: false, queryFn: () => run<Info>(supabase.rpc("token_validation_info", { p_token: token })) });
  const [name, setName] = useState<string | null>(null);
  const [option, setOption] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [refusing, setRefusing] = useState(false);
  const respond = useMutation({
    mutationFn: (decision: "approved" | "refused") => run(supabase.rpc("token_validation_respond", { p_token: token, p_decision: decision, p_option: decision === "approved" ? option : null, p_reason: reason.trim(), p_name: (name ?? info.data?.member_name ?? "").trim() })),
    onSuccess: () => info.refetch(),
  });

  if (info.isLoading) return <Spinner />;
  if (info.error || !info.data)
    return (
      <div className="card p-6">
        <h1 className="text-lg font-semibold">{t("portail.linkTitle")}</h1>
        <p className="mt-2 text-sm text-muted">{t("portail.linkInvalid")}</p>
      </div>
    );
  const v = info.data;
  const mine = v.my_response;
  const open = v.status === "pending" && !mine;
  const signer = name ?? v.member_name;
  const optionLabel = (key: string | null) => (key ? ((v.options ?? []).find((o) => o.key === key)?.label ?? key) : "");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    respond.mutate(refusing ? "refused" : "approved");
  };

  return (
    <div className="card p-6">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="eyebrow">{link.project?.name ?? t("portail.validations.request")}</div>
          <h1 className="mt-1 text-lg font-semibold">{v.title}</h1>
        </div>
        <Badge tone={validationTone(v.status)}>{t(`portail.validations.statuses.${v.status}`)}</Badge>
      </div>
      <p className="mt-1 text-xs text-muted">
        {[t("portail.validations.version", { version: v.target_version }), v.due_date ? t("portail.validations.dueOn", { date: fmtDate(v.due_date) }) : "", t("portail.validations.asRole", { role: t(`roles.project.${v.role}`) })].filter(Boolean).join(" · ")}
      </p>
      {v.description && <p className="mt-4 whitespace-pre-wrap text-sm">{v.description}</p>}

      {mine && (
        <div className="mt-5 rounded-xl border border-line bg-surface-2 p-4 text-sm">
          <div className="flex items-center gap-2 font-medium">
            {mine.decision === "approved" ? <CheckCircle2 className="h-4 w-4 text-ok" /> : <XCircle className="h-4 w-4 text-bad" />}
            {t(`portail.validations.youAnswered.${mine.decision}`)}
          </div>
          <p className="mt-1 text-muted">{[mine.responder_name, fmtDateTime(mine.responded_at), t("portail.validations.version", { version: mine.target_version }), optionLabel(mine.chosen_option)].filter(Boolean).join(" · ")}</p>
          {mine.reason && <p className="mt-1 italic">« {mine.reason} »</p>}
          <p className="mt-2 text-xs text-faint">{t("portail.validations.proof")}</p>
        </div>
      )}
      {!open && !mine && <p className="mt-5 rounded-xl bg-surface-2 p-4 text-sm text-muted">{t("portail.validations.closed")}</p>}

      {open && (
        <DraftForm draftLabel="validation" onSubmit={submit} className="mt-5 space-y-4">
          {(v.options ?? []).length > 0 && !refusing && (
            <fieldset className="space-y-2">
              <legend className="mb-1.5 text-xs font-medium text-muted">{t("portail.validations.pickOption")}</legend>
              {(v.options ?? []).map((o) => (
                <label key={o.key} className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-sm ${option === o.key ? "border-accent bg-accent/5" : "border-line"}`}>
                  <input type="radio" name="option" className="mt-1" checked={option === o.key} onChange={() => setOption(o.key)} required />
                  <span className="min-w-0 flex-1">
                    <span className="font-medium">{o.label}</span>
                    {o.description && <span className="block text-xs text-muted">{o.description}</span>}
                  </span>
                  <span className="num shrink-0 text-xs text-muted">
                    {o.price_delta != null && `${Number(o.price_delta) > 0 ? "+" : ""}${fmtEur(Number(o.price_delta))}`}
                    {o.delay_days != null && Number(o.delay_days) !== 0 && <span className="block">{t("portail.validations.delay", { days: o.delay_days })}</span>}
                  </span>
                </label>
              ))}
            </fieldset>
          )}
          {refusing && (
            <Field label={t("portail.validations.reason")} hint={t("portail.validations.reasonHelp")}>
              <textarea className="input h-24 py-2" value={reason} onChange={(e) => setReason(e.target.value)} required />
            </Field>
          )}
          <Field label={t("portail.validations.signName")} hint={t("portail.validations.signHelp")}>
            <input className="input" value={signer} onChange={(e) => setName(e.target.value)} required minLength={2} autoComplete="name" />
          </Field>
          <ErrorNote error={respond.error} />
          <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
            <button type="button" className="btn-outline" onClick={() => setRefusing(!refusing)}>
              {refusing ? t("common.back") : t("portail.validations.refuse")}
            </button>
            <button type="submit" className={refusing ? "btn-primary" : "btn-accent"} disabled={respond.isPending}>
              {refusing ? <XCircle className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
              {respond.isPending ? t("common.saving") : refusing ? t("portail.validations.confirmRefuse") : t("portail.validations.approve")}
            </button>
          </div>
          <p className="text-xs text-faint">{t("portail.validations.proof")}</p>
        </DraftForm>
      )}
    </div>
  );
}
