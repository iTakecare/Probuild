-- =============================================================================
-- BuildFlow v2 — ENTREPRISE DE DÉMONSTRATION (rejouable : tout est rattaché à des identifiants fixes)
-- « Démo Construct SRL » : deux chantiers, un carnet, une bibliothèque. Aucun compte n'est créé ici :
-- les accès se donnent avec deploy/supabase/create-demo-access.sh.
-- Une seconde entreprise, « Atelier Dubois Électricité », sert à vérifier le cloisonnement
-- et le rôle de sous-traitant sur un chantier.
-- =============================================================================

insert into public.organizations (id, name, slug, short_name, kind, legal_form, vat, address, postal_code, city, phone, email, is_demo)
values
  ('d0000000-0000-4000-8000-000000000001', 'Démo Construct SRL', 'demo', 'Démo Construct', 'general', 'SRL', 'BE0123456749', 'Rue de l''Industrie 12', '6000', 'Charleroi', '+32 71 00 00 00', 'contact@demo-construct.example', true),
  ('d0000000-0000-4000-8000-000000000002', 'Atelier Dubois Électricité', 'demo-dubois', 'Dubois Électricité', 'subcontractor', 'SRL', 'BE0987654389', 'Chaussée de Namur 40', '5000', 'Namur', '+32 81 00 00 00', 'info@dubois-elec.example', true)
on conflict (id) do update set name = excluded.name;

select public.seed_org_defaults('d0000000-0000-4000-8000-000000000001');
select public.seed_org_defaults('d0000000-0000-4000-8000-000000000002');

-- Carnet
insert into public.partners (id, org_id, kind, is_company, name, contact_name, vat, email, phone, city, linked_org_id, is_general)
values
  ('d1000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001', 'client', false, 'M. et Mme Lambert', 'Claire Lambert', '', 'famille.lambert@example.com', '+32 470 00 00 01', 'Gerpinnes', null, false),
  ('d1000000-0000-4000-8000-000000000002', 'd0000000-0000-4000-8000-000000000001', 'client', true, 'Immo Sambre SA', 'Paul Renard', 'BE0456789012', 'paul.renard@immo-sambre.example', '+32 470 00 00 02', 'Charleroi', null, false),
  ('d1000000-0000-4000-8000-000000000003', 'd0000000-0000-4000-8000-000000000001', 'architect', true, 'Atelier d''architecture Moreau', 'Julie Moreau', 'BE0567890123', 'julie@atelier-moreau.example', '+32 470 00 00 03', 'Namur', null, false),
  ('d1000000-0000-4000-8000-000000000004', 'd0000000-0000-4000-8000-000000000001', 'subcontractor', true, 'Atelier Dubois Électricité', 'Marc Dubois', 'BE0987654389', 'info@dubois-elec.example', '+32 81 00 00 00', 'Namur', 'd0000000-0000-4000-8000-000000000002', false),
  ('d1000000-0000-4000-8000-000000000005', 'd0000000-0000-4000-8000-000000000001', 'subcontractor', true, 'Sanitherm Hainaut', 'Luc Petit', 'BE0678901234', 'luc@sanitherm.example', '+32 470 00 00 05', 'Fleurus', null, false),
  ('d1000000-0000-4000-8000-000000000006', 'd0000000-0000-4000-8000-000000000001', 'subcontractor', true, 'Plafonnage Rossi', 'Antonio Rossi', 'BE0789012345', 'antonio@rossi-plaf.example', '+32 470 00 00 06', 'Châtelet', null, false),
  ('d1000000-0000-4000-8000-000000000007', 'd0000000-0000-4000-8000-000000000001', 'subcontractor', true, 'Click Rénov', 'Sophie Claes', 'BE0890123456', 'sophie@clickrenov.example', '+32 470 00 00 07', 'Charleroi', null, true),
  ('d1000000-0000-4000-8000-000000000008', 'd0000000-0000-4000-8000-000000000001', 'supplier', true, 'Matériaux du Centre', '', 'BE0901234567', 'commandes@materiaux-centre.example', '+32 64 00 00 08', 'La Louvière', null, false)
on conflict (id) do nothing;

insert into public.partner_trades (partner_id, trade_id, org_id)
select x.partner_id::uuid, t.id, 'd0000000-0000-4000-8000-000000000001'
from (values
  ('d1000000-0000-4000-8000-000000000004', 'electricite'),
  ('d1000000-0000-4000-8000-000000000005', 'sanitaire'), ('d1000000-0000-4000-8000-000000000005', 'chauffage'),
  ('d1000000-0000-4000-8000-000000000006', 'plafonnage'),
  ('d1000000-0000-4000-8000-000000000007', 'maconnerie'), ('d1000000-0000-4000-8000-000000000007', 'electricite'), ('d1000000-0000-4000-8000-000000000007', 'sanitaire')
) as x(partner_id, trade_key)
join public.trades t on t.org_id is null and t.key = x.trade_key
on conflict do nothing;

