-- ============================================================
-- ProBuild SaaS — Subcontractors / Architect portal / Peppol
-- ============================================================

-- ============================================================
-- SUBCONTRACTORS: CONSULTATIONS + OFFERS
-- ============================================================

CREATE TABLE IF NOT EXISTS subcontractor_consultations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  lot_id UUID NOT NULL REFERENCES project_phases(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  message TEXT,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'sent', 'closed', 'cancelled')),
  due_date DATE,
  created_by UUID REFERENCES user_profiles(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS subcontractor_consultation_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  consultation_id UUID NOT NULL REFERENCES subcontractor_consultations(id) ON DELETE CASCADE,
  document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (consultation_id, document_id)
);

CREATE TABLE IF NOT EXISTS subcontractor_invitations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  consultation_id UUID NOT NULL REFERENCES subcontractor_consultations(id) ON DELETE CASCADE,
  supplier_id UUID NOT NULL REFERENCES suppliers(id) ON DELETE RESTRICT,
  access_token TEXT NOT NULL UNIQUE DEFAULT encode(extensions.gen_random_bytes(32), 'hex'),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'invited', 'viewed', 'responded', 'declined', 'expired')),
  sent_at TIMESTAMPTZ,
  last_visited_at TIMESTAMPTZ,
  response_submitted_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  settings JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (consultation_id, supplier_id)
);

CREATE TABLE IF NOT EXISTS subcontractor_offers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  consultation_id UUID NOT NULL REFERENCES subcontractor_consultations(id) ON DELETE CASCADE,
  invitation_id UUID NOT NULL REFERENCES subcontractor_invitations(id) ON DELETE CASCADE,
  supplier_id UUID NOT NULL REFERENCES suppliers(id) ON DELETE RESTRICT,
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  lot_id UUID NOT NULL REFERENCES project_phases(id) ON DELETE CASCADE,
  document_id UUID REFERENCES documents(id) ON DELETE SET NULL,
  currency TEXT NOT NULL DEFAULT 'EUR',
  amount_ht DECIMAL(12,2),
  amount_tva DECIMAL(12,2),
  amount_ttc DECIMAL(12,2),
  notes TEXT,
  ai_summary TEXT,
  ai_extracted JSONB DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'received' CHECK (status IN ('received', 'shortlisted', 'selected', 'rejected')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS subcontractor_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  consultation_id UUID NOT NULL REFERENCES subcontractor_consultations(id) ON DELETE CASCADE,
  invitation_id UUID NOT NULL REFERENCES subcontractor_invitations(id) ON DELETE CASCADE,
  sender_type TEXT NOT NULL CHECK (sender_type IN ('supplier', 'team')),
  sender_name TEXT,
  content TEXT NOT NULL,
  is_read BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);


-- ============================================================
-- ARCHITECT PORTAL: VALIDATIONS
-- ============================================================

CREATE TABLE IF NOT EXISTS architect_portals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  project_id UUID REFERENCES projects(id) ON DELETE SET NULL,
  architect_name TEXT,
  email TEXT,
  access_token TEXT NOT NULL UNIQUE DEFAULT encode(extensions.gen_random_bytes(32), 'hex'),
  status TEXT NOT NULL DEFAULT 'actif' CHECK (status IN ('actif', 'suspendu', 'expire')),
  last_visited_at TIMESTAMPTZ,
  visit_count INT DEFAULT 0,
  settings JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS architect_validations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  project_id UUID REFERENCES projects(id) ON DELETE SET NULL,
  facture_id UUID REFERENCES factures(id) ON DELETE CASCADE,
  portal_id UUID REFERENCES architect_portals(id) ON DELETE SET NULL,
  status TEXT NOT NULL CHECK (status IN ('approved', 'rejected')),
  comment TEXT,
  validated_by TEXT,
  validated_at TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Add validation fields on invoices (used for gating email/peppol sending)
ALTER TABLE factures
  ADD COLUMN IF NOT EXISTS architect_required BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS architect_status TEXT NOT NULL DEFAULT 'none' CHECK (architect_status IN ('none', 'pending', 'approved', 'rejected')),
  ADD COLUMN IF NOT EXISTS architect_validated_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS architect_validated_by TEXT,
  ADD COLUMN IF NOT EXISTS architect_comment TEXT,
  ADD COLUMN IF NOT EXISTS architect_portal_id UUID REFERENCES architect_portals(id) ON DELETE SET NULL;


