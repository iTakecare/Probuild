-- Attribution d'une consultation : « permission denied for function bf_award_team_sync ».
-- tender_award et tender_unaward tournent avec les droits de l'appelant ; la fonction qui tient l'équipe du chantier
-- doit donc lui rester ouverte. Son commentaire commençait par « [interne] » : l'installation (setup.sh, étape 4b)
-- retire alors le droit d'exécution aux comptes connectés. Elle vérifie elle-même le droit d'attribuer et
-- l'appartenance du sous-traitant à l'entreprise : elle peut être appelée par un compte connecté.
comment on function public.bf_award_team_sync(uuid, uuid, boolean) is 'Équipe du chantier tenue par l''attribution : inscrit le sous-traitant retenu (lot attribué), ou l''en retire quand l''attribution est annulée. Appelée par tender_award et tender_unaward ; vérifie le droit d''attribuer.';
revoke all on function public.bf_award_team_sync(uuid, uuid, boolean) from public, anon;
grant execute on function public.bf_award_team_sync(uuid, uuid, boolean) to authenticated;
