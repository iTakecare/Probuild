-- ============================================================
-- Script de création des portails démo pour BuildFlow
-- À exécuter dans le SQL Editor de Supabase
-- ============================================================

-- 1. PORTAIL CLIENT
-- Créer un portail pour le premier client qui a un chantier
INSERT INTO client_portals (
  company_id,
  client_id,
  project_id,
  status,
  settings
)
SELECT
  p.company_id,
  p.client_id,
  p.id as project_id,
  'actif',
  '{"show_photos": true, "show_documents": true, "show_progress": true, "show_budget": true}'::jsonb
FROM projects p
WHERE p.client_id IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM client_portals cp WHERE cp.project_id = p.id
  )
LIMIT 1;

-- Afficher le token du portail client créé
SELECT
  'PORTAIL CLIENT' as type,
  cp.access_token,
  c.first_name || ' ' || c.last_name as client_name,
  p.name as project_name,
  '/portal/' || cp.access_token as url
FROM client_portals cp
JOIN clients c ON c.id = cp.client_id
JOIN projects p ON p.id = cp.project_id
ORDER BY cp.created_at DESC
LIMIT 1;

-- 2. PORTAIL ARCHITECTE
-- Créer un portail architecte démo
INSERT INTO architect_portals (
  company_id,
  project_id,
  architect_name,
  email,
  status,
  settings
)
SELECT
  p.company_id,
  p.id as project_id,
  'Arch. Marie Lecomte',
  'architecte@demo-buildflow.be',
  'actif',
  '{"showHistory": true}'::jsonb
FROM projects p
WHERE NOT EXISTS (
  SELECT 1 FROM architect_portals ap WHERE ap.project_id = p.id
)
LIMIT 1;

-- Afficher le token du portail architecte créé
SELECT
  'PORTAIL ARCHITECTE' as type,
  ap.access_token,
  ap.architect_name,
  p.name as project_name,
  '/portal/architecte/' || ap.access_token as url
FROM architect_portals ap
JOIN projects p ON p.id = ap.project_id
ORDER BY ap.created_at DESC
LIMIT 1;

-- 3. PORTAIL SOUS-TRAITANT
-- D'abord créer une consultation si aucune n'existe
INSERT INTO subcontractor_consultations (
  company_id,
  project_id,
  lot_id,
  title,
  message,
  status,
  due_date,
  created_by
)
SELECT
  pp.company_id,
  pp.project_id,
  pp.id as lot_id,
  'Consultation ' || pp.name || ' - Demande de prix',
  'Bonjour, nous vous invitons à remettre prix pour le lot ' || pp.name || ' sur notre chantier. Merci de nous faire parvenir votre meilleure offre.',
  'sent',
  (CURRENT_DATE + INTERVAL '30 days')::date,
  (SELECT id FROM user_profiles WHERE company_id = pp.company_id LIMIT 1)
FROM project_phases pp
JOIN projects p ON p.id = pp.project_id
WHERE NOT EXISTS (
  SELECT 1 FROM subcontractor_consultations sc WHERE sc.lot_id = pp.id
)
LIMIT 1;

-- Puis créer une invitation pour un fournisseur existant
INSERT INTO subcontractor_invitations (
  company_id,
  consultation_id,
  supplier_id,
  status,
  sent_at
)
SELECT
  sc.company_id,
  sc.id as consultation_id,
  s.id as supplier_id,
  'invited',
  NOW()
FROM subcontractor_consultations sc
CROSS JOIN (
  SELECT id, company_id FROM suppliers LIMIT 1
) s
WHERE sc.company_id = s.company_id
  AND NOT EXISTS (
    SELECT 1 FROM subcontractor_invitations si WHERE si.consultation_id = sc.id
  )
ORDER BY sc.created_at DESC
LIMIT 1;

-- Afficher le token du portail sous-traitant créé
SELECT
  'PORTAIL SOUS-TRAITANT' as type,
  si.access_token,
  s.name as supplier_name,
  sc.title as consultation_title,
  '/portal/st/' || si.access_token as url
FROM subcontractor_invitations si
JOIN subcontractor_consultations sc ON sc.id = si.consultation_id
JOIN suppliers s ON s.id = si.supplier_id
ORDER BY si.created_at DESC
LIMIT 1;

-- ============================================================
-- RÉSUMÉ: Afficher tous les portails actifs
-- ============================================================
SELECT 'CLIENT' as type, access_token, status,
  '/portal/' || access_token as url
FROM client_portals WHERE status = 'actif'
UNION ALL
SELECT 'ARCHITECTE' as type, access_token, status,
  '/portal/architecte/' || access_token as url
FROM architect_portals WHERE status = 'actif'
UNION ALL
SELECT 'SOUS-TRAITANT' as type, access_token, status,
  '/portal/st/' || access_token as url
FROM subcontractor_invitations WHERE status IN ('invited', 'viewed');