-- Bibliothèque
insert into public.library_items (id, org_id, code, label, unit, base_price, cost_price, vat_rate, trade_id, category, spec_description, spec_included, spec_excluded)
select x.id::uuid, 'd0000000-0000-4000-8000-000000000001', x.code, x.label, x.unit, x.base_price, x.cost_price, 6, t.id, x.category, x.descr, x.incl, x.excl
from (values
  ('d2000000-0000-4000-8000-000000000001', '10.01', 'Démolition de cloison légère', 'm²', 28.00, 17.00, 'demolition', 'Démolition', 'Démolition de cloisons en plaques de plâtre ou blocs légers, évacuation comprise.', 'Protection des sols, évacuation en conteneur.', 'Désamiantage.'),
  ('d2000000-0000-4000-8000-000000000002', '30.10', 'Maçonnerie en blocs béton 14 cm', 'm²', 68.00, 46.00, 'maconnerie', 'Gros œuvre', 'Maçonnerie de blocs béton creux de 14 cm, mortier de ciment.', 'Fourniture et pose, joints.', 'Linteaux.'),
  ('d2000000-0000-4000-8000-000000000003', '40.12.03', 'Plafonnage sur maçonnerie, enduit gypse projeté', 'm²', 24.50, 16.00, 'plafonnage', 'Plafonnage', 'Enduit de plâtre projeté mécaniquement sur maçonnerie, finition lissée prête à peindre.', 'Cornières d''angle, protection des châssis.', 'Rebouchage des saignées d''autres corps de métier au-delà de 5 cm.'),
  ('d2000000-0000-4000-8000-000000000004', '50.01', 'Point lumineux simple allumage', 'pce', 95.00, 62.00, 'electricite', 'Électricité', 'Point lumineux avec interrupteur simple, câblage sous tube encastré.', 'Saignées, boîtiers, appareillage standard blanc.', 'Luminaire.'),
  ('d2000000-0000-4000-8000-000000000005', '50.02', 'Prise de courant 16 A avec terre', 'pce', 78.00, 50.00, 'electricite', 'Électricité', 'Prise encastrée 16 A avec terre, câblage sous tube.', 'Saignées, boîtier, appareillage standard blanc.', ''),
  ('d2000000-0000-4000-8000-000000000006', '50.20', 'Tableau divisionnaire 2 rangées équipé', 'pce', 890.00, 610.00, 'electricite', 'Électricité', 'Coffret 2 rangées, différentiels 300 mA et 30 mA, disjoncteurs, repérage.', 'Schémas unifilaire et de position.', 'Réception par organisme agréé.'),
  ('d2000000-0000-4000-8000-000000000007', '60.01', 'Alimentation et évacuation d''un appareil sanitaire', 'pce', 310.00, 205.00, 'sanitaire', 'Sanitaire', 'Alimentation eau chaude et froide en multicouche, évacuation PVC.', 'Percements, fixations, essai de pression.', 'Appareil sanitaire et robinetterie.'),
  ('d2000000-0000-4000-8000-000000000008', '60.10', 'Chaudière gaz à condensation 24 kW', 'pce', 3450.00, 2500.00, 'chauffage', 'Chauffage', 'Chaudière murale à condensation avec vase d''expansion, régulation et mise en service.', 'Raccordements, évacuation des fumées, mise en service.', 'Tubage de cheminée existante.'),
  ('d2000000-0000-4000-8000-000000000009', '60.11', 'Radiateur acier type 22, 600 × 1000', 'pce', 365.00, 240.00, 'chauffage', 'Chauffage', 'Radiateur panneau acier avec vanne thermostatique.', 'Consoles, raccordement.', ''),
  ('d2000000-0000-4000-8000-000000000010', '70.01', 'Carrelage sol grès cérame 60 × 60', 'm²', 72.00, 48.00, 'carrelage', 'Carrelage', 'Pose droite collée, joints ciment, carrelage de 35 €/m² valeur fourniture.', 'Primaire, colle, joints, plinthes assorties.', 'Chape.'),
  ('d2000000-0000-4000-8000-000000000011', '80.01', 'Peinture murs, deux couches', 'm²', 14.50, 9.00, 'peinture', 'Finitions', 'Préparation, couche d''impression et deux couches de finition acrylique mate.', 'Protection, rebouchage des petits défauts.', 'Enduisage complet.')
) as x(id, code, label, unit, base_price, cost_price, trade_key, category, descr, incl, excl)
join public.trades t on t.org_id is null and t.key = x.trade_key
on conflict (id) do nothing;

