/**
 * Invitations : chaque invitation produit un lien personnel, envoyé par e-mail si le serveur sait envoyer, sinon à copier.
 *  - OrgInvitationsCard : inviter un collaborateur dans l'entreprise (Paramètres, administrateur seulement) ;
 *  - MemberAccess : donner à un intervenant d'un chantier son accès à l'espace des intervenants (onglet Équipe) ;
 *  - InvitationAction : la page que le lien ouvre (/p/<jeton>), où l'invité choisit son mot de passe.
 * La base seule décide : invite_org_user refuse quiconque n'est pas administrateur de l'entreprise visée.
 */
import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, KeyRound, Link2, Mail, UserPlus, X } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { run } from "@/lib/db";
import { t } from "@/i18n";
import { useAuth } from "@/app/auth";
import { useCurrentOrg } from "@/app/org";
import { fmtDate } from "@/lib/format";
import type { OrgRole, ProjectMember } from "@/domain/types";
import { Badge, Card, ErrorNote, Field, Modal, Spinner } from "@/components/ui";
import { SendEmailButton } from "@/components/email";
import type { TokenActionProps } from "./TokenPage";

const INVITE_ROLES: OrgRole[] = ["works_manager", "site_manager", "accountant", "worker", "admin"];
export const tokenUrl = (token: string) => `${window.location.origin}/p/${token}`;

/** Lien à transmettre : envoi par BuildFlow (mail), copie, ou message préparé dans la messagerie de l'utilisateur. */
export function LinkBox({ url, email, subject, body, mail }: { url: string; email?: string; subject?: string; body?: string; mail?: { orgId: string; projectId?: string | null; kind?: string } }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };
  return (
    <div className="space-y-2">
      <input className="input num text-xs" readOnly value={url} onFocus={(e) => e.currentTarget.select()} aria-label={t("portail.invite.link")} />
      <div className="flex flex-wrap items-start gap-2">
        {mail && email && <SendEmailButton draft={{ orgId: mail.orgId, projectId: mail.projectId, kind: mail.kind, to: email, subject: subject ?? "", body: body ?? "", actionUrl: url, actionLabel: t("email.openLink") }} />}
        <button type="button" className="btn-outline" onClick={() => void copy()}>
          {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
          {copied ? t("portail.invite.copied") : t("portail.invite.copy")}
        </button>
        {email && (
          <a className="btn-outline" href={`mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject ?? "")}&body=${encodeURIComponent(`${body ?? ""}\n\n${url}`)}`}>
            <Mail className="h-4 w-4" />
            {t("portail.invite.mailto")}
          </a>
        )}
      </div>
    </div>
  );
}

interface OrgInvitation {
  id: string;
  email: string;
  full_name: string;
  role: OrgRole;
  job_title: string;
  status: "pending" | "accepted" | "cancelled";
  created_at: string;
  accepted_at: string | null;
}

