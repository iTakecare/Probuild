-- =============================================================================
-- BuildFlow v2 — FINANCES : le client est-il inscrit sur le réseau Peppol ? (§ 8.5)
--   Avant d'envoyer une facture électronique, on veut savoir si le destinataire peut la recevoir.
--   Le réseau le publie lui-même, en deux temps :
--     1. son annuaire technique (SML) : un enregistrement DNS « NAPTR » au nom
--        base32(sha256(identifiant en minuscules)).iso6523-actorid-upis.<zone du réseau>
--        donne l'adresse de l'annuaire du point d'accès du destinataire (SMP) ; pas d'enregistrement = pas inscrit ;
--     2. cet annuaire (SMP) liste les documents que le destinataire accepte : on y cherche la facture
--        Peppol BIS Billing 3.0.
--   BuildFlow n'a pas de fonctions serveur : c'est la base qui interroge (extension http, déjà utilisée pour les
--   e-mails). Le DNS se lit par un résolveur DNS-sur-HTTPS public ; seul le condensat de l'identifiant y passe.
--   1. bf_base32               : encodage base32 (RFC 4648), absent de PostgreSQL
--   2. peppol_directory_checks : dernier résultat par identifiant, pour ne pas réinterroger le réseau à chaque écran
--   3. peppol_lookup           : la vérification, pour le personnel de bureau d'une entreprise
-- Rien d'existant n'est modifié. Rejouable.
-- =============================================================================

create extension if not exists http with schema extensions;

-- -----------------------------------------------------------------------------
-- 1. Base32 (RFC 4648, majuscules, sans remplissage)
-- -----------------------------------------------------------------------------
create or replace function public.bf_base32(p bytea)
returns text language plpgsql immutable set search_path = public as $$
declare
  alphabet constant text := 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  bits text := '';
  res  text := '';
  i    int;
begin
  if p is null then return null; end if;
  for i in 0 .. length(p) - 1 loop
    bits := bits || (get_byte(p, i)::bit(8))::text;
  end loop;
  if length(bits) % 5 <> 0 then bits := bits || repeat('0', 5 - length(bits) % 5); end if;
  for i in 0 .. length(bits) / 5 - 1 loop
    res := res || substr(alphabet, (substr(bits, i * 5 + 1, 5)::bit(5))::int + 1, 1);
  end loop;
  return res;
end $$;
comment on function public.bf_base32(bytea) is '[interne] Encodage base32 (RFC 4648) sans remplissage, pour le nom DNS d''un participant Peppol.';

-- -----------------------------------------------------------------------------
-- 2. Dernier résultat connu par identifiant (aucune donnée d'entreprise : l'annuaire Peppol est public)
-- -----------------------------------------------------------------------------
create table if not exists public.peppol_directory_checks (
  participant text primary key,
  status      text not null check (status in ('registered', 'not_found', 'unknown')),
  -- vrai : accepte la facture Peppol BIS Billing 3.0 ; faux : inscrit sans ce document ; null : liste illisible
  invoices    boolean,
  smp_host    text,
  checked_at  timestamptz not null default now()
);
-- Lue et écrite seulement par peppol_lookup : RLS sans policy.
alter table public.peppol_directory_checks enable row level security;
comment on table public.peppol_directory_checks is 'Dernière vérification d''un identifiant sur le réseau Peppol (annuaire public). Table interne à peppol_lookup.';

-- -----------------------------------------------------------------------------
-- 3. La vérification
-- -----------------------------------------------------------------------------
create or replace function public.peppol_lookup(p_org uuid, p_participant text, p_refresh boolean default false)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare
  v       text := lower(regexp_replace(btrim(coalesce(p_participant, '')), '^iso6523-actorid-upis::', '', 'i'));
  c       public.peppol_directory_checks;
  v_name  text;
  v_dns   jsonb;
  v_code  int;
  v_body  text;
  v_data  text;
  v_smp   text;
  v_state text := 'unknown';
  v_inv   boolean;
  v_host  text;
  r       text;