-- ============================================================
-- PEPPOL: TRANSMISSIONS (UBL / BIS)
-- ============================================================

CREATE TABLE IF NOT EXISTS peppol_transmissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  facture_id UUID NOT NULL REFERENCES factures(id) ON DELETE CASCADE,
  provider TEXT NOT NULL DEFAULT 'mock',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'ready', 'sent', 'failed')),
  xml_path TEXT,
  xml_url TEXT,
  message_id TEXT,
  request_payload JSONB DEFAULT '{}'::jsonb,
  response_payload JSONB DEFAULT '{}'::jsonb,
  error_message TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(company_id, facture_id)
);


-- ============================================================
-- INDEXES
-- ============================================================

CREATE INDEX IF NOT EXISTS idx_subc_consult_company ON subcontractor_consultations(company_id);
CREATE INDEX IF NOT EXISTS idx_subc_consult_project ON subcontractor_consultations(project_id);
CREATE INDEX IF NOT EXISTS idx_subc_consult_lot ON subcontractor_consultations(lot_id);

CREATE INDEX IF NOT EXISTS idx_subc_inv_company ON subcontractor_invitations(company_id);
CREATE INDEX IF NOT EXISTS idx_subc_inv_consult ON subcontractor_invitations(consultation_id);
CREATE INDEX IF NOT EXISTS idx_subc_inv_token ON subcontractor_invitations(access_token);

CREATE INDEX IF NOT EXISTS idx_subc_offer_company ON subcontractor_offers(company_id);
CREATE INDEX IF NOT EXISTS idx_subc_offer_consult ON subcontractor_offers(consultation_id);
CREATE INDEX IF NOT EXISTS idx_subc_offer_inv ON subcontractor_offers(invitation_id);

CREATE INDEX IF NOT EXISTS idx_subc_msg_company ON subcontractor_messages(company_id);
CREATE INDEX IF NOT EXISTS idx_subc_msg_inv ON subcontractor_messages(invitation_id);

CREATE INDEX IF NOT EXISTS idx_arch_portals_company ON architect_portals(company_id);
CREATE INDEX IF NOT EXISTS idx_arch_portals_token ON architect_portals(access_token);
CREATE INDEX IF NOT EXISTS idx_arch_valid_company ON architect_validations(company_id);
CREATE INDEX IF NOT EXISTS idx_arch_valid_facture ON architect_validations(facture_id);

CREATE INDEX IF NOT EXISTS idx_peppol_company ON peppol_transmissions(company_id);
CREATE INDEX IF NOT EXISTS idx_peppol_facture ON peppol_transmissions(facture_id);


-- ============================================================
-- TRIGGERS: updated_at
-- ============================================================

CREATE TRIGGER trg_subc_consult_updated_at BEFORE UPDATE ON subcontractor_consultations
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER trg_subc_inv_updated_at BEFORE UPDATE ON subcontractor_invitations
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER trg_subc_offer_updated_at BEFORE UPDATE ON subcontractor_offers
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER trg_arch_portals_updated_at BEFORE UPDATE ON architect_portals
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER trg_peppol_tx_updated_at BEFORE UPDATE ON peppol_transmissions
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();


-- ============================================================
-- RLS
-- ============================================================

ALTER TABLE subcontractor_consultations ENABLE ROW LEVEL SECURITY;
ALTER TABLE subcontractor_consultation_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE subcontractor_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE subcontractor_offers ENABLE ROW LEVEL SECURITY;
ALTER TABLE subcontractor_messages ENABLE ROW LEVEL SECURITY;

ALTER TABLE architect_portals ENABLE ROW LEVEL SECURITY;
ALTER TABLE architect_validations ENABLE ROW LEVEL SECURITY;

ALTER TABLE peppol_transmissions ENABLE ROW LEVEL SECURITY;


-- ============================================================
-- RLS POLICIES
-- ============================================================

-- Subcontractor consultations
CREATE POLICY "subc_consult_select" ON subcontractor_consultations FOR SELECT
  USING (company_id = get_user_company_id());
CREATE POLICY "subc_consult_insert" ON subcontractor_consultations FOR INSERT
  WITH CHECK (company_id = get_user_company_id());
