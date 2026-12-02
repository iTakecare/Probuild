/** Page « Consultations » de l'entreprise : tous les appels d'offres, la bibliothèque de clauses, le modèle d'interfaces, les documents des sous-traitants. */
import { useMemo, useState } from "react";
import { Link, Route, Routes } from "react-router-dom";
import { AlarmClock, Send } from "lucide-react";
import { t } from "@/i18n";
import { useCurrentOrg, useOrg } from "@/app/org";
import { useProjects } from "@/app/api";
import { Badge, EmptyState, ErrorNote, PageHeader, Spinner } from "@/components/ui";
import { fmtDateTime } from "@/lib/format";
import { useInvitationsOf, useOrgTenders } from "./api";
import { isOverdue, reminderDue } from "./logic";
import { SubNav, TENDER_TONE } from "./shared";
import { TENDER_STATUSES, type TenderStatus } from "./types";
import { Clauses } from "./Clauses";
import { InterfaceMatrix } from "./Interfaces";
import { OrgCompliance } from "./Compliance";

export function OrgPage() {
  const org = useCurrentOrg();
  const { canSeeCosts } = useOrg();
  const base = "/app/consultations";
  if (!canSeeCosts) return <EmptyState title={t("common.notAvailable")} />;
  return (
    <>
      <PageHeader title={t("consultations.title")} subtitle={t("consultations.subtitle")} />
      <SubNav
        links={[
          { to: base, label: t("consultations.sub.tenders"), end: true },
          { to: `${base}/clauses`, label: t("consultations.sub.clauses") },
          { to: `${base}/interfaces`, label: t("consultations.sub.interfacesModel") },
          { to: `${base}/documents`, label: t("consultations.sub.documentsOrg") },
        ]}
      />
      <Routes>
        <Route index element={<AllTenders orgId={org.id} />} />
        <Route path="clauses" element={<Clauses orgId={org.id} />} />
        <Route path="interfaces" element={<InterfaceMatrix orgId={org.id} projectId={null} />} />
        <Route path="documents" element={<OrgCompliance orgId={org.id} />} />
      </Routes>
    </>
  );
}

function AllTenders({ orgId }: { orgId: string }) {
  const tenders = useOrgTenders(orgId);
  const projects = useProjects(orgId);
  const ids = useMemo(() => (tenders.data ?? []).map((x) => x.id), [tenders.data]);
  const invitations = useInvitationsOf(orgId, ids);
  const [status, setStatus] = useState<TenderStatus | "all" | "open">("open");

  const projectById = new Map((projects.data ?? []).map((p) => [p.id, p]));
  const list = (tenders.data ?? []).filter((x) => (status === "all" ? true : status === "open" ? x.status === "draft" || x.status === "sent" || x.status === "closed" : x.status === status));

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-sm text-muted">{t("consultations.orgIntro")}</p>
        <select className="input w-auto" value={status} onChange={(e) => setStatus(e.target.value as typeof status)} aria-label={t("common.status")}>
          <option value="open">{t("consultations.filterOpen")}</option>
          <option value="all">{t("common.all")}</option>
          {TENDER_STATUSES.map((s) => (
            <option key={s} value={s}>
              {t(`consultations.statuses.${s}`)}
            </option>
          ))}
        </select>
      </div>
      <ErrorNote error={tenders.error} />
      {tenders.isLoading ? (
        <Spinner />
      ) : list.length === 0 ? (
        <EmptyState icon={<Send className="h-8 w-8" />} title={(tenders.data ?? []).length === 0 ? t("consultations.empty") : t("consultations.emptyFiltered")} body={(tenders.data ?? []).length === 0 ? t("consultations.orgEmptyBody") : undefined} />
      ) : (
        <div className="card divide-y divide-line/70 overflow-hidden">
          {list.map((tender) => {
            const inv = (invitations.data ?? []).filter((i) => i.tender_id === tender.id);
            const answered = inv.filter((i) => ["submitted", "awarded", "not_retained"].includes(i.status)).length;
            const due = inv.filter((i) => reminderDue(tender, i)).length;
            const project = projectById.get(tender.project_id);
            return (
              <Link key={tender.id} to={`/app/chantiers/${tender.project_id}/consultations/ao/${tender.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4 transition-colors hover:bg-surface-2/60">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate font-medium">{tender.title}</span>
                    <Badge tone={TENDER_TONE[tender.status]}>{t(`consultations.statuses.${tender.status}`)}</Badge>
                    {isOverdue(tender) && <Badge tone="warn">{t("consultations.deadlinePassed")}</Badge>}
                    {due > 0 && (
                      <Badge tone="warn">
                        <AlarmClock className="mr-1 h-3 w-3" />
                        {t("consultations.remindersDue", { n: due })}
                      </Badge>
                    )}
                  </div>
                  <div className="mt-1 flex flex-wrap gap-x-3 text-xs text-muted">
                    {project && <span>{[project.code, project.name].filter(Boolean).join(" · ")}</span>}
                    {tender.number && <span className="num">{tender.number}</span>}
                    {tender.deadline && <span>{t("consultations.deadlineOn", { date: fmtDateTime(tender.deadline) })}</span>}
                  </div>
                </div>
                <div className="text-right text-xs text-muted">
                  <div className="num text-sm font-semibold text-fg">{t("consultations.answersCount", { n: answered, total: inv.length })}</div>
                  {t("consultations.answersLabel")}
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </>
  );
}
