-- Assistant vocal : un message dicté est transcrit sur le serveur (Whisper auto-hébergé), mis au propre par la
-- passerelle IA du studio, et l'enregistrement original est gardé avec sa transcription brute.
-- Premier usage : la présentation des travaux d'un appel d'offres. Le même enregistrement servira à la dictée des devis.
-- Le fichier audio est dans le bucket « chantiers », dossier « voix » : <org_id>/<project_id>/voix/<fichier>
-- (lisible par le personnel de l'entreprise seulement : aucune vue du portail ne le montre).

create table if not exists public.voice_notes (
  id               uuid primary key default gen_random_uuid(),
  org_id           uuid not null references public.organizations(id) on delete cascade,
  project_id       uuid not null references public.projects(id) on delete cascade,
  context          text not null default 'tender_presentation',  -- à quoi sert le message
  tender_id        uuid references public.tenders(id) on delete set null,
  file_path        text not null,                                 -- chemin dans le bucket « chantiers »
  mime_type        text not null default '',
  file_size        integer not null default 0,
  duration_seconds numeric,
  transcript       text not null default '',                      -- transcription brute, mot pour mot
  text             text not null default '',                      -- texte mis au propre (ou la transcription, à défaut)
  status           text not null default 'pending' check (status in ('pending', 'done', 'raw', 'empty', 'failed')),
  error            text not null default '',
  created_by       uuid default auth.uid(),
  created_at       timestamptz not null default now()
);
comment on table public.voice_notes is 'Messages dictés : enregistrement original (bucket « chantiers », dossier voix), transcription brute et texte mis au propre.';
comment on column public.voice_notes.status is 'pending : en cours ; done : mis au propre par l''assistant ; raw : transcription seule ; empty : rien d''audible ; failed : transcription impossible.';

select public.bf_project_table('voice_notes', 'is_org_staff', 'is_org_staff');
create index if not exists voice_notes_tender_idx on public.voice_notes (tender_id) where tender_id is not null;
