-- =============================================================================
-- BuildFlow — envoi d'e-mails (Resend).
--
-- BuildFlow n'a pas de fonctions serveur : c'est la base qui appelle l'API de Resend (extension http), depuis une
-- fonction « security definer ». La clé vit dans le coffre (vault, secret « resend_api_key »), posée par
-- deploy/supabase/configure-email.sh ; elle n'est jamais lisible par l'API. Sans clé, rien ne change : les écrans
-- gardent « copier le lien » et « préparer l'e-mail ».
--
--  - email_outbox : journal de tout ce qui est parti (ou a échoué), par entreprise ;
--  - email_configured() : l'écran sait s'il peut proposer « Envoyer » ;
--  - send_email(...) : un membre du bureau envoie un message à une adresse, au nom de son entreprise ;
--  - bf_notify : une notification interne part aussi par e-mail.
--
-- Garde-fous : expéditeur fixe (domaine validé chez Resend), réponse vers l'auteur, lien d'action limité à
-- l'application, plafond par entreprise et par personne, gabarit fixe (le texte saisi est échappé).
-- Additive et rejouable.
-- =============================================================================
create extension if not exists http with schema extensions;

create table if not exists public.email_outbox (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  project_id uuid references public.projects (id) on delete set null,
  kind text not null default 'message',
  to_email text not null,
  to_name text not null default '',
  subject text not null,
  body text not null,
  action_url text,
  action_label text,
  reply_to text,
  status text not null default 'queued' check (status in ('queued', 'sent', 'failed')),
  provider_id text,
  error text,
  created_by uuid,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
create index if not exists email_outbox_org_idx on public.email_outbox (org_id, created_at desc);
create index if not exists email_outbox_author_idx on public.email_outbox (created_by, created_at desc);

alter table public.email_outbox enable row level security;
drop policy if exists email_outbox_select on public.email_outbox;
-- Lecture par le bureau de l'entreprise ; aucune écriture par l'API (seules les fonctions ci-dessous écrivent).
create policy email_outbox_select on public.email_outbox for select to authenticated using (public.is_org_staff(org_id));

-- Clé Resend du coffre, ou null. Jamais appelée par l'API.
create or replace function public.bf_email_key()
returns text language plpgsql stable security definer set search_path = public as $$
declare v text;
begin
  select decrypted_secret into v from vault.decrypted_secrets where name = 'resend_api_key' limit 1;
  return nullif(trim(coalesce(v, '')), '');
exception when others then
  return null;
end $$;
comment on function public.bf_email_key() is '[interne] Clé Resend lue dans le coffre. Réservée aux fonctions d''envoi.';

create or replace function public.email_configured()
returns boolean language sql stable security definer set search_path = public as $$
  select public.bf_email_key() is not null;
$$;
comment on function public.email_configured() is 'Vrai si BuildFlow peut envoyer des e-mails (clé Resend posée).';

create or replace function public.bf_html(p text)
returns text language sql immutable as $$
  select replace(replace(replace(replace(coalesce(p, ''), '&', '&amp;'), '<', '&lt;'), '>', '&gt;'), '"', '&quot;');
$$;
comment on function public.bf_html(text) is '[interne] Échappe un texte pour le HTML.';

-- Envoi effectif d'une ligne du journal. Ne lève jamais d'erreur : l'état de la ligne dit ce qui s'est passé.
create or replace function public.bf_email_deliver(p_id uuid)
returns text language plpgsql security definer set search_path = public, extensions as $$
declare
  m public.email_outbox;
  v_key text := public.bf_email_key();
  v_org text;
  v_from_addr text := coalesce(nullif(current_setting('app.settings.email_from', true), ''), 'no-reply@overlane.pro');
  v_from text;
  v_html text;
  v_text text;
  v_payload jsonb;
  v_status int;
  v_content text;
begin
  select * into m from public.email_outbox where id = p_id;
  if not found or m.status <> 'queued' then return coalesce(m.status, 'failed'); end if;
  if v_key is null then
    update public.email_outbox set status = 'failed', error = 'Envoi d''e-mails non configuré' where id = p_id;
    return 'failed';
  end if;
  select name into v_org from public.organizations where id = m.org_id;
  -- Nom affiché : celui de l'entreprise, sans caractère qui casserait l'en-tête.
  v_from := trim(regexp_replace(coalesce(v_org, 'BuildFlow'), '[<>"\\,;:@\r\n]', ' ', 'g')) || ' via BuildFlow <' || v_from_addr || '>';
  v_html := '<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.55;color:#1f2937;max-width:600px;margin:0 auto;padding:24px">'
    || '<p style="margin:0 0 18px;font-size:13px;color:#6b7280">' || public.bf_html(coalesce(v_org, 'BuildFlow')) || '</p>'
    || '<div>' || replace(public.bf_html(m.body), E'\n', '<br>') || '</div>'
    || case when m.action_url is not null then
         '<p style="margin:24px 0"><a href="' || public.bf_html(m.action_url) || '" style="display:inline-block;background:#111827;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:10px;font-weight:600">'
         || public.bf_html(coalesce(nullif(m.action_label, ''), 'Ouvrir')) || '</a></p>'
         || '<p style="font-size:12px;color:#6b7280;word-break:break-all">Si le bouton ne fonctionne pas, copiez ce lien dans votre navigateur :<br>' || public.bf_html(m.action_url) || '</p>'
       else '' end
    || '<hr style="border:none;border-top:1px solid #e5e7eb;margin:24px 0">'
    || '<p style="font-size:12px;color:#6b7280;margin:0">Message envoyé par ' || public.bf_html(coalesce(v_org, 'une entreprise')) || ' avec BuildFlow.'
    || case when m.reply_to is not null then ' Pour répondre, répondez simplement à cet e-mail.' else '' end || '</p></div>';
  v_text := m.body || case when m.action_url is not null then E'\n\n' || coalesce(nullif(m.action_label, ''), 'Ouvrir') || ' : ' || m.action_url else '' end
    || E'\n\n--\nMessage envoyé par ' || coalesce(v_org, 'une entreprise') || ' avec BuildFlow.';
  v_payload := jsonb_build_object('from', v_from, 'to', jsonb_build_array(m.to_email), 'subject', m.subject, 'html', v_html, 'text', v_text);
  if m.reply_to is not null then v_payload := v_payload || jsonb_build_object('reply_to', m.reply_to); end if;
  begin
    perform extensions.http_set_curlopt('CURLOPT_TIMEOUT_MS', '8000');
    select r.status, r.content into v_status, v_content
    from extensions.http(('POST', 'https://api.resend.com/emails', array[extensions.http_header('Authorization', 'Bearer ' || v_key)], 'application/json', v_payload::text)::extensions.http_request) r;
  exception when others then
    update public.email_outbox set status = 'failed', error = left('Resend injoignable : ' || sqlerrm, 300) where id = p_id;
    return 'failed';
  end;
  if v_status between 200 and 299 then
    update public.email_outbox set status = 'sent', sent_at = now(), error = null,
      provider_id = (case when left(ltrim(coalesce(v_content, '')), 1) = '{' then v_content::jsonb ->> 'id' end) where id = p_id;
    return 'sent';
  end if;
  update public.email_outbox set status = 'failed', error = left('Refusé par Resend (' || coalesce(v_status::text, '?') || ') : ' || coalesce(v_content, ''), 300) where id = p_id;
  return 'failed';
end $$;
comment on function public.bf_email_deliver(uuid) is '[interne] Envoie une ligne du journal des e-mails par Resend.';

-- Un membre du bureau envoie un message au nom de son entreprise.
create or replace function public.send_email(
  p_org uuid, p_to text, p_subject text, p_body text,
  p_project uuid default null, p_kind text default 'message',
  p_action_url text default null, p_action_label text default null, p_to_name text default ''
)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := auth.uid();
  v_to text := lower(trim(coalesce(p_to, '')));
  v_subject text := trim(regexp_replace(coalesce(p_subject, ''), '[\r\n\t]+', ' ', 'g'));
  v_body text := trim(coalesce(p_body, ''));
  v_url text := nullif(trim(coalesce(p_action_url, '')), '');
  v_reply text;
  v_id uuid;
  v_status text;
  v_error text;
begin
  if v_user is null or not coalesce(public.is_org_staff(p_org), false) then
    raise exception 'Envoi réservé au bureau de l''entreprise' using errcode = '42501';
  end if;
  if not public.email_configured() then
    raise exception 'L''envoi d''e-mails n''est pas configuré sur ce serveur' using errcode = 'P0001';
  end if;
  if v_to !~ '^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$' then raise exception 'Adresse e-mail invalide' using errcode = '22023'; end if;
  if v_subject = '' or length(v_subject) > 200 then raise exception 'Objet manquant ou trop long' using errcode = '22023'; end if;
  if v_body = '' or length(v_body) > 10000 then raise exception 'Message manquant ou trop long' using errcode = '22023'; end if;
  if p_project is not null and not exists (select 1 from public.projects where id = p_project and org_id = p_org) then
    raise exception 'Chantier inconnu dans cette entreprise' using errcode = '22023';
  end if;
  -- Le bouton du message ne mène que dans l'application.
  if v_url is not null and left(v_url, length(public.app_url('/'))) <> public.app_url('/') then
    raise exception 'Le lien du message doit pointer vers BuildFlow' using errcode = '22023';
  end if;
  if (select count(*) from public.email_outbox where org_id = p_org and created_at > now() - interval '24 hours') >= 300 then
    raise exception 'Plafond d''envoi atteint pour aujourd''hui (300 e-mails par entreprise)' using errcode = 'P0001';
  end if;
  if (select count(*) from public.email_outbox where created_by = v_user and created_at > now() - interval '1 hour') >= 60 then
    raise exception 'Plafond d''envoi atteint pour cette heure (60 e-mails par personne)' using errcode = 'P0001';
  end if;
  select email into v_reply from auth.users where id = v_user;
  insert into public.email_outbox (org_id, project_id, kind, to_email, to_name, subject, body, action_url, action_label, reply_to, created_by)
  values (p_org, p_project, left(coalesce(nullif(trim(p_kind), ''), 'message'), 40), v_to, left(trim(coalesce(p_to_name, '')), 120), v_subject, v_body, v_url,
          nullif(left(trim(coalesce(p_action_label, '')), 60), ''), v_reply, v_user)
  returning id into v_id;
  v_status := public.bf_email_deliver(v_id);
  select error into v_error from public.email_outbox where id = v_id;
  return jsonb_build_object('id', v_id, 'status', v_status, 'error', v_error);
end $$;
comment on function public.send_email(uuid, text, text, text, uuid, text, text, text, text) is 'Envoie un e-mail au nom de l''entreprise (bureau seulement). Rend { id, status, error }.';

-- Une notification interne part aussi par e-mail, si l'envoi est configuré. Ne fait jamais échouer l'appelant.
create or replace function public.bf_notify(p_org uuid, p_project uuid, p_user uuid, p_kind text, p_title text, p_body text, p_href text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_email text;
  v_id uuid;
  v_href text := nullif(trim(coalesce(p_href, '')), '');
begin
  if p_user is null then return; end if;
  insert into public.notifications (org_id, project_id, user_id, kind, title, body, href)
  values (p_org, p_project, p_user, coalesce(p_kind, 'info'), p_title, coalesce(p_body, ''), coalesce(p_href, ''));
  begin
    if p_org is null or not public.email_configured() then return; end if;
    select email into v_email from auth.users where id = p_user and email_confirmed_at is not null and banned_until is null and deleted_at is null;
    if v_email is null or coalesce(trim(p_title), '') = '' then return; end if;
    if v_href is not null and left(v_href, 1) = '/' then v_href := public.app_url(v_href); end if;
    if v_href is not null and left(v_href, length(public.app_url('/'))) <> public.app_url('/') then v_href := null; end if;
    insert into public.email_outbox (org_id, project_id, kind, to_email, subject, body, action_url, action_label, created_by)
    values (p_org, p_project, 'notification', lower(v_email), left(regexp_replace(p_title, '[\r\n\t]+', ' ', 'g'), 200),
            coalesce(nullif(trim(p_body), ''), p_title), v_href, 'Ouvrir dans BuildFlow', auth.uid())
    returning id into v_id;
    perform public.bf_email_deliver(v_id);
  exception when others then
    null;
  end;
end $$;
comment on function public.bf_notify(uuid, uuid, uuid, text, text, text, text) is '[interne] Écrit une notification pour un utilisateur et la lui envoie par e-mail. Réservé aux fonctions qui ont vérifié l''appelant.';

revoke all on function public.bf_email_key() from public, anon, authenticated;
revoke all on function public.bf_email_deliver(uuid) from public, anon, authenticated;
revoke all on function public.bf_notify(uuid, uuid, uuid, text, text, text, text) from public, anon, authenticated;
revoke all on function public.send_email(uuid, text, text, text, uuid, text, text, text, text) from public, anon;
