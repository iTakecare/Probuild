/**
 * Lien à jeton (§ 9.5) : /p/<jeton>. Ouvre UNE action pour une personne sans compte.
 * Le socle sait seulement dire ce que le lien ouvre (fonction token_info) ; l'écran de chaque action
 * (remettre prix, confirmer une date, déposer un document, signer un PV…) arrive avec son module,
 * qui ajoute sa fonction token_* et son écran dans ACTIONS ci-dessous.
 */
import type { ComponentType } from "react";
import { useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { run } from "@/lib/db";
import { t } from "@/i18n";
import { ErrorNote, Spinner } from "@/components/ui";
import { InvitationAction } from "./invitations";
import { ValidationAction } from "./ValidationAction";
import { AttendanceAction } from "@/modules/suivi/PunchPage";

export interface TokenInfo {
  purpose: string;
  target_type: string | null;
  target_id: string | null;
  expires_at: string | null;
  project: { id: string; name: string; city: string } | null;
  organization: { name: string; logo_path: string | null } | null;
  partner: { id: string; name: string } | null;
}

export interface TokenActionProps {
  token: string;
  info: TokenInfo;
}

/** Écran par usage du jeton (access_tokens.purpose). Chaque module y inscrit le sien. */
export const ACTIONS: Record<string, ComponentType<TokenActionProps>> = {
  // Invitation d'un collaborateur dans l'entreprise, ou d'un intervenant sur un chantier : l'invité choisit son mot de passe.
  org_invite: InvitationAction,
  member_invite: InvitationAction,
  // Validation formelle par lien personnel, signée du nom de la personne.
  validation: ValidationAction,
  attendance: AttendanceAction,
};

export function TokenPage() {
  const { token = "" } = useParams();
  const { data, isLoading, error } = useQuery({
    queryKey: ["token_info", token],
    retry: false,
    // Lu une seule fois : un lien à usage unique (invitation) cesse d'exister dès qu'il a servi, sans que l'écran en cours doive disparaître.
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    queryFn: () => run<TokenInfo>(supabase.rpc("token_info", { p_token: token })),
  });
  const Action = data ? ACTIONS[data.purpose] : undefined;

  return (
    <div className="min-h-screen bg-bg px-4 py-10">
      <div className="mx-auto max-w-2xl">
        <div className="mb-6 text-sm font-semibold">{data?.organization?.name ?? t("app.name")}</div>
        {isLoading && <Spinner />}
        {!isLoading && (error || !data) && (
          <div className="card p-6">
            <h1 className="text-lg font-semibold">{t("portail.linkTitle")}</h1>
            <p className="mt-2 text-sm text-muted">{t("portail.linkInvalid")}</p>
          </div>
        )}
        {data && Action && <Action token={token} info={data} />}
        {data && !Action && (
          <div className="card p-6">
            <h1 className="text-lg font-semibold">{t("portail.linkTitle")}</h1>
            <p className="mt-2 text-sm">{t("portail.linkOpens", { project: data.project?.name ?? "—", organization: data.organization?.name ?? "—" })}</p>
            <p className="mt-2 text-sm text-muted">{t("portail.linkPending")}</p>
          </div>
        )}
        {error && data ? <ErrorNote error={error} /> : null}
      </div>
    </div>
  );
}
