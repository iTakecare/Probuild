-- ============================================================
-- ProBuild SaaS — Complete Database Schema
-- Belgian Construction Company Platform
-- ============================================================

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp" SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS "pgcrypto" SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS "pg_trgm" SCHEMA extensions;

-- ============================================================
-- HELPER FUNCTIONS (no table dependencies)
-- ============================================================

-- Auto-update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Generate structured communication +++XXX/XXXX/XXXXX+++
CREATE OR REPLACE FUNCTION generate_structured_communication()
RETURNS TEXT AS $$
DECLARE
  v_base BIGINT;
  v_modulo INT;
  v_check INT;
BEGIN
  v_base := (RANDOM() * 9999999999)::BIGINT;
  v_modulo := (v_base % 97)::INT;
  v_check := CASE WHEN v_modulo = 0 THEN 97 ELSE v_modulo END;

  RETURN '+++' ||
    LPAD((v_base / 10000000)::TEXT, 3, '0') || '/' ||
    LPAD(((v_base / 1000) % 10000)::TEXT, 4, '0') || '/' ||
    LPAD((v_base % 1000)::TEXT, 3, '0') || LPAD(v_check::TEXT, 2, '0') ||
    '+++';
END;
$$ LANGUAGE plpgsql;


-- ============================================================
-- TABLES
-- ============================================================

-- 1. COMPANIES (Multi-tenancy root)
CREATE TABLE companies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  legal_name TEXT,
  tva_number TEXT,  -- BE0xxx.xxx.xxx
  address TEXT,
  postal_code TEXT,  -- 4 digits Belgian
  city TEXT,
  country TEXT DEFAULT 'Belgique',
  phone TEXT,
  email TEXT,
  website TEXT,
  iban TEXT,
  bic TEXT,
  logo_url TEXT,
  default_tva_rate DECIMAL(5,2) DEFAULT 21.00,
  default_payment_terms INT DEFAULT 30,  -- days
  default_devis_validity INT DEFAULT 30, -- days
  settings JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. USER PROFILES
CREATE TABLE user_profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  company_id UUID REFERENCES companies(id) ON DELETE CASCADE,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  role TEXT NOT NULL DEFAULT 'conducteur' CHECK (role IN ('admin', 'conducteur', 'ouvrier', 'comptable', 'commercial')),
  avatar_url TEXT,
  is_active BOOLEAN DEFAULT TRUE,
  settings JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. CLIENTS (CRM)
CREATE TABLE clients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  company_name TEXT,
  email TEXT,
  phone TEXT,
  mobile TEXT,
  address TEXT,
  postal_code TEXT,
  city TEXT,
  country TEXT DEFAULT 'Belgique',
  tva_number TEXT,
  status TEXT NOT NULL DEFAULT 'prospect' CHECK (status IN ('prospect', 'client', 'vip', 'inactif')),
  pipeline_stage TEXT NOT NULL DEFAULT 'nouveau' CHECK (pipeline_stage IN ('nouveau', 'contacte', 'devis_envoye', 'negociation', 'gagne', 'perdu')),
  source TEXT CHECK (source IN ('site_web', 'recommandation', 'prospection', 'salon', 'publicite', 'autre')),
  assigned_to UUID REFERENCES user_profiles(id),
  tags TEXT[] DEFAULT '{}',
  notes TEXT,
  total_revenue DECIMAL(12,2) DEFAULT 0,
  total_projects INT DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. CLIENT INTERACTIONS (CRM timeline)
CREATE TABLE client_interactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  client_id UUID NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  user_id UUID REFERENCES user_profiles(id),
  type TEXT NOT NULL CHECK (type IN ('appel', 'email', 'reunion', 'visite', 'note', 'devis', 'autre')),
  subject TEXT NOT NULL,
  description TEXT,
  date TIMESTAMPTZ DEFAULT NOW(),
  duration INT, -- minutes
  outcome TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 5. PROJECTS (Chantiers)
CREATE TABLE projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  client_id UUID REFERENCES clients(id),
  name TEXT NOT NULL,
  description TEXT,
  address TEXT,
  postal_code TEXT,
  city TEXT,
  status TEXT NOT NULL DEFAULT 'planification' CHECK (status IN ('planification', 'en_cours', 'pause', 'termine', 'annule')),
  priority TEXT DEFAULT 'moyenne' CHECK (priority IN ('haute', 'moyenne', 'basse')),
  start_date DATE,
  end_date DATE,
  actual_end_date DATE,
  budget DECIMAL(12,2) DEFAULT 0,
  spent DECIMAL(12,2) DEFAULT 0,
  progress INT DEFAULT 0 CHECK (progress >= 0 AND progress <= 100),
  team_members UUID[] DEFAULT '{}',
  cover_photo_url TEXT,
  settings JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 6. PROJECT PHASES
CREATE TABLE project_phases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  order_index INT NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed')),
  start_date DATE,
  end_date DATE,
  progress INT DEFAULT 0 CHECK (progress >= 0 AND progress <= 100),
  budget DECIMAL(12,2) DEFAULT 0,
  spent DECIMAL(12,2) DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 7. TASKS
CREATE TABLE tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  phase_id UUID REFERENCES project_phases(id) ON DELETE SET NULL,
  assigned_to UUID REFERENCES user_profiles(id),
  title TEXT NOT NULL,
  description TEXT,
  status TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'in_progress', 'review', 'done')),
  priority TEXT NOT NULL DEFAULT 'moyenne' CHECK (priority IN ('haute', 'moyenne', 'basse')),
  due_date DATE,
  completed_at TIMESTAMPTZ,
  order_index INT DEFAULT 0,
  tags TEXT[] DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 8. DEVIS (Quotes)
