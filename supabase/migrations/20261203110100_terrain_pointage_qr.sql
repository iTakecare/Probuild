-- =============================================================================
-- BuildFlow v2 — pointage par QR code du chantier (§ 5.5), utilisable hors connexion.
--
-- Un QR code par chantier, affiché sur place. Il porte un lien à jeton (access_tokens, usage « attendance ») :
-- le scanner ouvre la page de pointage. Une personne connectée (équipe, ouvrier, intervenant du chantier) pointe
-- sous son compte ; une personne sans compte donne son nom, et l'appareil est reconnu au scan suivant.
--
-- Rejouable : chaque geste porte un identifiant créé sur l'appareil (client_ref pour l'arrivée, checkout_ref pour
-- le départ). Un pointage saisi sans réseau est envoyé plus tard avec son heure d'origine ; le rejouer deux fois
-- ne crée jamais deux lignes.
--
-- Additif : nouvelles colonnes (toutes facultatives) sur attendance, nouvelles fonctions. Rien n'est modifié ni retiré.
-- =============================================================================

alter table public.attendance add column if not exists client_ref     uuid;
alter table public.attendance add column if not exists checkout_ref   uuid;
-- Appareil d'une personne sans compte : sert à retrouver son arrivée au moment du départ.
alter table public.attendance add column if not exists device_id      text;
-- Entreprise donnée par la personne quand elle n'est pas une fiche du carnet.
alter table public.attendance add column if not exists company_name   text not null default '';
-- Géolocalisation en contrôle (facultative) : distance au chantier, en mètres, à l'arrivée et au départ.
alter table public.attendance add column if not exists distance_m     integer;
alter table public.attendance add column if not exists out_distance_m integer;
-- Vrai quand l'heure vient de l'appareil et a été transmise plus tard (saisie sans réseau).
alter table public.attendance add column if not exists offline        boolean not null default false;

create unique index if not exists attendance_client_ref_key on public.attendance(client_ref) where client_ref is not null;
create unique index if not exists attendance_checkout_ref_key on public.attendance(checkout_ref) where checkout_ref is not null;
create index if not exists attendance_open_idx on public.attendance(project_id, check_in) where check_out is null;

comment on column public.attendance.client_ref is 'Identifiant du geste d''arrivée, créé sur l''appareil : rejouer le même pointage ne crée pas de doublon.';
comment on column public.attendance.checkout_ref is 'Identifiant du geste de départ, créé sur l''appareil.';
comment on column public.projects.attendance_code is 'Jeton du QR code de pointage affiché sur le chantier (lien /pointage/<jeton>). Gardé en clair pour pouvoir réimprimer l''affiche : il n''ouvre que le pointage, et il est de toute façon affiché sur place. Lisible du personnel de bureau seulement (RLS de projects).';

-- -----------------------------------------------------------------------------
-- Trace d'audit des corrections du bureau.
-- Le pointage d'une personne pour elle-même (QR, lien) n'est pas une correction : il n'encombre pas le journal.
-- -----------------------------------------------------------------------------
create or replace function public.attendance_audit_correction()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_row jsonb := to_jsonb(coalesce(new, old));
begin
  if auth.uid() is null or (v_row->>'user_id') = auth.uid()::text then
    return coalesce(new, old);
  end if;
  if tg_op = 'DELETE' and not exists (select 1 from public.organizations o where o.id = (v_row->>'org_id')::uuid) then
    return old;
  end if;
  insert into public.audit_log (org_id, project_id, actor_id, actor_kind, action, target_type, target_id, before, after)
  values ((v_row->>'org_id')::uuid, (v_row->>'project_id')::uuid, auth.uid(), 'user', lower(tg_op), 'attendance', (v_row->>'id')::uuid,
          case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end,
          case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end);
  return coalesce(new, old);
end $$;
comment on function public.attendance_audit_correction() is '[interne] Trigger : journalise toute présence ajoutée, corrigée ou supprimée par quelqu''un d''autre que la personne concernée.';

drop trigger if exists attendance_audit on public.attendance;
create trigger attendance_audit after insert or update or delete on public.attendance
  for each row execute function public.attendance_audit_correction();

