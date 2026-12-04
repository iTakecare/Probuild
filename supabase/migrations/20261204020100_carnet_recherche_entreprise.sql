-- =============================================================================
-- BuildFlow v2 — CARNET : retrouver une entreprise par son numéro de TVA (§ 4.2)
--   On encode le numéro, BuildFlow propose le nom, l'adresse, le téléphone et l'e-mail officiels.
--   Deux sources publiques, interrogées par la base (extension http, comme pour les e-mails et Peppol) :
--     - numéro belge : la fiche publique de la Banque-Carrefour des Entreprises (BCE, kbopub.economie.fgov.be),
--       qui connaît toutes les entreprises, assujetties ou non à la TVA, et dit si elles sont actives ;
--     - autre pays de l'Union, ou BCE injoignable : le service de validation TVA de la Commission européenne (VIES).
--   La fonction rend le texte de la fiche, coupé avant la liste des dirigeants ; l'écran en tire les champs
--   (src/lib/companyLookup.ts, essayé hors base).
--   1. company_directory_cache : dernier résultat par numéro, pour ne pas réinterroger ces services à chaque écran
--   2. company_lookup          : la recherche, pour le personnel de bureau d'une entreprise
-- Rien d'existant n'est modifié. Rejouable.
-- =============================================================================

create extension if not exists http with schema extensions;

create table if not exists public.company_directory_cache (
  vat        text primary key,
  payload    jsonb not null,
  fetched_at timestamptz not null default now()
);
-- Lue et écrite seulement par company_lookup : RLS sans policy.
alter table public.company_directory_cache enable row level security;
comment on table public.company_directory_cache is 'Dernière réponse des registres publics (BCE, VIES) pour un numéro de TVA. Table interne à company_lookup.';