CREATE TABLE devis (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  client_id UUID REFERENCES clients(id),
  project_id UUID REFERENCES projects(id),
  reference TEXT NOT NULL,
  subject TEXT NOT NULL,
  description TEXT,
  status TEXT NOT NULL DEFAULT 'brouillon' CHECK (status IN ('brouillon', 'envoye', 'consulte', 'accepte', 'refuse', 'expire', 'annule')),
  issue_date DATE NOT NULL DEFAULT CURRENT_DATE,
  validity_date DATE,
  subtotal DECIMAL(12,2) DEFAULT 0,
  discount_percent DECIMAL(5,2) DEFAULT 0,
  discount_amount DECIMAL(12,2) DEFAULT 0,
  tva_rate DECIMAL(5,2) DEFAULT 21.00,
  tva_amount DECIMAL(12,2) DEFAULT 0,
  total_ttc DECIMAL(12,2) DEFAULT 0,
  notes TEXT,
  conditions TEXT,
  internal_notes TEXT,
  pdf_url TEXT,
  sent_at TIMESTAMPTZ,
  accepted_at TIMESTAMPTZ,
  refused_at TIMESTAMPTZ,
  created_by UUID REFERENCES user_profiles(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 9. DEVIS ITEMS (Line items)
CREATE TABLE devis_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  devis_id UUID NOT NULL REFERENCES devis(id) ON DELETE CASCADE,
  position INT NOT NULL DEFAULT 0,
  category TEXT,  -- Lot (e.g., "Gros oeuvre", "Toiture")
  description TEXT NOT NULL,
  quantity DECIMAL(10,3) NOT NULL DEFAULT 1,
  unit TEXT DEFAULT 'pce' CHECK (unit IN ('pce', 'm2', 'm3', 'ml', 'kg', 'h', 'forfait', 'lot', 'jour')),
  unit_price DECIMAL(12,2) NOT NULL DEFAULT 0,
  tva_rate DECIMAL(5,2) DEFAULT 21.00,
  total DECIMAL(12,2) GENERATED ALWAYS AS (quantity * unit_price) STORED,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 10. FACTURES (Invoices)
CREATE TABLE factures (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  client_id UUID REFERENCES clients(id),
  devis_id UUID REFERENCES devis(id),
  project_id UUID REFERENCES projects(id),
  reference TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'facture' CHECK (type IN ('facture', 'acompte', 'avoir', 'proforma')),
  subject TEXT NOT NULL,
  description TEXT,
  status TEXT NOT NULL DEFAULT 'brouillon' CHECK (status IN ('brouillon', 'envoyee', 'payee', 'partielle', 'en_retard', 'annulee')),
  issue_date DATE NOT NULL DEFAULT CURRENT_DATE,
  due_date DATE,
  subtotal DECIMAL(12,2) DEFAULT 0,
  discount_percent DECIMAL(5,2) DEFAULT 0,
  discount_amount DECIMAL(12,2) DEFAULT 0,
  tva_rate DECIMAL(5,2) DEFAULT 21.00,
  tva_amount DECIMAL(12,2) DEFAULT 0,
  total_ttc DECIMAL(12,2) DEFAULT 0,
  amount_paid DECIMAL(12,2) DEFAULT 0,
  amount_remaining DECIMAL(12,2) DEFAULT 0,
  structured_communication TEXT DEFAULT generate_structured_communication(),
  notes TEXT,
  conditions TEXT,
  internal_notes TEXT,
  pdf_url TEXT,
  sent_at TIMESTAMPTZ,
  paid_at TIMESTAMPTZ,
  created_by UUID REFERENCES user_profiles(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 11. FACTURE ITEMS
CREATE TABLE facture_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  facture_id UUID NOT NULL REFERENCES factures(id) ON DELETE CASCADE,
  position INT NOT NULL DEFAULT 0,
  category TEXT,
  description TEXT NOT NULL,
  quantity DECIMAL(10,3) NOT NULL DEFAULT 1,
  unit TEXT DEFAULT 'pce' CHECK (unit IN ('pce', 'm2', 'm3', 'ml', 'kg', 'h', 'forfait', 'lot', 'jour')),
  unit_price DECIMAL(12,2) NOT NULL DEFAULT 0,
  tva_rate DECIMAL(5,2) DEFAULT 21.00,
  total DECIMAL(12,2) GENERATED ALWAYS AS (quantity * unit_price) STORED,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 12. PAYMENTS
CREATE TABLE payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  facture_id UUID NOT NULL REFERENCES factures(id) ON DELETE CASCADE,
  amount DECIMAL(12,2) NOT NULL,
  date DATE NOT NULL DEFAULT CURRENT_DATE,
  method TEXT CHECK (method IN ('virement', 'carte', 'especes', 'cheque', 'domiciliation', 'autre')),
  reference TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 13. EVENTS (Planning/Calendar)
CREATE TABLE events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  project_id UUID REFERENCES projects(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT,
  type TEXT NOT NULL DEFAULT 'event' CHECK (type IN ('event', 'meeting', 'delivery', 'inspection', 'task', 'deadline')),
  start_time TIMESTAMPTZ NOT NULL,
  end_time TIMESTAMPTZ NOT NULL,
  all_day BOOLEAN DEFAULT FALSE,
  location TEXT,
  color TEXT DEFAULT '#3B82F6',
  assignees UUID[] DEFAULT '{}',
  reminder_minutes INT,
  recurrence JSONB,  -- null or { frequency, interval, until }
  created_by UUID REFERENCES user_profiles(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 14. FOLDERS (Document organization)
CREATE TABLE folders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  parent_id UUID REFERENCES folders(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  color TEXT,
  created_by UUID REFERENCES user_profiles(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 15. DOCUMENTS
CREATE TABLE documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  folder_id UUID REFERENCES folders(id) ON DELETE SET NULL,
  project_id UUID REFERENCES projects(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  file_path TEXT NOT NULL,  -- Supabase Storage path
  file_url TEXT,
  file_size BIGINT DEFAULT 0,
  mime_type TEXT,
  category TEXT CHECK (category IN ('plan', 'devis', 'facture', 'rapport', 'photo', 'nit', 'diu', 'cahier_charges', 'contrat', 'autre')),
  description TEXT,
  tags TEXT[] DEFAULT '{}',
  version INT DEFAULT 1,
  previous_version_id UUID REFERENCES documents(id),
  uploaded_by UUID REFERENCES user_profiles(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 16. AI CONVERSATIONS
CREATE TABLE ai_conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
  title TEXT,
  type TEXT DEFAULT 'chat' CHECK (type IN ('chat', 'photo_analysis', 'nit_check', 'report', 'financial', 'cahier_charges', 'diu')),
  project_id UUID REFERENCES projects(id) ON DELETE SET NULL,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 17. AI MESSAGES
CREATE TABLE ai_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES ai_conversations(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant', 'system')),
  content TEXT NOT NULL,
  attachments JSONB DEFAULT '[]',  -- [{url, type, name}]
  tokens_used INT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 18. CLIENT PORTALS
CREATE TABLE client_portals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  client_id UUID NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  project_id UUID REFERENCES projects(id) ON DELETE SET NULL,
  access_token TEXT NOT NULL UNIQUE DEFAULT encode(extensions.gen_random_bytes(32), 'hex'),
  status TEXT NOT NULL DEFAULT 'actif' CHECK (status IN ('actif', 'suspendu', 'expire')),
  last_visited_at TIMESTAMPTZ,
  visit_count INT DEFAULT 0,
  settings JSONB DEFAULT '{"show_photos": true, "show_documents": true, "show_progress": true, "show_budget": false}',
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 19. PORTAL MESSAGES
CREATE TABLE portal_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  portal_id UUID NOT NULL REFERENCES client_portals(id) ON DELETE CASCADE,
  sender_type TEXT NOT NULL CHECK (sender_type IN ('client', 'team')),
  sender_name TEXT,
  content TEXT NOT NULL,
  is_read BOOLEAN DEFAULT FALSE,
  attachments JSONB DEFAULT '[]',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 20. NOTIFICATIONS
CREATE TABLE notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN (
    'devis_accepted', 'devis_refused', 'facture_paid', 'payment_received',
    'task_assigned', 'task_completed', 'portal_message', 'deadline_approaching',
    'payment_overdue', 'new_lead', 'photo_uploaded', 'report_generated',
    'system', 'info'
  )),
  title TEXT NOT NULL,
  message TEXT,
  link TEXT,  -- URL path to navigate to
  data JSONB DEFAULT '{}',
  is_read BOOLEAN DEFAULT FALSE,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 21. WEBSITE PAGES
CREATE TABLE website_pages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  slug TEXT NOT NULL,
  title TEXT NOT NULL,
  content JSONB DEFAULT '[]',  -- Array of content blocks
  meta_title TEXT,
  meta_description TEXT,
  status TEXT NOT NULL DEFAULT 'brouillon' CHECK (status IN ('brouillon', 'publiee')),
  order_index INT DEFAULT 0,
  views INT DEFAULT 0,
  last_edited_at TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(company_id, slug)
);

-- 22. WEBSITE LEADS
CREATE TABLE website_leads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  email TEXT,
  phone TEXT,
  message TEXT,
  source_page TEXT,
  status TEXT DEFAULT 'nouveau' CHECK (status IN ('nouveau', 'contacte', 'converti', 'ignore')),
  converted_client_id UUID REFERENCES clients(id),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 23. REPORTS
CREATE TABLE reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  project_id UUID REFERENCES projects(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('visite', 'financier', 'technique', 'mensuel', 'chantier', 'conformite')),
  content JSONB DEFAULT '{}',
  pdf_url TEXT,
  generated_by UUID REFERENCES user_profiles(id),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 24. EMAIL TEMPLATES
CREATE TABLE email_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('devis', 'facture', 'relance', 'portail', 'bienvenue', 'rapport', 'custom')),
  subject TEXT NOT NULL,
  body_html TEXT NOT NULL,
  variables TEXT[] DEFAULT '{}',  -- Available template variables
  is_default BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 25. SUPPLIERS
CREATE TABLE suppliers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  contact_name TEXT,
  email TEXT,
  phone TEXT,
  address TEXT,
  postal_code TEXT,
  city TEXT,
  tva_number TEXT,
  category TEXT CHECK (category IN ('materiaux', 'sous_traitant', 'equipement', 'location', 'service', 'autre')),
  notes TEXT,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 26. REFERENCE SEQUENCES (for auto-numbering)
CREATE TABLE reference_sequences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  year INT NOT NULL,
  last_number INT NOT NULL DEFAULT 0,
  UNIQUE(company_id, type, year)
);


-- ============================================================
-- FUNCTIONS THAT DEPEND ON TABLES
-- ============================================================

-- Get current user's company_id (depends on user_profiles table)
CREATE OR REPLACE FUNCTION get_user_company_id()
RETURNS UUID AS $$
  SELECT company_id FROM user_profiles WHERE id = auth.uid();
$$ LANGUAGE sql SECURITY DEFINER STABLE;

-- Generate sequential reference numbers (DEV-2025-001, FAC-2025-001, etc.)
CREATE OR REPLACE FUNCTION generate_reference(p_company_id UUID, p_type TEXT)
RETURNS TEXT AS $$
DECLARE
  v_year TEXT;
  v_prefix TEXT;
  v_next_number INT;
BEGIN
  v_year := EXTRACT(YEAR FROM NOW())::TEXT;

  CASE p_type
    WHEN 'devis' THEN v_prefix := 'DEV';
    WHEN 'facture' THEN v_prefix := 'FAC';
    WHEN 'avoir' THEN v_prefix := 'AVO';
    WHEN 'proforma' THEN v_prefix := 'PRO';
    WHEN 'acompte' THEN v_prefix := 'ACO';
    ELSE v_prefix := UPPER(LEFT(p_type, 3));
  END CASE;

  INSERT INTO reference_sequences (company_id, type, year, last_number)
  VALUES (p_company_id, p_type, v_year::INT, 1)
  ON CONFLICT (company_id, type, year)
  DO UPDATE SET last_number = reference_sequences.last_number + 1
  RETURNING last_number INTO v_next_number;

  RETURN v_prefix || '-' || v_year || '-' || LPAD(v_next_number::TEXT, 3, '0');
END;
$$ LANGUAGE plpgsql;


-- ============================================================
-- INDEXES
-- ============================================================

-- Clients
CREATE INDEX idx_clients_company ON clients(company_id);
CREATE INDEX idx_clients_status ON clients(company_id, status);
CREATE INDEX idx_clients_pipeline ON clients(company_id, pipeline_stage);
CREATE INDEX idx_clients_search ON clients USING gin(
  (first_name || ' ' || last_name || ' ' || COALESCE(company_name, '')) extensions.gin_trgm_ops
);
CREATE INDEX idx_clients_assigned ON clients(assigned_to);

-- Client Interactions
CREATE INDEX idx_interactions_client ON client_interactions(client_id);
CREATE INDEX idx_interactions_company ON client_interactions(company_id);

-- Projects
CREATE INDEX idx_projects_company ON projects(company_id);
CREATE INDEX idx_projects_client ON projects(client_id);
CREATE INDEX idx_projects_status ON projects(company_id, status);

-- Tasks
CREATE INDEX idx_tasks_company ON tasks(company_id);
CREATE INDEX idx_tasks_project ON tasks(project_id);
CREATE INDEX idx_tasks_assigned ON tasks(assigned_to);
CREATE INDEX idx_tasks_status ON tasks(company_id, status);

-- Devis
CREATE INDEX idx_devis_company ON devis(company_id);
CREATE INDEX idx_devis_client ON devis(client_id);
CREATE INDEX idx_devis_project ON devis(project_id);
CREATE INDEX idx_devis_status ON devis(company_id, status);
CREATE INDEX idx_devis_reference ON devis(company_id, reference);

-- Factures
CREATE INDEX idx_factures_company ON factures(company_id);
CREATE INDEX idx_factures_client ON factures(client_id);
CREATE INDEX idx_factures_devis ON factures(devis_id);
CREATE INDEX idx_factures_status ON factures(company_id, status);
CREATE INDEX idx_factures_due ON factures(due_date) WHERE status NOT IN ('payee', 'annulee');

-- Payments
CREATE INDEX idx_payments_facture ON payments(facture_id);
CREATE INDEX idx_payments_company ON payments(company_id);

-- Events
CREATE INDEX idx_events_company ON events(company_id);
CREATE INDEX idx_events_project ON events(project_id);
CREATE INDEX idx_events_time ON events(company_id, start_time, end_time);

-- Documents
CREATE INDEX idx_documents_company ON documents(company_id);
CREATE INDEX idx_documents_folder ON documents(folder_id);
CREATE INDEX idx_documents_project ON documents(project_id);
CREATE INDEX idx_documents_category ON documents(company_id, category);

-- AI
CREATE INDEX idx_ai_conversations_user ON ai_conversations(user_id);
CREATE INDEX idx_ai_messages_conversation ON ai_messages(conversation_id);

-- Portals
CREATE INDEX idx_portals_token ON client_portals(access_token);
CREATE INDEX idx_portals_company ON client_portals(company_id);
CREATE INDEX idx_portal_messages_portal ON portal_messages(portal_id);

-- Notifications
CREATE INDEX idx_notifications_user ON notifications(user_id);
CREATE INDEX idx_notifications_unread ON notifications(user_id, is_read) WHERE is_read = FALSE;

-- Website
CREATE INDEX idx_website_pages_company ON website_pages(company_id);
CREATE INDEX idx_website_leads_company ON website_leads(company_id);

-- Folders
CREATE INDEX idx_folders_company ON folders(company_id);
CREATE INDEX idx_folders_project ON folders(project_id);
CREATE INDEX idx_folders_parent ON folders(parent_id);


-- ============================================================
-- TRIGGERS — auto update_updated_at
-- ============================================================

CREATE TRIGGER trg_companies_updated_at BEFORE UPDATE ON companies
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER trg_user_profiles_updated_at BEFORE UPDATE ON user_profiles
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER trg_clients_updated_at BEFORE UPDATE ON clients
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER trg_projects_updated_at BEFORE UPDATE ON projects
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER trg_project_phases_updated_at BEFORE UPDATE ON project_phases
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER trg_tasks_updated_at BEFORE UPDATE ON tasks
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER trg_devis_updated_at BEFORE UPDATE ON devis
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER trg_factures_updated_at BEFORE UPDATE ON factures
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER trg_events_updated_at BEFORE UPDATE ON events
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER trg_folders_updated_at BEFORE UPDATE ON folders
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER trg_documents_updated_at BEFORE UPDATE ON documents
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER trg_ai_conversations_updated_at BEFORE UPDATE ON ai_conversations
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER trg_client_portals_updated_at BEFORE UPDATE ON client_portals
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER trg_website_pages_updated_at BEFORE UPDATE ON website_pages
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER trg_suppliers_updated_at BEFORE UPDATE ON suppliers
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER trg_email_templates_updated_at BEFORE UPDATE ON email_templates
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();


-- ============================================================
-- TRIGGER: Auto-update facture amounts on payment
-- ============================================================

CREATE OR REPLACE FUNCTION update_facture_on_payment()
RETURNS TRIGGER AS $$
DECLARE
  v_total_paid DECIMAL(12,2);
  v_total_ttc DECIMAL(12,2);
BEGIN
  SELECT COALESCE(SUM(amount), 0) INTO v_total_paid
  FROM payments WHERE facture_id = COALESCE(NEW.facture_id, OLD.facture_id);

  SELECT total_ttc INTO v_total_ttc
  FROM factures WHERE id = COALESCE(NEW.facture_id, OLD.facture_id);

  UPDATE factures SET
    amount_paid = v_total_paid,
    amount_remaining = v_total_ttc - v_total_paid,
    status = CASE
      WHEN v_total_paid >= v_total_ttc THEN 'payee'
      WHEN v_total_paid > 0 THEN 'partielle'
      ELSE status
    END,
    paid_at = CASE
      WHEN v_total_paid >= v_total_ttc THEN NOW()
      ELSE NULL
    END
  WHERE id = COALESCE(NEW.facture_id, OLD.facture_id);

  RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_payment_update_facture
  AFTER INSERT OR UPDATE OR DELETE ON payments
  FOR EACH ROW EXECUTE FUNCTION update_facture_on_payment();


-- ============================================================
-- TRIGGER: Auto-update devis totals on item change
-- ============================================================

CREATE OR REPLACE FUNCTION update_devis_totals()
RETURNS TRIGGER AS $$
DECLARE
  v_devis_id UUID;
  v_subtotal DECIMAL(12,2);
  v_tva_rate DECIMAL(5,2);
  v_discount_percent DECIMAL(5,2);
BEGIN
  v_devis_id := COALESCE(NEW.devis_id, OLD.devis_id);

  SELECT COALESCE(SUM(quantity * unit_price), 0) INTO v_subtotal
  FROM devis_items WHERE devis_id = v_devis_id;

  SELECT tva_rate, discount_percent INTO v_tva_rate, v_discount_percent
  FROM devis WHERE id = v_devis_id;

  UPDATE devis SET
    subtotal = v_subtotal,
    discount_amount = v_subtotal * (COALESCE(v_discount_percent, 0) / 100),
    tva_amount = (v_subtotal - (v_subtotal * COALESCE(v_discount_percent, 0) / 100)) * (COALESCE(v_tva_rate, 21) / 100),
    total_ttc = (v_subtotal - (v_subtotal * COALESCE(v_discount_percent, 0) / 100)) * (1 + COALESCE(v_tva_rate, 21) / 100)
  WHERE id = v_devis_id;

  RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_devis_items_totals
  AFTER INSERT OR UPDATE OR DELETE ON devis_items
  FOR EACH ROW EXECUTE FUNCTION update_devis_totals();


-- ============================================================
-- TRIGGER: Auto-update facture totals on item change
-- ============================================================

CREATE OR REPLACE FUNCTION update_facture_totals()
RETURNS TRIGGER AS $$
DECLARE
  v_facture_id UUID;
  v_subtotal DECIMAL(12,2);
  v_tva_rate DECIMAL(5,2);
  v_discount_percent DECIMAL(5,2);
  v_amount_paid DECIMAL(12,2);
BEGIN
  v_facture_id := COALESCE(NEW.facture_id, OLD.facture_id);

  SELECT COALESCE(SUM(quantity * unit_price), 0) INTO v_subtotal
  FROM facture_items WHERE facture_id = v_facture_id;

  SELECT tva_rate, discount_percent, amount_paid INTO v_tva_rate, v_discount_percent, v_amount_paid
  FROM factures WHERE id = v_facture_id;

  UPDATE factures SET
    subtotal = v_subtotal,
    discount_amount = v_subtotal * (COALESCE(v_discount_percent, 0) / 100),
    tva_amount = (v_subtotal - (v_subtotal * COALESCE(v_discount_percent, 0) / 100)) * (COALESCE(v_tva_rate, 21) / 100),
    total_ttc = (v_subtotal - (v_subtotal * COALESCE(v_discount_percent, 0) / 100)) * (1 + COALESCE(v_tva_rate, 21) / 100),
    amount_remaining = (v_subtotal - (v_subtotal * COALESCE(v_discount_percent, 0) / 100)) * (1 + COALESCE(v_tva_rate, 21) / 100) - COALESCE(v_amount_paid, 0)
  WHERE id = v_facture_id;

  RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_facture_items_totals
  AFTER INSERT OR UPDATE OR DELETE ON facture_items
  FOR EACH ROW EXECUTE FUNCTION update_facture_totals();


-- ============================================================
-- TRIGGER: Auto-update client stats
-- ============================================================

CREATE OR REPLACE FUNCTION update_client_stats()
RETURNS TRIGGER AS $$
DECLARE
  v_client_id UUID;
BEGIN
  v_client_id := COALESCE(NEW.client_id, OLD.client_id);

  IF v_client_id IS NOT NULL THEN
    UPDATE clients SET
      total_projects = (SELECT COUNT(*) FROM projects WHERE client_id = v_client_id),
      total_revenue = (
        SELECT COALESCE(SUM(f.amount_paid), 0)
        FROM factures f WHERE f.client_id = v_client_id AND f.status IN ('payee', 'partielle')
      )
    WHERE id = v_client_id;
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_projects_update_client_stats
  AFTER INSERT OR UPDATE OR DELETE ON projects
  FOR EACH ROW EXECUTE FUNCTION update_client_stats();

CREATE TRIGGER trg_factures_update_client_stats
  AFTER UPDATE OF amount_paid, status ON factures
  FOR EACH ROW EXECUTE FUNCTION update_client_stats();


-- ============================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================

-- Enable RLS on all tables
ALTER TABLE companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE client_interactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE project_phases ENABLE ROW LEVEL SECURITY;
ALTER TABLE tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE devis ENABLE ROW LEVEL SECURITY;
ALTER TABLE devis_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE factures ENABLE ROW LEVEL SECURITY;
ALTER TABLE facture_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE events ENABLE ROW LEVEL SECURITY;
ALTER TABLE folders ENABLE ROW LEVEL SECURITY;
ALTER TABLE documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE client_portals ENABLE ROW LEVEL SECURITY;
ALTER TABLE portal_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE website_pages ENABLE ROW LEVEL SECURITY;
ALTER TABLE website_leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE email_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE reference_sequences ENABLE ROW LEVEL SECURITY;

-- ============================================================
-- RLS POLICIES
-- ============================================================

-- Companies: users can only see their own company
CREATE POLICY "Users can view their company"
  ON companies FOR SELECT
  USING (id = get_user_company_id());

CREATE POLICY "Admins can update their company"
  ON companies FOR UPDATE
  USING (id = get_user_company_id());

-- User Profiles: users can see colleagues in same company
CREATE POLICY "Users can view company profiles"
  ON user_profiles FOR SELECT
  USING (company_id = get_user_company_id());

CREATE POLICY "Users can update own profile"
  ON user_profiles FOR UPDATE
  USING (id = auth.uid());

CREATE POLICY "Users can insert own profile"
  ON user_profiles FOR INSERT
  WITH CHECK (id = auth.uid());

-- Generic company-scoped policies (macro pattern)
-- Clients
CREATE POLICY "clients_select" ON clients FOR SELECT USING (company_id = get_user_company_id());
CREATE POLICY "clients_insert" ON clients FOR INSERT WITH CHECK (company_id = get_user_company_id());
CREATE POLICY "clients_update" ON clients FOR UPDATE USING (company_id = get_user_company_id());
CREATE POLICY "clients_delete" ON clients FOR DELETE USING (company_id = get_user_company_id());

-- Client Interactions
CREATE POLICY "interactions_select" ON client_interactions FOR SELECT USING (company_id = get_user_company_id());
CREATE POLICY "interactions_insert" ON client_interactions FOR INSERT WITH CHECK (company_id = get_user_company_id());
CREATE POLICY "interactions_update" ON client_interactions FOR UPDATE USING (company_id = get_user_company_id());
CREATE POLICY "interactions_delete" ON client_interactions FOR DELETE USING (company_id = get_user_company_id());

-- Projects
CREATE POLICY "projects_select" ON projects FOR SELECT USING (company_id = get_user_company_id());
CREATE POLICY "projects_insert" ON projects FOR INSERT WITH CHECK (company_id = get_user_company_id());
CREATE POLICY "projects_update" ON projects FOR UPDATE USING (company_id = get_user_company_id());
CREATE POLICY "projects_delete" ON projects FOR DELETE USING (company_id = get_user_company_id());

-- Project Phases (access via project's company)
CREATE POLICY "phases_select" ON project_phases FOR SELECT
  USING (EXISTS (SELECT 1 FROM projects WHERE projects.id = project_phases.project_id AND projects.company_id = get_user_company_id()));
CREATE POLICY "phases_insert" ON project_phases FOR INSERT
  WITH CHECK (EXISTS (SELECT 1 FROM projects WHERE projects.id = project_phases.project_id AND projects.company_id = get_user_company_id()));
CREATE POLICY "phases_update" ON project_phases FOR UPDATE
  USING (EXISTS (SELECT 1 FROM projects WHERE projects.id = project_phases.project_id AND projects.company_id = get_user_company_id()));
CREATE POLICY "phases_delete" ON project_phases FOR DELETE
  USING (EXISTS (SELECT 1 FROM projects WHERE projects.id = project_phases.project_id AND projects.company_id = get_user_company_id()));

-- Tasks
CREATE POLICY "tasks_select" ON tasks FOR SELECT USING (company_id = get_user_company_id());
CREATE POLICY "tasks_insert" ON tasks FOR INSERT WITH CHECK (company_id = get_user_company_id());
CREATE POLICY "tasks_update" ON tasks FOR UPDATE USING (company_id = get_user_company_id());
CREATE POLICY "tasks_delete" ON tasks FOR DELETE USING (company_id = get_user_company_id());

-- Devis
CREATE POLICY "devis_select" ON devis FOR SELECT USING (company_id = get_user_company_id());
CREATE POLICY "devis_insert" ON devis FOR INSERT WITH CHECK (company_id = get_user_company_id());
CREATE POLICY "devis_update" ON devis FOR UPDATE USING (company_id = get_user_company_id());
CREATE POLICY "devis_delete" ON devis FOR DELETE USING (company_id = get_user_company_id());

-- Devis Items (access via devis's company)
CREATE POLICY "devis_items_select" ON devis_items FOR SELECT
  USING (EXISTS (SELECT 1 FROM devis WHERE devis.id = devis_items.devis_id AND devis.company_id = get_user_company_id()));
CREATE POLICY "devis_items_insert" ON devis_items FOR INSERT
  WITH CHECK (EXISTS (SELECT 1 FROM devis WHERE devis.id = devis_items.devis_id AND devis.company_id = get_user_company_id()));
CREATE POLICY "devis_items_update" ON devis_items FOR UPDATE
  USING (EXISTS (SELECT 1 FROM devis WHERE devis.id = devis_items.devis_id AND devis.company_id = get_user_company_id()));
CREATE POLICY "devis_items_delete" ON devis_items FOR DELETE
  USING (EXISTS (SELECT 1 FROM devis WHERE devis.id = devis_items.devis_id AND devis.company_id = get_user_company_id()));

-- Factures
CREATE POLICY "factures_select" ON factures FOR SELECT USING (company_id = get_user_company_id());
CREATE POLICY "factures_insert" ON factures FOR INSERT WITH CHECK (company_id = get_user_company_id());
CREATE POLICY "factures_update" ON factures FOR UPDATE USING (company_id = get_user_company_id());
CREATE POLICY "factures_delete" ON factures FOR DELETE USING (company_id = get_user_company_id());

-- Facture Items
CREATE POLICY "facture_items_select" ON facture_items FOR SELECT
  USING (EXISTS (SELECT 1 FROM factures WHERE factures.id = facture_items.facture_id AND factures.company_id = get_user_company_id()));
CREATE POLICY "facture_items_insert" ON facture_items FOR INSERT
  WITH CHECK (EXISTS (SELECT 1 FROM factures WHERE factures.id = facture_items.facture_id AND factures.company_id = get_user_company_id()));
CREATE POLICY "facture_items_update" ON facture_items FOR UPDATE
  USING (EXISTS (SELECT 1 FROM factures WHERE factures.id = facture_items.facture_id AND factures.company_id = get_user_company_id()));
CREATE POLICY "facture_items_delete" ON facture_items FOR DELETE
  USING (EXISTS (SELECT 1 FROM factures WHERE factures.id = facture_items.facture_id AND factures.company_id = get_user_company_id()));

-- Payments
CREATE POLICY "payments_select" ON payments FOR SELECT USING (company_id = get_user_company_id());
CREATE POLICY "payments_insert" ON payments FOR INSERT WITH CHECK (company_id = get_user_company_id());
CREATE POLICY "payments_update" ON payments FOR UPDATE USING (company_id = get_user_company_id());
CREATE POLICY "payments_delete" ON payments FOR DELETE USING (company_id = get_user_company_id());

-- Events
CREATE POLICY "events_select" ON events FOR SELECT USING (company_id = get_user_company_id());
CREATE POLICY "events_insert" ON events FOR INSERT WITH CHECK (company_id = get_user_company_id());
CREATE POLICY "events_update" ON events FOR UPDATE USING (company_id = get_user_company_id());
CREATE POLICY "events_delete" ON events FOR DELETE USING (company_id = get_user_company_id());

-- Folders
CREATE POLICY "folders_select" ON folders FOR SELECT USING (company_id = get_user_company_id());
CREATE POLICY "folders_insert" ON folders FOR INSERT WITH CHECK (company_id = get_user_company_id());
CREATE POLICY "folders_update" ON folders FOR UPDATE USING (company_id = get_user_company_id());
CREATE POLICY "folders_delete" ON folders FOR DELETE USING (company_id = get_user_company_id());

-- Documents
CREATE POLICY "documents_select" ON documents FOR SELECT USING (company_id = get_user_company_id());
CREATE POLICY "documents_insert" ON documents FOR INSERT WITH CHECK (company_id = get_user_company_id());
CREATE POLICY "documents_update" ON documents FOR UPDATE USING (company_id = get_user_company_id());
CREATE POLICY "documents_delete" ON documents FOR DELETE USING (company_id = get_user_company_id());

-- AI Conversations
CREATE POLICY "ai_conv_select" ON ai_conversations FOR SELECT USING (company_id = get_user_company_id());
CREATE POLICY "ai_conv_insert" ON ai_conversations FOR INSERT WITH CHECK (company_id = get_user_company_id());
CREATE POLICY "ai_conv_update" ON ai_conversations FOR UPDATE USING (company_id = get_user_company_id());
CREATE POLICY "ai_conv_delete" ON ai_conversations FOR DELETE USING (company_id = get_user_company_id());

-- AI Messages
CREATE POLICY "ai_msg_select" ON ai_messages FOR SELECT
  USING (EXISTS (SELECT 1 FROM ai_conversations WHERE ai_conversations.id = ai_messages.conversation_id AND ai_conversations.company_id = get_user_company_id()));
CREATE POLICY "ai_msg_insert" ON ai_messages FOR INSERT
  WITH CHECK (EXISTS (SELECT 1 FROM ai_conversations WHERE ai_conversations.id = ai_messages.conversation_id AND ai_conversations.company_id = get_user_company_id()));

-- Client Portals
CREATE POLICY "portals_select" ON client_portals FOR SELECT USING (company_id = get_user_company_id());
CREATE POLICY "portals_insert" ON client_portals FOR INSERT WITH CHECK (company_id = get_user_company_id());
CREATE POLICY "portals_update" ON client_portals FOR UPDATE USING (company_id = get_user_company_id());
CREATE POLICY "portals_delete" ON client_portals FOR DELETE USING (company_id = get_user_company_id());

-- Portal access by token (for public portal pages)
CREATE POLICY "portal_public_select" ON client_portals FOR SELECT
  USING (TRUE);  -- Token validation happens in app code

CREATE POLICY "portal_msg_public_select" ON portal_messages FOR SELECT
  USING (TRUE);  -- Scoped by portal_id in app code

CREATE POLICY "portal_msg_insert" ON portal_messages FOR INSERT
  WITH CHECK (TRUE);  -- Clients can send messages

-- Notifications
CREATE POLICY "notif_select" ON notifications FOR SELECT
  USING (user_id = auth.uid());
CREATE POLICY "notif_insert" ON notifications FOR INSERT
  WITH CHECK (company_id = get_user_company_id());
CREATE POLICY "notif_update" ON notifications FOR UPDATE
  USING (user_id = auth.uid());

-- Website Pages
CREATE POLICY "website_pages_select" ON website_pages FOR SELECT USING (company_id = get_user_company_id());
CREATE POLICY "website_pages_insert" ON website_pages FOR INSERT WITH CHECK (company_id = get_user_company_id());
CREATE POLICY "website_pages_update" ON website_pages FOR UPDATE USING (company_id = get_user_company_id());
CREATE POLICY "website_pages_delete" ON website_pages FOR DELETE USING (company_id = get_user_company_id());

-- Website Leads
CREATE POLICY "website_leads_select" ON website_leads FOR SELECT USING (company_id = get_user_company_id());
CREATE POLICY "website_leads_insert" ON website_leads FOR INSERT WITH CHECK (TRUE);

-- Reports
CREATE POLICY "reports_select" ON reports FOR SELECT USING (company_id = get_user_company_id());
CREATE POLICY "reports_insert" ON reports FOR INSERT WITH CHECK (company_id = get_user_company_id());
CREATE POLICY "reports_delete" ON reports FOR DELETE USING (company_id = get_user_company_id());

-- Email Templates
CREATE POLICY "email_tpl_select" ON email_templates FOR SELECT USING (company_id = get_user_company_id());
CREATE POLICY "email_tpl_insert" ON email_templates FOR INSERT WITH CHECK (company_id = get_user_company_id());
CREATE POLICY "email_tpl_update" ON email_templates FOR UPDATE USING (company_id = get_user_company_id());
CREATE POLICY "email_tpl_delete" ON email_templates FOR DELETE USING (company_id = get_user_company_id());

-- Suppliers
CREATE POLICY "suppliers_select" ON suppliers FOR SELECT USING (company_id = get_user_company_id());
CREATE POLICY "suppliers_insert" ON suppliers FOR INSERT WITH CHECK (company_id = get_user_company_id());
CREATE POLICY "suppliers_update" ON suppliers FOR UPDATE USING (company_id = get_user_company_id());
CREATE POLICY "suppliers_delete" ON suppliers FOR DELETE USING (company_id = get_user_company_id());

-- Reference Sequences
CREATE POLICY "ref_seq_select" ON reference_sequences FOR SELECT USING (company_id = get_user_company_id());
CREATE POLICY "ref_seq_insert" ON reference_sequences FOR INSERT WITH CHECK (company_id = get_user_company_id());
CREATE POLICY "ref_seq_update" ON reference_sequences FOR UPDATE USING (company_id = get_user_company_id());


-- ============================================================
-- REALTIME SUBSCRIPTIONS
-- ============================================================

ALTER PUBLICATION supabase_realtime ADD TABLE notifications;
ALTER PUBLICATION supabase_realtime ADD TABLE portal_messages;
ALTER PUBLICATION supabase_realtime ADD TABLE tasks;
ALTER PUBLICATION supabase_realtime ADD TABLE events;


-- ============================================================
-- STORAGE BUCKETS
-- ============================================================

INSERT INTO storage.buckets (id, name, public) VALUES ('documents', 'documents', false);
INSERT INTO storage.buckets (id, name, public) VALUES ('photos', 'photos', false);
INSERT INTO storage.buckets (id, name, public) VALUES ('avatars', 'avatars', true);
INSERT INTO storage.buckets (id, name, public) VALUES ('pdfs', 'pdfs', false);
INSERT INTO storage.buckets (id, name, public) VALUES ('website', 'website', true);

-- Storage policies
CREATE POLICY "auth_upload" ON storage.objects FOR INSERT
  WITH CHECK (auth.role() = 'authenticated');

CREATE POLICY "auth_read" ON storage.objects FOR SELECT
  USING (auth.role() = 'authenticated');

CREATE POLICY "public_read" ON storage.objects FOR SELECT
  USING (bucket_id IN ('avatars', 'website'));

CREATE POLICY "auth_update" ON storage.objects FOR UPDATE
  USING (auth.role() = 'authenticated');

CREATE POLICY "auth_delete" ON storage.objects FOR DELETE
  USING (auth.role() = 'authenticated');
