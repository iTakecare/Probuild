import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { t } from "@/i18n";
import { useOrg } from "@/app/org";
import { EmptyState, PageHeader } from "@/components/ui";
import { ProjectForm } from "@/app/pages/ProjectForm";

export function ProjectNew() {
  const navigate = useNavigate();
  const { canEdit } = useOrg();
  return (
    <>
      <PageHeader
        title={t("projects.new")}
        back={
          <Link to="/app/chantiers" className="mb-1 inline-flex items-center gap-1 text-xs text-muted hover:text-fg">
            <ArrowLeft className="h-3.5 w-3.5" />
            {t("projects.title")}
          </Link>
        }
      />
      {canEdit ? (
        <div className="card max-w-3xl p-6">
          <ProjectForm onSaved={(p) => navigate(`/app/chantiers/${p.id}`)} onCancel={() => navigate("/app/chantiers")} />
        </div>
      ) : (
        <EmptyState title={t("common.notAvailable")} />
      )}
    </>
  );
}
