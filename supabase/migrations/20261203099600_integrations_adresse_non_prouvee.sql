-- Un compte créé par un lien d'invitation a une adresse que personne n'a prouvée : le lien est remis de la main à la
-- main, aucun e-mail n'est envoyé à l'adresse. Or Overlane apparie les espaces Loge et les entreprises BuildFlow par
-- l'adresse du dirigeant (pont works-link-sync). Sans marque, l'administrateur d'une entreprise pourrait inviter
-- l'adresse d'un tiers, accepter le lien lui-même et recevoir les biens et les demandes de travaux de ce tiers.
-- La marque est posée dans les métadonnées d'application du compte, que son titulaire ne peut pas modifier
-- (contrairement aux métadonnées d'utilisateur). Overlane ignore les comptes marqués.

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
    '{"provider":"email","providers":["email"],"email_unverified":true}'::jsonb, jsonb_build_object('full_name', coalesce(p_full_name, ''), 'invited', true),
    now(), now(), '', '', '', '');
  insert into auth.identities (id, provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), v_user, v_user,
    jsonb_build_object('sub', v_user, 'email', p_email, 'email_verified', true, 'phone_verified', false),
    'email', now(), now(), now());
  insert into public.profiles (id, email, full_name) values (v_user, p_email, coalesce(p_full_name, ''))
  on conflict (id) do update set full_name = case when public.profiles.full_name = '' then excluded.full_name else public.profiles.full_name end;
  return v_user;
end $$;
comment on function public.bf_create_account(text, text, text) is '[interne] Crée un compte confirmé pour une adresse fixée par une invitation, marqué « adresse non prouvée » (app_metadata.email_unverified). Réservé à token_accept_invitation.';
revoke all on function public.bf_create_account(text, text, text) from public, anon, authenticated;

-- Comptes déjà créés par une invitation : même marque.
update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"email_unverified":true}'::jsonb
where raw_user_meta_data ->> 'invited' = 'true'
  and coalesce(raw_app_meta_data ->> 'email_unverified', '') <> 'true';
