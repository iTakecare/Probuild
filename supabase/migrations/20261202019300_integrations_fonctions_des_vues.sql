-- =============================================================================
-- BuildFlow v2 — les fonctions appelées par une vue s'exécutent avec les droits de CELUI QUI LIT la vue
-- (seul l'accès aux tables passe par le propriétaire de la vue). Les trois fonctions des vues overlane_* et
-- loge_works ne peuvent donc pas être « [interne] » : la migration précédente les avait fermées et les vues
-- répondaient « permission denied ». Elles restent appelables, et se protègent elles-mêmes par overlane_can_read().
-- =============================================================================
comment on function public.overlane_project_figures(uuid) is 'Chiffres par chantier, pour les vues overlane_* et loge_works. Ne rend rien sans overlane_can_read(p_org).';
comment on function public.overlane_org_kpis(uuid) is 'Indicateurs d''une entreprise, pour la vue overlane_kpis. Ne rend rien sans overlane_can_read(p_org).';
comment on function public.overlane_org_alerts(uuid) is 'Alertes d''une entreprise, pour la vue overlane_alerts. Ne rend rien sans overlane_can_read(p_org).';
grant execute on function public.overlane_project_figures(uuid) to authenticated, service_role;
grant execute on function public.overlane_org_kpis(uuid) to authenticated, service_role;
grant execute on function public.overlane_org_alerts(uuid) to authenticated, service_role;