-- Chantiers
insert into public.projects (id, org_id, code, name, description, status, detail_level, client_partner_id, address, postal_code, city,
  region_id, work_type_id, start_date, planned_end_date, contractual_end_date, default_vat_rate)
select 'd3000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001', '2026-014', 'Rénovation maison Lambert', 'Rénovation complète du rez-de-chaussée : techniques, plafonnage, sols et finitions.', 'active', 'full',
       'd1000000-0000-4000-8000-000000000001', 'Rue des Tilleuls 8', '6280', 'Gerpinnes',
       (select id from public.price_regions where org_id = 'd0000000-0000-4000-8000-000000000001' and name = 'Hainaut'),
       (select id from public.price_work_types where org_id = 'd0000000-0000-4000-8000-000000000001' and name = 'Rénovation'),
       current_date - 30, current_date + 60, current_date + 75, 6
on conflict (id) do nothing;

insert into public.projects (id, org_id, code, name, description, status, detail_level, client_partner_id, address, postal_code, city,
  region_id, work_type_id, start_date, planned_end_date, contractual_end_date, default_vat_rate, loge_org_slug, loge_property_id, loge_property_label)
select 'd3000000-0000-4000-8000-000000000002', 'd0000000-0000-4000-8000-000000000001', '2026-015', 'Remise en état appartement rue Neuve', 'Rafraîchissement entre deux locations : électricité, peinture, remplacement de la chaudière.', 'planned', 'simple',
       'd1000000-0000-4000-8000-000000000002', 'Rue Neuve 21, appartement 2B', '6000', 'Charleroi',
       (select id from public.price_regions where org_id = 'd0000000-0000-4000-8000-000000000001' and name = 'Hainaut'),
       (select id from public.price_work_types where org_id = 'd0000000-0000-4000-8000-000000000001' and name = 'Rénovation'),
       current_date + 14, current_date + 35, current_date + 40, 6, 'demo', 'demo-property-rue-neuve-2b', 'Rue Neuve 21, appartement 2B (démonstration)'
on conflict (id) do nothing;

-- Lots et postes du premier chantier (classe de prix : Hainaut 1,00 × Rénovation 1,10)
insert into public.lots (id, org_id, project_id, code, name, trade_id, position)
select x.id::uuid, 'd0000000-0000-4000-8000-000000000001', 'd3000000-0000-4000-8000-000000000001', x.code, x.name, t.id, x.pos
from (values
  ('d4000000-0000-4000-8000-000000000001', '10', 'Démolition', 'demolition', 10),
  ('d4000000-0000-4000-8000-000000000002', '50', 'Électricité', 'electricite', 20),
  ('d4000000-0000-4000-8000-000000000003', '60', 'Sanitaire et chauffage', 'sanitaire', 30),
  ('d4000000-0000-4000-8000-000000000004', '40', 'Plafonnage', 'plafonnage', 40),
  ('d4000000-0000-4000-8000-000000000005', '80', 'Finitions', 'peinture', 50)
) as x(id, code, name, trade_key, pos)
join public.trades t on t.org_id is null and t.key = x.trade_key
on conflict (id) do nothing;

insert into public.items (id, org_id, project_id, lot_id, code, label, unit, quantity, unit_price, cost_price, vat_rate, trade_id, origin, library_item_id, spec_description, spec_included, spec_excluded, position)
select x.id::uuid, 'd0000000-0000-4000-8000-000000000001', 'd3000000-0000-4000-8000-000000000001', x.lot::uuid, li.code, li.label, li.unit, x.qty,
       round(li.base_price * 1.10, 2), li.cost_price, 6, li.trade_id, 'library', li.id, li.spec_description, li.spec_included, li.spec_excluded, x.pos
