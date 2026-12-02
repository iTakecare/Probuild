-- =============================================================================
-- BuildFlow v2 — module Portail : invitations sans e-mail (§ 2, 9.5). Rejouable, additive.
--
-- L'envoi d'e-mails n'est pas branché et l'inscription libre est fermée : une invitation produit un LIEN personnel
-- (/p/<jeton>) que l'administrateur transmet lui-même. La personne y choisit son mot de passe ; son compte est créé
-- pour l'adresse fixée par l'invitation, jamais pour une autre. Deux usages :
--   org_invite    : rejoindre l'entreprise avec un rôle interne (administrateur seul) ;
--   member_invite : relier un intervenant d'un chantier (client, architecte, sous-traitant…) à un compte.
-- =============================================================================

create table if not exists public.org_invitations (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references public.organizations(id) on delete cascade,
  email        text not null,
  full_name    text not null default '',
  role         public.org_role not null check (role <> 'overlane'),
  job_title    text not null default '',
  status       text not null default 'pending' check (status in ('pending', 'accepted', 'cancelled')),
  token_id     uuid references public.access_tokens(id) on delete set null,
  invited_by   uuid references auth.users(id) on delete set null,
  accepted_by  uuid references auth.users(id) on delete set null,
  accepted_at  timestamptz,
  created_at   timestamptz not null default now()
);
create index if not exists org_invitations_org_idx on public.org_invitations(org_id, status);
select public.bf_enable_rls('org_invitations', 'is_org_admin', 'is_org_admin');
-- Une invitation ne se crée et ne s'accepte que par les fonctions ci-dessous ; l'administrateur peut l'annuler.
drop policy if exists org_invitations_insert on public.org_invitations;
drop trigger if exists org_invitations_audit on public.org_invitations;
create trigger org_invitations_audit after insert or update or delete on public.org_invitations for each row execute function public.audit_row();

-- Annuler une invitation révoque son lien.
create or replace function public.org_invitation_cancel()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'cancelled' and old.status = 'pending' and new.token_id is not null then
    update public.access_tokens set revoked_at = now() where id = new.token_id and revoked_at is null;
  end if;
  return new;
end $$;
drop trigger if exists org_invitations_cancel on public.org_invitations;
create trigger org_invitations_cancel after update on public.org_invitations for each row execute function public.org_invitation_cancel();

