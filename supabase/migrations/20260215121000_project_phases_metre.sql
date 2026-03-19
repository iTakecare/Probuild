-- ============================================================
-- ProBuild SaaS — Metre IA storage on lots (project_phases)
--
-- Goal: let Metre IA "feed" lots directly, without extra tables:
-- each lot stores its latest metré snapshot in JSONB.
-- Full history stays available via reports.content.
-- ============================================================

ALTER TABLE project_phases
  ADD COLUMN IF NOT EXISTS metre JSONB DEFAULT '{}'::jsonb;