-- -----------------------------------------------------------------------------
-- QR code du chantier : rend le jeton à mettre dans le lien, le crée au besoin.
-- p_renew = true : l'ancienne affiche cesse de fonctionner (jeton révoqué), une nouvelle est à imprimer.
-- -----------------------------------------------------------------------------
create or replace function public.attendance_qr_code(p_project uuid, p_renew boolean default false)
returns text language plpgsql security definer set search_path = public, extensions as $$
declare
  v_org  uuid;
  v_code text;
begin
  select org_id, attendance_code into v_org, v_code from public.projects where id = p_project;
  if v_org is null or not coalesce(public.can_edit_org(v_org), false) then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  if not coalesce(p_renew, false) and v_code is not null then
    -- L'affiche en place reste valable tant que le chantier vit : chaque réimpression repousse l'échéance.
    update public.access_tokens set expires_at = now() + interval '3 years'
    where token_hash = encode(digest(v_code, 'sha256'), 'hex') and purpose = 'attendance' and project_id = p_project and revoked_at is null;
    if found then
      return v_code;
    end if;
  end if;
  update public.access_tokens set revoked_at = now() where project_id = p_project and purpose = 'attendance' and revoked_at is null;
  v_code := public.create_access_token(v_org, 'attendance', p_project, 'project', p_project, null, null, 1095);
  update public.projects set attendance_code = v_code where id = p_project;
  return v_code;
end $$;
comment on function public.attendance_qr_code(uuid, boolean) is 'Jeton du QR code de pointage d''un chantier (personnel qui écrit dans le chantier). Le crée au besoin ; p_renew révoque l''affiche en place.';

-- -----------------------------------------------------------------------------
-- Qui pointe : le compte connecté s'il a un lien avec le chantier, sinon personne (o_user nul → invité).
-- -----------------------------------------------------------------------------
create or replace function public.bf_attendance_who(p_project uuid, out o_user uuid, out o_name text, out o_partner uuid, out o_company text, out o_cost numeric, out o_kind text)
language plpgsql stable security definer set search_path = public as $$
declare
  v_org  uuid;
  v_role public.org_role;
  v_m    public.project_members;
begin
  o_kind := 'guest';
  o_company := '';
  if auth.uid() is null then
    return;
  end if;
  select org_id into v_org from public.projects where id = p_project;
  select m.role, m.hourly_cost into v_role, o_cost
  from public.memberships m where m.user_id = auth.uid() and m.org_id = v_org and m.active limit 1;
  if v_role is not null and v_role <> 'overlane' then
    o_kind := 'team';
  else
    o_cost := null;
    select * into v_m from public.my_project_memberships(p_project) limit 1;
    if v_m.id is null then
      return;
    end if;
    o_kind := 'member';
    o_partner := v_m.partner_id;
    o_company := coalesce((select pa.name from public.partners pa where pa.id = v_m.partner_id),
                          (select o.name from public.organizations o where o.id = v_m.member_org_id), '');
  end if;
  o_user := auth.uid();
  select coalesce(nullif(pr.full_name, ''), nullif(v_m.display_name, ''), nullif(pr.email, ''), 'Compte sans nom') into o_name
  from public.profiles pr where pr.id = auth.uid();
  o_name := coalesce(o_name, nullif(v_m.display_name, ''), 'Compte sans nom');
end $$;
comment on function public.bf_attendance_who(uuid) is '[interne] Identité de pointage du compte courant sur un chantier (équipe, intervenant) ou invité.';

create or replace function public.bf_distance_m(p_lat1 numeric, p_lon1 numeric, p_lat2 numeric, p_lon2 numeric)
returns integer language sql immutable as $$
  select case when p_lat1 is null or p_lon1 is null or p_lat2 is null or p_lon2 is null then null
    else round(2 * 6371000 * asin(least(1, sqrt(
           power(sin(radians((p_lat2 - p_lat1)::float8) / 2), 2)
           + cos(radians(p_lat1::float8)) * cos(radians(p_lat2::float8)) * power(sin(radians((p_lon2 - p_lon1)::float8) / 2), 2)))))::integer end;
$$;
comment on function public.bf_distance_m(numeric, numeric, numeric, numeric) is '[interne] Distance à vol d''oiseau entre deux positions, en mètres.';