CREATE POLICY "subc_consult_update" ON subcontractor_consultations FOR UPDATE
  USING (company_id = get_user_company_id());
CREATE POLICY "subc_consult_delete" ON subcontractor_consultations FOR DELETE
  USING (company_id = get_user_company_id());

-- Consultation docs (access via consultation)
CREATE POLICY "subc_consult_docs_select" ON subcontractor_consultation_documents FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM subcontractor_consultations c
      WHERE c.id = subcontractor_consultation_documents.consultation_id
      AND c.company_id = get_user_company_id()
    )
  );
CREATE POLICY "subc_consult_docs_insert" ON subcontractor_consultation_documents FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM subcontractor_consultations c
      WHERE c.id = subcontractor_consultation_documents.consultation_id
      AND c.company_id = get_user_company_id()
    )
  );
CREATE POLICY "subc_consult_docs_delete" ON subcontractor_consultation_documents FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM subcontractor_consultations c
      WHERE c.id = subcontractor_consultation_documents.consultation_id
      AND c.company_id = get_user_company_id()
    )
  );

-- Invitations
CREATE POLICY "subc_inv_select" ON subcontractor_invitations FOR SELECT
  USING (company_id = get_user_company_id());
CREATE POLICY "subc_inv_insert" ON subcontractor_invitations FOR INSERT
  WITH CHECK (company_id = get_user_company_id());
CREATE POLICY "subc_inv_update" ON subcontractor_invitations FOR UPDATE
  USING (company_id = get_user_company_id());
CREATE POLICY "subc_inv_delete" ON subcontractor_invitations FOR DELETE
  USING (company_id = get_user_company_id());

-- Offers
CREATE POLICY "subc_offer_select" ON subcontractor_offers FOR SELECT
  USING (company_id = get_user_company_id());
CREATE POLICY "subc_offer_insert" ON subcontractor_offers FOR INSERT
  WITH CHECK (company_id = get_user_company_id());
CREATE POLICY "subc_offer_update" ON subcontractor_offers FOR UPDATE
  USING (company_id = get_user_company_id());
CREATE POLICY "subc_offer_delete" ON subcontractor_offers FOR DELETE
  USING (company_id = get_user_company_id());

-- Messages
CREATE POLICY "subc_msg_select" ON subcontractor_messages FOR SELECT
  USING (company_id = get_user_company_id());
CREATE POLICY "subc_msg_insert" ON subcontractor_messages FOR INSERT
  WITH CHECK (company_id = get_user_company_id());
CREATE POLICY "subc_msg_update" ON subcontractor_messages FOR UPDATE
  USING (company_id = get_user_company_id());
CREATE POLICY "subc_msg_delete" ON subcontractor_messages FOR DELETE
  USING (company_id = get_user_company_id());

-- Architect portals
CREATE POLICY "arch_portals_select" ON architect_portals FOR SELECT
  USING (company_id = get_user_company_id());
CREATE POLICY "arch_portals_insert" ON architect_portals FOR INSERT
  WITH CHECK (company_id = get_user_company_id());
CREATE POLICY "arch_portals_update" ON architect_portals FOR UPDATE
  USING (company_id = get_user_company_id());
CREATE POLICY "arch_portals_delete" ON architect_portals FOR DELETE
  USING (company_id = get_user_company_id());

-- Architect validations
CREATE POLICY "arch_valid_select" ON architect_validations FOR SELECT
  USING (company_id = get_user_company_id());
CREATE POLICY "arch_valid_insert" ON architect_validations FOR INSERT
  WITH CHECK (company_id = get_user_company_id());
CREATE POLICY "arch_valid_delete" ON architect_validations FOR DELETE
  USING (company_id = get_user_company_id());

-- Peppol transmissions
CREATE POLICY "peppol_tx_select" ON peppol_transmissions FOR SELECT
  USING (company_id = get_user_company_id());
CREATE POLICY "peppol_tx_insert" ON peppol_transmissions FOR INSERT
  WITH CHECK (company_id = get_user_company_id());
CREATE POLICY "peppol_tx_update" ON peppol_transmissions FOR UPDATE
  USING (company_id = get_user_company_id());
CREATE POLICY "peppol_tx_delete" ON peppol_transmissions FOR DELETE
  USING (company_id = get_user_company_id());

