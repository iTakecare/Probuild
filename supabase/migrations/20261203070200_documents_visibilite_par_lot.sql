-- =============================================================================
-- BuildFlow v2 — module Documents : un document rattaché à un lot et ouvert aux « sous-traitants »
-- n'est montré qu'aux exécutants de CE lot (même règle que portal_plans). Constaté par essai :
-- l'électricien lisait le cahier des charges du lot sanitaire. Rejouable (mêmes colonnes).
-- =============================================================================
create or replace view public.portal_documents with (security_barrier = true) as
select d.id, d.project_id, d.lot_id, d.item_id, d.category, d.title, d.comment, d.file_path, d.mime_type, d.size_bytes,
       d.taken_at, d.room, d.ref_type, d.ref_id, d.created_at
from public.documents d
where d.project_id is not null and (
      (public.my_project_role(d.project_id) = any (d.visible_to)
       and (public.my_project_role(d.project_id) not in ('subcontractor', 'engineer', 'coordinator', 'peb_certifier', 'surveyor')
            or d.lot_id is null or d.lot_id in (select public.my_lot_ids(d.project_id))))
   or (public.my_project_role(d.project_id) = 'client' and d.client_visible)
   or (d.uploaded_by = auth.uid())
   or (d.lot_id in (select public.my_lot_ids(d.project_id)) and d.category in ('plan', 'spec', 'photo')));

notify pgrst, 'reload schema';