begin
  if not public.is_org_staff(p_org) then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  if v !~ '^[0-9]{4}:[a-z0-9._~-]{1,50}$' then
    return jsonb_build_object('status', 'invalid', 'participant', v);
  end if;

  -- Résultat récent : un inscrit le reste (un jour), un absent peut s'inscrire dans l'heure, un échec se retente vite.
  select * into c from public.peppol_directory_checks where participant = v;
  if found and (
       (not p_refresh and c.checked_at > now() - case c.status when 'registered' then interval '24 hours' when 'not_found' then interval '1 hour' else interval '2 minutes' end)
    or (p_refresh and c.checked_at > now() - interval '20 seconds')
  ) then
    return jsonb_build_object('status', c.status, 'invoices', c.invoices, 'smp', c.smp_host, 'checked_at', c.checked_at, 'participant', v);
  end if;

  -- 1. Annuaire technique du réseau : enregistrement NAPTR, lu par DNS-sur-HTTPS (deux résolveurs, l'un après l'autre).
  v_name := public.bf_base32(sha256(convert_to(v, 'UTF8'))) || '.iso6523-actorid-upis.participant.sml.prod.tech.peppol.org';
  foreach r in array array['https://dns.google/resolve?type=NAPTR&name=', 'https://cloudflare-dns.com/dns-query?type=NAPTR&name='] loop
    begin
      perform extensions.http_set_curlopt('CURLOPT_TIMEOUT_MS', '2000');
      select h.status, h.content into v_code, v_body
      from extensions.http(('GET', r || v_name, array[extensions.http_header('Accept', 'application/dns-json')], null, null)::extensions.http_request) h;
      if v_code = 200 and left(ltrim(coalesce(v_body, '')), 1) = '{' then
        v_dns := v_body::jsonb;
        exit when (v_dns ->> 'Status') in ('0', '3');
      end if;
      v_dns := null;
    exception when others then
      v_dns := null;
    end;
  end loop;

  if v_dns is not null then
    select a ->> 'data' into v_data from jsonb_array_elements(coalesce(v_dns -> 'Answer', '[]'::jsonb)) a where (a ->> 'type') = '35' limit 1;
    if v_data is null then
      -- Réponse franche du DNS, sans enregistrement : l'identifiant n'est pas sur le réseau.
      v_state := 'not_found';
    else
      v_state := 'registered';
      v_smp := rtrim(substring(v_data from '!(https?://[^!"\s]+)!'), '/');
      -- N'interroger qu'un hôte public nommé (jamais une adresse IP ni un nom interne au serveur).
      if v_smp ~* '^https?://([a-z0-9-]+\.)+[a-z]{2,}(:[0-9]{2,5})?(/[A-Za-z0-9._~/-]*)?$' then
        v_host := substring(v_smp from '^https?://([^/:]+)');
        begin
          -- 2. Annuaire du point d'accès du destinataire : documents acceptés.
          perform extensions.http_set_curlopt('CURLOPT_TIMEOUT_MS', '3000');
          select h.status, h.content into v_code, v_body
          from extensions.http(('GET', v_smp || '/iso6523-actorid-upis%3A%3A' || replace(v, ':', '%3A'), null, null, null)::extensions.http_request) h;
          if v_code = 200 then
            v_body := regexp_replace(regexp_replace(coalesce(v_body, ''), '%3A', ':', 'gi'), '%23', '#', 'g');
            v_inv := v_body ~* 'Invoice-2::Invoice##[^"<>]*poacc:billing:3\.0';
          elsif v_code = 404 then
            v_inv := false;
          end if;
        exception when others then
          v_inv := null;
        end;
      end if;
    end if;
  end if;

  insert into public.peppol_directory_checks as k (participant, status, invoices, smp_host, checked_at)
  values (v, v_state, v_inv, v_host, now())
  on conflict (participant) do update set status = excluded.status, invoices = excluded.invoices, smp_host = excluded.smp_host, checked_at = excluded.checked_at;

  return jsonb_build_object('status', v_state, 'invoices', v_inv, 'smp', v_host, 'checked_at', now(), 'participant', v);
end $$;
comment on function public.peppol_lookup(uuid, text, boolean) is 'Dit si un identifiant (« 0208:0123456789 ») est inscrit sur le réseau Peppol et s''il y reçoit la facture BIS Billing 3.0. Réservé au personnel de bureau de l''entreprise. status : registered, not_found, unknown (réseau injoignable), invalid.';

revoke all on function public.peppol_lookup(uuid, text, boolean) from public, anon;
grant execute on function public.peppol_lookup(uuid, text, boolean) to authenticated, service_role;
revoke all on function public.bf_base32(bytea) from public, anon, authenticated;