create or replace function public.company_lookup(p_org uuid, p_vat text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare
  v      text := upper(regexp_replace(coalesce(p_vat, ''), '[^A-Za-z0-9]', '', 'g'));
  v_cc   text;
  v_num  text;
  c      public.company_directory_cache;
  v_code int;
  v_body text;
  v_text text;
  v_json jsonb;
  v_out  jsonb;
  v_kbo  text := 'error';
  i      int;
  j      int;
begin
  if not public.is_org_staff(p_org) then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  -- Un numéro sans préfixe de pays est belge.
  if v ~ '^[0-9]{9,10}$' then v := 'BE' || lpad(v, 10, '0'); end if;
  if v !~ '^[A-Z]{2}[0-9A-Z]{4,14}$' then
    return jsonb_build_object('status', 'invalid', 'vat', v);
  end if;
  v_cc := left(v, 2);
  v_num := substr(v, 3);
  if v_cc = 'BE' then
    if v_num ~ '^[0-9]{9}$' then v_num := '0' || v_num; v := 'BE' || v_num; end if;
    -- Numéro d'entreprise : 10 chiffres, les deux derniers valent 97 − (les huit premiers modulo 97).
    if v_num !~ '^[01][0-9]{9}$' or 97 - (left(v_num, 8)::bigint % 97) <> right(v_num, 2)::int then
      return jsonb_build_object('status', 'invalid', 'vat', v);
    end if;
  end if;

  select * into c from public.company_directory_cache where vat = v;
  if found and (c.fetched_at > now() - (case c.payload ->> 'status' when 'found' then interval '7 days' else interval '1 hour' end)) then
    return c.payload;
  end if;

  -- 1. Belgique : fiche publique de la BCE, en français.
  if v_cc = 'BE' then
    begin
      perform extensions.http_set_curlopt('CURLOPT_TIMEOUT_MS', '4000');
      select h.status, h.content into v_code, v_body
      from extensions.http(('GET', 'https://kbopub.economie.fgov.be/kbopub/toonondernemingps.html?lang=fr&ondernemingsnummer=' || v_num,
                            array[extensions.http_header('Accept', 'text/html'), extensions.http_header('Accept-Language', 'fr-BE,fr;q=0.9')], null, null)::extensions.http_request) h;
      if v_code = 200 then
        -- Le texte seul, une barre verticale entre deux cellules.
        v_text := regexp_replace(coalesce(v_body, ''), '<script.*?</script>', '', 'gi');
        v_text := regexp_replace(v_text, '<[^>]+>', '|', 'g');
        v_text := regexp_replace(v_text, '\s+', ' ', 'g');
        v_text := regexp_replace(v_text, '(\| ?)+', '|', 'g');
        i := position('Statut:' in v_text);
        if i > 0 then
          -- On s'arrête avant les fonctions (noms des dirigeants), dont le carnet n'a pas besoin.
          j := position('|Fonctions|' in substr(v_text, i));
          if j = 0 then
            j := position('Type d''entit' in substr(v_text, i));
            j := case when j > 0 then j + 300 else 2500 end;
          end if;
          v_text := substr(v_text, i, least(j, 5000));
          v_kbo := 'found';
        elsif v_text ~ 'Pas de donn\S+ d.entit\S+ trouv' then
          v_kbo := 'absent';
        end if;
      end if;
    exception when others then
      v_kbo := 'error';
    end;
    if v_kbo = 'found' then
      v_out := jsonb_build_object('status', 'found', 'source', 'kbo', 'vat', v, 'text', v_text);
    elsif v_kbo = 'absent' then
      v_out := jsonb_build_object('status', 'not_found', 'source', 'kbo', 'vat', v);
    end if;
  end if;

  -- 2. Autre pays de l'Union, ou BCE injoignable : validation TVA européenne.
  if v_out is null then
    begin
      -- Après la BCE il reste peu de temps avant la limite d'une requête ; seul, VIES en a davantage (il est parfois lent).
      perform extensions.http_set_curlopt('CURLOPT_TIMEOUT_MS', case when v_cc = 'BE' then '3000' else '6500' end);
      select h.status, h.content into v_code, v_body
      from extensions.http(('GET', 'https://ec.europa.eu/taxation_customs/vies/rest-api/ms/' || v_cc || '/vat/' || v_num, null, null, null)::extensions.http_request) h;
      if v_code = 200 and left(ltrim(coalesce(v_body, '')), 1) = '{' then
        v_json := v_body::jsonb;
        if (v_json ->> 'isValid') = 'true' then
          v_out := jsonb_build_object('status', 'found', 'source', 'vies', 'vat', v,
                                      'name', nullif(btrim(coalesce(v_json ->> 'name', '')), '---'), 'address', nullif(btrim(coalesce(v_json ->> 'address', '')), '---'));
        elsif (v_json ->> 'userError') = 'INVALID' and v_cc <> 'BE' then
          -- En Belgique, une entreprise peut exister sans être assujettie : seule la BCE permet de dire « inconnue ».
          v_out := jsonb_build_object('status', 'not_found', 'source', 'vies', 'vat', v);
        end if;
      end if;
    exception when others then
      v_out := null;
    end;
  end if;

  if v_out is null then
    return jsonb_build_object('status', 'unknown', 'vat', v);
  end if;
  insert into public.company_directory_cache as k (vat, payload, fetched_at) values (v, v_out, now())
  on conflict (vat) do update set payload = excluded.payload, fetched_at = excluded.fetched_at;
  return v_out;
end $$;
comment on function public.company_lookup(uuid, text) is 'Retrouve une entreprise par son numéro de TVA dans les registres publics (BCE pour la Belgique, VIES pour l''Union). Réservé au personnel de bureau de l''entreprise. status : found (source kbo avec text, ou vies avec name et address), not_found, unknown (registres injoignables), invalid.';

revoke all on function public.company_lookup(uuid, text) from public, anon;
grant execute on function public.company_lookup(uuid, text) to authenticated, service_role;
