-- ============================================================
-- ProBuild SaaS — Project rollups from lots (project_phases)
--
-- Goal: avoid double saisie and keep KPIs coherent:
-- - projects.spent = SUM(project_phases.spent)
-- - projects.progress = AVG(project_phases.progress)
-- ============================================================

CREATE OR REPLACE FUNCTION rollup_project_from_phases(p_project_id uuid)
RETURNS void AS $$
DECLARE
  v_spent DECIMAL(12,2);
  v_progress INT;
BEGIN
  SELECT COALESCE(SUM(spent), 0) INTO v_spent
  FROM project_phases
  WHERE project_id = p_project_id;

  SELECT COALESCE(ROUND(AVG(progress))::int, 0) INTO v_progress
  FROM project_phases
  WHERE project_id = p_project_id;

  UPDATE projects
  SET
    spent = v_spent,
    progress = v_progress
  WHERE id = p_project_id;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION trg_rollup_project_from_phases()
RETURNS TRIGGER AS $$
BEGIN
  IF (TG_OP = 'INSERT') THEN
    PERFORM rollup_project_from_phases(NEW.project_id);
    RETURN NEW;
  ELSIF (TG_OP = 'UPDATE') THEN
    PERFORM rollup_project_from_phases(NEW.project_id);
    IF (OLD.project_id IS DISTINCT FROM NEW.project_id) THEN
      PERFORM rollup_project_from_phases(OLD.project_id);
    END IF;
    RETURN NEW;
  ELSIF (TG_OP = 'DELETE') THEN
    PERFORM rollup_project_from_phases(OLD.project_id);
    RETURN OLD;
  END IF;

  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_project_phases_rollup ON project_phases;
CREATE TRIGGER trg_project_phases_rollup
AFTER INSERT OR UPDATE OR DELETE ON project_phases
FOR EACH ROW EXECUTE FUNCTION trg_rollup_project_from_phases();