-- Jeton interne : même format que create_access_token, sans son contrôle de droit (fait par l'appelant).
create or replace function public.bf_new_access_token(p_org uuid, p_purpose text, p_project uuid, p_target_type text, p_target_id uuid, p_partner uuid, p_member uuid, p_days integer, out token text, out token_id uuid)
language plpgsql security definer set search_path = public, extensions as $$
begin
  token := encode(gen_random_bytes(24), 'hex');
  insert into public.access_tokens (org_id, project_id, member_id, partner_id, purpose, target_type, target_id, token_hash, expires_at, created_by)
  values (p_org, p_project, p_member, p_partner, p_purpose, p_target_type, p_target_id,
          encode(digest(token, 'sha256'), 'hex'), now() + make_interval(days => greatest(1, least(coalesce(p_days, 14), 90))), auth.uid())
  returning id into token_id;
end $$;
comment on function public.bf_new_access_token(uuid, text, uuid, text, uuid, uuid, uuid, integer) is '[interne] Crée un lien à jeton sans contrôle de droit : réservé aux fonctions qui ont déjà vérifié l''appelant.';

-- Inviter quelqu'un dans l'entreprise : administrateur de CETTE entreprise seulement. Rend le jeton une seule fois.
create or replace function public.invite_org_user(p_org uuid, p_email text, p_role public.org_role, p_full_name text default '', p_job_title text default '')
returns text language plpgsql security definer set search_path = public as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
  v_inv uuid;
  v_tok record;
begin
  if not coalesce(public.is_org_admin(p_org), false) then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Adresse e-mail invalide' using errcode = '22023';
  end if;
  if p_role is null or p_role = 'overlane' then
    raise exception 'Rôle non autorisé' using errcode = '22023';
  end if;
  if exists (select 1 from public.memberships m join auth.users u on u.id = m.user_id
             where m.org_id = p_org and m.active and lower(u.email) = v_email) then
    raise exception 'Cette personne fait déjà partie de l''entreprise' using errcode = '23505';
  end if;
  -- Une seule invitation en attente par adresse : la précédente est annulée (son lien ne vaut plus).
  update public.org_invitations set status = 'cancelled' where org_id = p_org and lower(email) = v_email and status = 'pending';
  insert into public.org_invitations (org_id, email, full_name, role, job_title, invited_by)
  values (p_org, v_email, trim(coalesce(p_full_name, '')), p_role, trim(coalesce(p_job_title, '')), auth.uid())
  returning id into v_inv;
  select * into v_tok from public.bf_new_access_token(p_org, 'org_invite', null, 'org_invitation', v_inv, null, null, 14);
  update public.org_invitations set token_id = v_tok.token_id where id = v_inv;
  return v_tok.token;
end $$;
comment on function public.invite_org_user(uuid, text, public.org_role, text, text) is 'Invite une personne dans l''entreprise (administrateur seul) et rend le jeton du lien /p/<jeton>, une seule fois.';

-- Relier un intervenant d'un chantier à un compte : personnel qui écrit dans le chantier. Rend le jeton une seule fois.
create or replace function public.invite_project_member(p_member uuid)
returns text language plpgsql security definer set search_path = public as $$
declare
  v public.project_members;
  v_tok record;
begin
  select * into v from public.project_members where id = p_member;
  if v.id is null or not coalesce(public.can_edit_org(v.org_id), false) then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  if v.user_id is not null then
    raise exception 'Cet intervenant a déjà un compte relié' using errcode = '23505';
  end if;
  if v.member_org_id is not null then
    raise exception 'Cet intervenant est une entreprise : ses membres accèdent déjà au chantier' using errcode = '22023';
  end if;
  if lower(trim(v.email)) !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Renseignez d''abord l''adresse e-mail de l''intervenant' using errcode = '22023';
  end if;
  update public.access_tokens set revoked_at = now()
  where member_id = v.id and purpose = 'member_invite' and revoked_at is null;
  select * into v_tok from public.bf_new_access_token(v.org_id, 'member_invite', v.project_id, 'project_member', v.id, v.partner_id, v.id, 30);
  update public.project_members set invited_at = now() where id = v.id;
  return v_tok.token;
end $$;
comment on function public.invite_project_member(uuid) is 'Crée le lien personnel qui relie un intervenant du chantier à un compte, et rend son jeton une seule fois.';

-- Création d'un compte (même forme que les scripts d'installation). Jamais appelée par l'API.
create or replace function public.bf_create_account(p_email text, p_full_name text, p_password text)
returns uuid language plpgsql security definer set search_path = public, extensions as $$
declare v_user uuid := gen_random_uuid();
begin
  if length(coalesce(p_password, '')) < 10 then
    raise exception 'Le mot de passe doit compter au moins 10 caractères' using errcode = '22023';
  end if;
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change)
  values ('00000000-0000-0000-0000-000000000000', v_user, 'authenticated', 'authenticated', p_email,
    crypt(p_password, gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}'::jsonb, jsonb_build_object('full_name', coalesce(p_full_name, ''), 'invited', true),
    now(), now(), '', '', '', '');
  insert into auth.identities (id, provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), v_user, v_user,
    jsonb_build_object('sub', v_user, 'email', p_email, 'email_verified', true, 'phone_verified', false),
    'email', now(), now(), now());
  insert into public.profiles (id, email, full_name) values (v_user, p_email, coalesce(p_full_name, ''))
  on conflict (id) do update set full_name = case when public.profiles.full_name = '' then excluded.full_name else public.profiles.full_name end;
  return v_user;
end $$;
comment on function public.bf_create_account(text, text, text) is '[interne] Crée un compte confirmé pour une adresse fixée par une invitation. Réservé à token_accept_invitation.';