from (values
  ('d5000000-0000-4000-8000-000000000001', 'd4000000-0000-4000-8000-000000000001', 'd2000000-0000-4000-8000-000000000001', 32, 10),
  ('d5000000-0000-4000-8000-000000000002', 'd4000000-0000-4000-8000-000000000002', 'd2000000-0000-4000-8000-000000000004', 18, 10),
  ('d5000000-0000-4000-8000-000000000003', 'd4000000-0000-4000-8000-000000000002', 'd2000000-0000-4000-8000-000000000005', 34, 20),
  ('d5000000-0000-4000-8000-000000000004', 'd4000000-0000-4000-8000-000000000002', 'd2000000-0000-4000-8000-000000000006', 1, 30),
  ('d5000000-0000-4000-8000-000000000005', 'd4000000-0000-4000-8000-000000000003', 'd2000000-0000-4000-8000-000000000007', 6, 10),
  ('d5000000-0000-4000-8000-000000000006', 'd4000000-0000-4000-8000-000000000003', 'd2000000-0000-4000-8000-000000000008', 1, 20),
  ('d5000000-0000-4000-8000-000000000007', 'd4000000-0000-4000-8000-000000000003', 'd2000000-0000-4000-8000-000000000009', 8, 30),
  ('d5000000-0000-4000-8000-000000000008', 'd4000000-0000-4000-8000-000000000004', 'd2000000-0000-4000-8000-000000000003', 145, 10),
  ('d5000000-0000-4000-8000-000000000009', 'd4000000-0000-4000-8000-000000000005', 'd2000000-0000-4000-8000-000000000010', 62, 10),
  ('d5000000-0000-4000-8000-000000000010', 'd4000000-0000-4000-8000-000000000005', 'd2000000-0000-4000-8000-000000000011', 210, 20)
) as x(id, lot, lib, qty, pos)
join public.library_items li on li.id = x.lib::uuid
on conflict (id) do nothing;

-- Intervenants du premier chantier
insert into public.project_members (id, org_id, project_id, role, partner_id, member_org_id, display_name, trade_id, visibility_level)
values
  ('d6000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001', 'd3000000-0000-4000-8000-000000000001', 'client', 'd1000000-0000-4000-8000-000000000001', null, 'M. et Mme Lambert', null, 1),
  ('d6000000-0000-4000-8000-000000000002', 'd0000000-0000-4000-8000-000000000001', 'd3000000-0000-4000-8000-000000000001', 'architect', 'd1000000-0000-4000-8000-000000000003', null, 'Atelier d''architecture Moreau', null, 1),
  ('d6000000-0000-4000-8000-000000000003', 'd0000000-0000-4000-8000-000000000001', 'd3000000-0000-4000-8000-000000000001', 'subcontractor', 'd1000000-0000-4000-8000-000000000004', 'd0000000-0000-4000-8000-000000000002', 'Atelier Dubois Électricité', (select id from public.trades where org_id is null and key = 'electricite'), 1),
  ('d6000000-0000-4000-8000-000000000004', 'd0000000-0000-4000-8000-000000000001', 'd3000000-0000-4000-8000-000000000001', 'subcontractor', 'd1000000-0000-4000-8000-000000000005', null, 'Sanitherm Hainaut', (select id from public.trades where org_id is null and key = 'sanitaire'), 2),
  ('d6000000-0000-4000-8000-000000000005', 'd0000000-0000-4000-8000-000000000001', 'd3000000-0000-4000-8000-000000000001', 'subcontractor', 'd1000000-0000-4000-8000-000000000006', null, 'Plafonnage Rossi', (select id from public.trades where org_id is null and key = 'plafonnage'), 3)
on conflict (id) do nothing;

insert into public.project_member_lots (member_id, lot_id, org_id, project_id) values
  ('d6000000-0000-4000-8000-000000000003', 'd4000000-0000-4000-8000-000000000002', 'd0000000-0000-4000-8000-000000000001', 'd3000000-0000-4000-8000-000000000001'),
  ('d6000000-0000-4000-8000-000000000004', 'd4000000-0000-4000-8000-000000000003', 'd0000000-0000-4000-8000-000000000001', 'd3000000-0000-4000-8000-000000000001'),
  ('d6000000-0000-4000-8000-000000000005', 'd4000000-0000-4000-8000-000000000004', 'd0000000-0000-4000-8000-000000000001', 'd3000000-0000-4000-8000-000000000001')
on conflict do nothing;

-- Un poste pour le second chantier (petit chantier, lié à un bien de Loge)
insert into public.lots (id, org_id, project_id, code, name, trade_id, position)
select 'd4000000-0000-4000-8000-000000000010', 'd0000000-0000-4000-8000-000000000001', 'd3000000-0000-4000-8000-000000000002', '60', 'Chauffage', t.id, 10
from public.trades t where t.org_id is null and t.key = 'chauffage'
on conflict (id) do nothing;
insert into public.items (id, org_id, project_id, lot_id, code, label, unit, quantity, unit_price, cost_price, vat_rate, origin, library_item_id, position)
select 'd5000000-0000-4000-8000-000000000020', 'd0000000-0000-4000-8000-000000000001', 'd3000000-0000-4000-8000-000000000002', 'd4000000-0000-4000-8000-000000000010',
       li.code, li.label, li.unit, 1, round(li.base_price * 1.10, 2), li.cost_price, 6, 'library', li.id, 10
from public.library_items li where li.id = 'd2000000-0000-4000-8000-000000000008'
on conflict (id) do nothing;