export function OrgInvitationsCard({ orgId, orgName }: { orgId: string; orgName: string }) {
  const qc = useQueryClient();
  const list = useQuery({ queryKey: ["org_invitations", orgId], queryFn: () => run<OrgInvitation[]>(supabase.from("org_invitations").select("*").eq("org_id", orgId).neq("status", "cancelled").order("created_at", { ascending: false })) });
  const [open, setOpen] = useState(false);
  const [d, setD] = useState({ email: "", full_name: "", role: "site_manager" as OrgRole, job_title: "" });
  const [link, setLink] = useState<{ url: string; email: string } | null>(null);
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["org_invitations", orgId] });
    void qc.invalidateQueries({ queryKey: ["org_users", orgId] });
  };
  const invite = useMutation({
    mutationFn: (v: typeof d) => run<string>(supabase.rpc("invite_org_user", { p_org: orgId, p_email: v.email.trim(), p_role: v.role, p_full_name: v.full_name.trim(), p_job_title: v.job_title.trim() })),
    onSuccess: (token, v) => {
      setLink({ url: tokenUrl(token), email: v.email.trim() });
      setOpen(false);
      setD({ email: "", full_name: "", role: "site_manager", job_title: "" });
      refresh();
    },
  });
  const cancel = useMutation({
    mutationFn: (id: string) => run(supabase.from("org_invitations").update({ status: "cancelled" }).eq("id", id).select("id")),
    onSuccess: refresh,
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    invite.mutate(d);
  };
  const pending = (list.data ?? []).filter((i) => i.status === "pending");

  return (
    <Card
      title={t("portail.invite.orgTitle")}
      padded={false}
      actions={
        <button type="button" className="btn-accent h-8 px-3 text-xs" onClick={() => setOpen(true)}>
          <UserPlus className="h-3.5 w-3.5" />
          {t("portail.invite.orgAdd")}
        </button>
      }
    >
      <p className="px-5 pt-4 text-sm text-muted">{t("portail.invite.orgHelp")}</p>
      <div className="px-5 py-3">
        <ErrorNote error={list.error ?? cancel.error} />
      </div>
      {link && (
        <div className="mx-5 mb-4 rounded-xl border border-accent/30 bg-accent/5 p-4">
          <div className="mb-2 flex items-start justify-between gap-2">
            <p className="text-sm font-medium">{t("portail.invite.linkReady", { email: link.email })}</p>
            <button type="button" className="btn-ghost h-7 w-7 px-0" onClick={() => setLink(null)} aria-label={t("common.close")}>
              <X className="h-4 w-4" />
            </button>
          </div>
          <LinkBox url={link.url} email={link.email} subject={t("portail.invite.mailSubject", { organization: orgName })} body={t("portail.invite.mailBodyOrg", { organization: orgName })} mail={{ orgId, kind: "invitation" }} />
          <p className="mt-2 text-xs text-muted">{t("portail.invite.linkOnce")}</p>
        </div>
      )}
      {list.isLoading ? (
        <Spinner />
      ) : pending.length === 0 ? (
        <p className="px-5 pb-5 text-sm text-muted">{t("portail.invite.orgNone")}</p>
      ) : (
        <ul className="divide-y divide-line/70 border-t border-line/70">
          {pending.map((i) => (
            <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
              <div className="min-w-0">
                <div className="truncate text-sm font-medium">{i.full_name || i.email}</div>
                <div className="truncate text-xs text-muted">{[i.email, i.job_title, t("portail.invite.sentOn", { date: fmtDate(i.created_at) })].filter(Boolean).join(" · ")}</div>
              </div>
              <div className="flex items-center gap-2">
                <Badge tone="warn">{t(`roles.org.${i.role}`)}</Badge>
                <button type="button" className="btn-outline h-8 px-2.5 text-xs" disabled={invite.isPending} onClick={() => invite.mutate({ email: i.email, full_name: i.full_name, role: i.role, job_title: i.job_title })}>
                  <Link2 className="h-3.5 w-3.5" />
                  {t("portail.invite.newLink")}
                </button>
                <button type="button" className="btn-ghost h-8 px-2.5 text-xs text-bad" onClick={() => window.confirm(t("portail.invite.cancelConfirm", { email: i.email })) && cancel.mutate(i.id)}>
                  {t("portail.invite.cancelInvite")}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title={t("portail.invite.orgAdd")}>
        <form onSubmit={submit} className="space-y-4">
          <Field label={t("common.email")}>
            <input className="input" type="email" required value={d.email} onChange={(e) => setD({ ...d, email: e.target.value })} autoComplete="off" />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("portail.invite.fullName")}>
              <input className="input" value={d.full_name} onChange={(e) => setD({ ...d, full_name: e.target.value })} />
            </Field>
            <Field label={t("portail.invite.jobTitle")}>
              <input className="input" value={d.job_title} onChange={(e) => setD({ ...d, job_title: e.target.value })} />
            </Field>
          </div>
          <Field label={t("portail.invite.role")} hint={t(`roles.orgHelp.${d.role}`)}>
            <select className="input" value={d.role} onChange={(e) => setD({ ...d, role: e.target.value as OrgRole })}>
              {INVITE_ROLES.map((r) => (
                <option key={r} value={r}>
                  {t(`roles.org.${r}`)}
                </option>
              ))}
            </select>
          </Field>
          <p className="text-xs text-muted">{t("portail.invite.noMail")}</p>
          <ErrorNote error={invite.error} />
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-outline" onClick={() => setOpen(false)}>
              {t("common.cancel")}
            </button>
            <button type="submit" className="btn-accent" disabled={invite.isPending}>
              {invite.isPending ? t("common.saving") : t("portail.invite.createLink")}
            </button>
          </div>
        </form>
      </Modal>
    </Card>
  );
}

interface MemberAccessRow {
  member_id: string;
  has_account: boolean;
  invite_pending_since: string | null;
}
export const useMemberAccess = (projectId: string) =>
  useQuery({ queryKey: ["project_member_access", projectId], queryFn: () => run<MemberAccessRow[]>(supabase.from("project_member_access").select("member_id, has_account, invite_pending_since").eq("project_id", projectId)) });

/** Bouton « Donner un accès » d'un intervenant du chantier : crée son lien personnel vers l'espace des intervenants. */
export function MemberAccess({ member, projectId, projectName }: { member: ProjectMember; projectId: string; projectName: string }) {
  const qc = useQueryClient();
  const access = useMemberAccess(projectId);
  const row = (access.data ?? []).find((a) => a.member_id === member.id);
  const org = useCurrentOrg();
  const [link, setLink] = useState<string | null>(null);
  const invite = useMutation({
    mutationFn: () => run<string>(supabase.rpc("invite_project_member", { p_member: member.id })),
    onSuccess: (token) => {
      setLink(tokenUrl(token));
      void qc.invalidateQueries({ queryKey: ["project_member_access", projectId] });
    },
  });
  // Déjà relié à un compte, ou ouvert à toute son entreprise : rien à inviter.
  if (member.user_id || member.member_org_id || row?.has_account) return null;
  return (
    <>
      <button
        type="button"
        className="btn-outline h-8 px-2.5 text-xs"
        disabled={invite.isPending || !member.email}
        title={member.email ? t("portail.invite.memberHelp") : t("portail.invite.memberNoEmail")}
        onClick={() => invite.mutate()}
      >
        <KeyRound className="h-3.5 w-3.5" />
        {row?.invite_pending_since ? t("portail.invite.newLink") : t("portail.invite.memberAdd")}
      </button>
      <Modal open={!!link || !!invite.error} onClose={() => { setLink(null); invite.reset(); }} title={t("portail.invite.memberTitle", { name: member.display_name || member.email })}>
        <ErrorNote error={invite.error} />
        {link && (
          <div className="space-y-3">
            <p className="text-sm">{t("portail.invite.memberReady", { email: member.email })}</p>
            <LinkBox url={link} email={member.email} subject={t("portail.invite.mailSubjectMember", { project: projectName })} body={t("portail.invite.mailBodyMember", { project: projectName })} mail={{ orgId: org.id, projectId, kind: "invitation" }} />
            <p className="text-xs text-muted">{t("portail.invite.linkOnce")}</p>
          </div>
        )}
      </Modal>
    </>
  );
}

interface InvitationInfo {
  kind: "org" | "member";
  email: string;
  full_name: string;
  role: string;
  organization: string;
  project?: string | null;
  has_account: boolean;
}

/** Page ouverte par le lien d'invitation : l'invité choisit son mot de passe (ou rejoint avec son compte existant). */
export function InvitationAction({ token }: TokenActionProps) {
  const navigate = useNavigate();
  const { signInWithPassword, signOut } = useAuth();
  const info = useQuery({ queryKey: ["token_invitation_info", token], retry: false, queryFn: () => run<InvitationInfo>(supabase.rpc("token_invitation_info", { p_token: token })) });
  const [name, setName] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [done, setDone] = useState<{ email: string; created: boolean } | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const accept = useMutation({
    mutationFn: (v: { full_name: string; password: string }) => run<{ email: string; created: boolean; kind: string }>(supabase.rpc("token_accept_invitation", { p_token: token, p_full_name: v.full_name, p_password: v.password })),
    onSuccess: async (res, v) => {
      setDone({ email: res.email, created: res.created });
      if (!res.created) return;
      // Compte créé : on ouvre la session tout de suite, sur le compte de l'invité (et pas sur une session restée ouverte).
      await signOut();
      const err = await signInWithPassword(res.email, v.password);
      if (!err) navigate(res.kind === "org" ? "/app" : "/espace", { replace: true });
    },
  });

  if (done)
    return (
      <div className="card p-6">
        <h1 className="text-lg font-semibold">{t("portail.invite.doneTitle")}</h1>
        <p className="mt-2 text-sm">{done.created ? t("portail.invite.doneCreated", { email: done.email }) : t("portail.invite.doneJoined", { email: done.email })}</p>
        <Link to="/login" className="btn-accent mt-4 inline-flex">
          {t("portail.invite.goLogin")}
        </Link>
      </div>
    );
  if (info.isLoading) return <Spinner />;
  if (info.error || !info.data)
    return (
      <div className="card p-6">
        <h1 className="text-lg font-semibold">{t("portail.linkTitle")}</h1>
        <p className="mt-2 text-sm text-muted">{t("portail.linkInvalid")}</p>
      </div>
    );
  const i = info.data;
  const fullName = name ?? i.full_name;
  const roleLabel = i.kind === "org" ? t(`roles.org.${i.role}`) : t(`roles.project.${i.role}`);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    if (!i.has_account) {
      if (password.length < 10) return setLocalError(t("portail.invite.passwordShort"));
      if (password !== confirm) return setLocalError(t("portail.invite.passwordMismatch"));
    }
    accept.mutate({ full_name: fullName.trim(), password: i.has_account ? "" : password });
  };

  return (
    <div className="card p-6">
      <div className="eyebrow">{t("portail.invite.invitation")}</div>
      <h1 className="mt-1 text-lg font-semibold">{i.kind === "org" ? t("portail.invite.joinOrg", { organization: i.organization }) : t("portail.invite.joinProject", { project: i.project ?? "—" })}</h1>
      <p className="mt-2 text-sm text-muted">{i.kind === "org" ? t("portail.invite.joinOrgBody", { role: roleLabel }) : t("portail.invite.joinProjectBody", { organization: i.organization, role: roleLabel })}</p>
      <form onSubmit={submit} className="mt-5 space-y-4">
        <Field label={t("common.email")} hint={t("portail.invite.emailFixed")}>
          <input className="input" value={i.email} readOnly disabled />
        </Field>
        {i.has_account ? (
          <p className="rounded-lg bg-surface-2 px-3 py-2 text-sm">{t("portail.invite.hasAccount")}</p>
        ) : (
          <>
            <Field label={t("portail.invite.fullName")}>
              <input className="input" value={fullName} onChange={(e) => setName(e.target.value)} required autoComplete="name" />
            </Field>
            <Field label={t("portail.invite.password")} hint={t("portail.invite.passwordHelp")}>
              <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={10} autoComplete="new-password" />
            </Field>
            <Field label={t("portail.invite.passwordConfirm")}>
              <input className="input" type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required minLength={10} autoComplete="new-password" />
            </Field>
          </>
        )}
        <ErrorNote error={localError ? new Error(localError) : accept.error} />
        <button type="submit" className="btn-accent w-full" disabled={accept.isPending}>
          {accept.isPending ? t("common.saving") : i.has_account ? t("portail.invite.join") : t("portail.invite.createAccount")}
        </button>
      </form>
    </div>
  );
}