-- Ce que l'invitation propose (page /p/<jeton>, sans compte).
create or replace function public.token_invitation_info(p_token text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v public.access_tokens;
  v_inv public.org_invitations;
  v_pm public.project_members;
  v_email text;
begin
  v := public.resolve_access_token(p_token, null);
  if v.purpose = 'org_invite' then
    select * into v_inv from public.org_invitations where id = v.target_id and status = 'pending';
    if v_inv.id is null then raise exception 'Lien invalide ou expiré' using errcode = '28000'; end if;
    v_email := v_inv.email;
    return jsonb_build_object('kind', 'org', 'email', v_email, 'full_name', v_inv.full_name, 'role', v_inv.role,
      'organization', (select o.name from public.organizations o where o.id = v.org_id),
      'has_account', exists (select 1 from auth.users u where lower(u.email) = v_email));
  elsif v.purpose = 'member_invite' then
    select * into v_pm from public.project_members where id = v.member_id and status <> 'removed' and user_id is null;
    if v_pm.id is null then raise exception 'Lien invalide ou expiré' using errcode = '28000'; end if;
    v_email := lower(trim(v_pm.email));
    return jsonb_build_object('kind', 'member', 'email', v_email, 'full_name', v_pm.display_name, 'role', v_pm.role,
      'organization', (select o.name from public.organizations o where o.id = v.org_id),
      'project', (select p.name from public.projects p where p.id = v.project_id),
      'has_account', exists (select 1 from auth.users u where lower(u.email) = v_email));
  end if;
  raise exception 'Lien invalide ou expiré' using errcode = '28000';
end $$;

-- Accepter : crée le compte (si l'adresse n'en a pas) et donne l'accès prévu par l'invitation, à cette adresse seulement.
-- Le lien ne sert qu'une fois. Si l'adresse a déjà un compte, aucun mot de passe n'est demandé ni modifié :
-- l'accès est ajouté à ce compte, et la personne se connecte comme d'habitude.
create or replace function public.token_accept_invitation(p_token text, p_full_name text default '', p_password text default '')
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v public.access_tokens;
  v_inv public.org_invitations;
  v_pm public.project_members;
  v_email text;
  v_user uuid;
  v_created boolean := false;
  v_name text := trim(coalesce(p_full_name, ''));
begin
  v := public.resolve_access_token(p_token, null);
  if v.purpose = 'org_invite' then
    select * into v_inv from public.org_invitations where id = v.target_id and status = 'pending' for update;
    if v_inv.id is null then raise exception 'Lien invalide ou expiré' using errcode = '28000'; end if;
    v_email := v_inv.email;
    if v_name = '' then v_name := v_inv.full_name; end if;
  elsif v.purpose = 'member_invite' then
    select * into v_pm from public.project_members where id = v.member_id and status <> 'removed' and user_id is null for update;
    if v_pm.id is null then raise exception 'Lien invalide ou expiré' using errcode = '28000'; end if;
    v_email := lower(trim(v_pm.email));
    if v_name = '' then v_name := v_pm.display_name; end if;
  else
    raise exception 'Lien invalide ou expiré' using errcode = '28000';
  end if;

  select u.id into v_user from auth.users u where lower(u.email) = v_email limit 1;
  if v_user is null then
    v_user := public.bf_create_account(v_email, v_name, p_password);
    v_created := true;
  end if;

  if v.purpose = 'org_invite' then
    insert into public.memberships (user_id, org_id, role, job_title) values (v_user, v.org_id, v_inv.role, v_inv.job_title)
    on conflict (user_id, org_id) do update set role = excluded.role, active = true,
      job_title = case when excluded.job_title <> '' then excluded.job_title else public.memberships.job_title end;
    update public.org_invitations set status = 'accepted', accepted_by = v_user, accepted_at = now() where id = v_inv.id;
    perform public.audit(v.org_id, null, 'invitation_accepted', 'org_invitation', v_inv.id, null,
                         jsonb_build_object('email', v_email, 'role', v_inv.role), 'token', v_email);
  else
    update public.project_members set user_id = v_user, status = 'active' where id = v_pm.id;
    perform public.audit(v.org_id, v.project_id, 'invitation_accepted', 'project_member', v_pm.id, null,
                         jsonb_build_object('email', v_email, 'role', v_pm.role), 'token', v_email);
  end if;
  update public.access_tokens set revoked_at = now() where id = v.id;
  return jsonb_build_object('email', v_email, 'created', v_created, 'kind', case when v.purpose = 'org_invite' then 'org' else 'member' end);
end $$;

-- Intervenants du chantier avec l'état de leur accès (compte relié, invitation en cours) : pour l'écran Équipe.
create or replace view public.project_member_access with (security_invoker = true) as
select pm.id as member_id, pm.project_id, pm.org_id,
       (pm.user_id is not null) as has_account,
       (select max(t.created_at) from public.access_tokens t
        where t.member_id = pm.id and t.purpose = 'member_invite' and t.revoked_at is null and t.expires_at > now()) as invite_pending_since
from public.project_members pm;

notify pgrst, 'reload schema';