-- -----------------------------------------------------------------------------
-- Page de pointage : ce que le QR ouvre, qui est reconnu, et l'arrivée en cours de cette personne ou de cet appareil.
-- -----------------------------------------------------------------------------
create or replace function public.token_attendance_info(p_token text, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v        public.access_tokens;
  v_p      public.projects;
  w        record;
  v_open   public.attendance;
  v_device text := nullif(left(trim(coalesce(p_device, '')), 64), '');
begin
  v := public.resolve_access_token(p_token, 'attendance');
  select * into v_p from public.projects where id = v.project_id;
  if v_p.id is null then
    raise exception 'Lien invalide ou expiré' using errcode = '28000';
  end if;
  select * into w from public.bf_attendance_who(v_p.id);
  select a.* into v_open from public.attendance a
  where a.project_id = v_p.id and a.check_out is null and a.check_in > now() - interval '16 hours'
    and ((w.o_user is not null and a.user_id = w.o_user) or (w.o_user is null and a.user_id is null and v_device is not null and a.device_id = v_device))
  order by a.check_in desc limit 1;
  return jsonb_build_object(
    'project', jsonb_build_object('id', v_p.id, 'name', v_p.name, 'city', v_p.city, 'address', v_p.address),
    'organization', (select jsonb_build_object('name', o.name) from public.organizations o where o.id = v_p.org_id),
    'me', case when w.o_user is not null then jsonb_build_object('name', w.o_name, 'company', w.o_company, 'kind', w.o_kind) end,
    'open', case when v_open.id is not null then jsonb_build_object('id', v_open.id, 'check_in', v_open.check_in, 'worker_name', v_open.worker_name, 'company_name', v_open.company_name) end,
    'has_position', v_p.latitude is not null and v_p.longitude is not null,
    'closed', v_p.status in ('closed', 'cancelled'),
    'server_time', now());
end $$;
comment on function public.token_attendance_info(text, text) is 'Lien de pointage : chantier, personne reconnue et arrivée en cours.';

-- -----------------------------------------------------------------------------
-- Pointer une arrivée ('in') ou un départ ('out'). p_at : heure de l'appareil (pointage saisi sans réseau),
-- jamais dans le futur, 14 jours au plus dans le passé. p_client_id : identifiant du geste, qui rend l'appel rejouable.
-- -----------------------------------------------------------------------------
create or replace function public.token_attendance_punch(
  p_token text, p_action text, p_client_id uuid, p_at timestamptz default null, p_device text default null,
  p_worker_name text default null, p_company text default null, p_latitude numeric default null, p_longitude numeric default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v         public.access_tokens;
  v_p       public.projects;
  w         record;
  v_now     timestamptz := now();
  v_at      timestamptz;
  v_row     public.attendance;
  v_name    text;
  v_company text;
  v_device  text := nullif(left(trim(coalesce(p_device, '')), 64), '');
  v_lat     numeric;
  v_lon     numeric;
  v_dist    integer;
  v_already boolean := false;
  v_late    boolean;
begin
  if p_action is null or p_action not in ('in', 'out') or p_client_id is null then
    raise exception 'Demande de pointage incomplète' using errcode = '22023';
  end if;
  v := public.resolve_access_token(p_token, 'attendance');
  select * into v_p from public.projects where id = v.project_id;
  if v_p.id is null then
    raise exception 'Lien invalide ou expiré' using errcode = '28000';
  end if;
  if v_p.status in ('closed', 'cancelled') then
    raise exception 'Ce chantier est clôturé : le pointage est fermé' using errcode = '22023';
  end if;

  v_at := least(coalesce(p_at, v_now), v_now);
  if v_at < v_now - interval '14 days' then
    raise exception 'Pointage trop ancien pour être enregistré : signalez-le au bureau' using errcode = '22008';
  end if;
  v_late := v_at < v_now - interval '5 minutes';

  select * into w from public.bf_attendance_who(v_p.id);
  if w.o_user is null then
    v_name := left(trim(coalesce(p_worker_name, '')), 80);
    v_company := left(trim(coalesce(p_company, '')), 80);
    if v_name = '' then
      raise exception 'Indiquez votre nom pour pointer' using errcode = '22023';
    end if;
    if v_device is null or length(v_device) < 8 then
      raise exception 'Appareil non reconnu : rechargez la page de pointage' using errcode = '22023';
    end if;
  else
    v_name := w.o_name;
    v_company := coalesce(w.o_company, '');
  end if;

  if p_latitude between -90 and 90 and p_longitude between -180 and 180 then
    v_lat := round(p_latitude, 6);
    v_lon := round(p_longitude, 6);
    v_dist := public.bf_distance_m(v_p.latitude, v_p.longitude, v_lat, v_lon);
  end if;

  if p_action = 'in' then
    select * into v_row from public.attendance where project_id = v_p.id and client_ref = p_client_id;
    if v_row.id is null then
      -- Déjà sur place (deux scans de suite) : on rend l'arrivée en cours, sans doublon.
      select a.* into v_row from public.attendance a
      where a.project_id = v_p.id and a.check_out is null
        and ((w.o_user is not null and a.user_id = w.o_user) or (w.o_user is null and a.user_id is null and a.device_id = v_device))
        and a.check_in > v_at - interval '16 hours' and a.check_in <= v_at + interval '1 minute'
      order by a.check_in desc limit 1;
      if v_row.id is not null then
        v_already := true;
      else
        begin
          insert into public.attendance (project_id, org_id, user_id, partner_id, worker_name, company_name, check_in, method,
                                         latitude, longitude, distance_m, hourly_cost, offline, client_ref, device_id)
          values (v_p.id, v_p.org_id, w.o_user, w.o_partner, v_name, v_company, v_at, 'qr',
                  v_lat, v_lon, v_dist, w.o_cost, v_late, p_client_id, case when w.o_user is null then v_device end)
          returning * into v_row;
        exception when unique_violation then
          select * into v_row from public.attendance where project_id = v_p.id and client_ref = p_client_id;
          if v_row.id is null then
            raise exception 'Pointage déjà enregistré ailleurs' using errcode = '22023';
          end if;
        end;
      end if;
    end if;
  else
    select * into v_row from public.attendance where project_id = v_p.id and checkout_ref = p_client_id;
    if v_row.id is null then
      select a.* into v_row from public.attendance a
      where a.project_id = v_p.id and a.check_out is null
        and ((w.o_user is not null and a.user_id = w.o_user) or (w.o_user is null and a.user_id is null and a.device_id = v_device))
        and a.check_in <= v_at + interval '1 minute' and a.check_in > v_at - interval '24 hours'
      order by a.check_in desc limit 1
      for update;
      if v_row.id is null then
        raise exception 'Aucune arrivée à clôturer : pointez d''abord votre arrivée' using errcode = 'P0002';
      end if;
      update public.attendance
      set check_out = greatest(v_at, check_in), checkout_ref = p_client_id, out_distance_m = v_dist, offline = offline or v_late
      where id = v_row.id
      returning * into v_row;
    end if;
  end if;

  return jsonb_build_object('id', v_row.id, 'action', p_action, 'check_in', v_row.check_in, 'check_out', v_row.check_out,
                            'worker_name', v_row.worker_name, 'already', v_already, 'server_time', v_now);
end $$;
comment on function public.token_attendance_punch(text, text, uuid, timestamptz, text, text, text, numeric, numeric) is 'Lien de pointage : arrivée ou départ, rejouable (p_client_id), avec l''heure de l''appareil pour un pointage saisi sans réseau.';

-- Les fonctions internes ne sont jamais appelées par l'API.
revoke execute on function public.attendance_audit_correction() from public, anon, authenticated;
revoke execute on function public.bf_attendance_who(uuid) from public, anon, authenticated;
revoke execute on function public.bf_distance_m(numeric, numeric, numeric, numeric) from public, anon, authenticated;
-- Le QR se demande connecté ; la page de pointage s'ouvre avec ou sans compte.
revoke execute on function public.attendance_qr_code(uuid, boolean) from public, anon;
grant execute on function public.attendance_qr_code(uuid, boolean) to authenticated;
grant execute on function public.token_attendance_info(text, text) to anon, authenticated;
grant execute on function public.token_attendance_punch(text, text, uuid, timestamptz, text, text, text, numeric, numeric) to anon, authenticated;
