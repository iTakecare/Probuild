/** Onglet « Consultations » de la fiche chantier : appels d'offres, bons de commande, matrice des interfaces, documents exigés. */
import { useMemo, useState } from "react";
import { Link, Route, Routes } from "react-router-dom";
import { AlarmClock, Plus, Send } from "lucide-react";
import { t } from "@/i18n";
import { useOrg } from "@/app/org";
import { useLots, usePartners } from "@/app/api";
import { useCurrentOrg } from "@/app/org";
import type { ProjectTabProps } from "@/modules/types";
import type { Project } from "@/domain/types";
import { Badge, EmptyState, ErrorNote, Spinner } from "@/components/ui";
import { fmtDateTime } from "@/lib/format";
import { useInvitationsOf, useProjectTenders } from "./api";
import { isOverdue, reminderDue } from "./logic";
import { SubNav, TENDER_TONE } from "./shared";
import { TenderForm } from "./TenderForm";
import { TenderDetail } from "./TenderDetail";
import { Orders } from "./Orders";
import { InterfaceMatrix } from "./Interfaces";
import { ProjectCompliance } from "./Compliance";

export function ProjectTab({ project }: ProjectTabProps) {
  const { canSeeCosts } = useOrg();
  const base = `/app/chantiers/${project.id}/consultations`;
  if (!canSeeCosts) return <EmptyState title={t("common.notAvailable")} />;
  return (
    <Routes>
      <Route path="ao/:tenderId" element={<TenderDetail project={project} base={base} />} />
      <Route path="*" element={<Home project={project} base={base} />} />
    </Routes>
  );
}

function Home({ project, base }: { project: Project; base: string }) {
  return (
    <>
      <SubNav
        links={[
          { to: base, label: t("consultations.sub.tenders"), end: true },
          { to: `${base}/commandes`, label: t("consultations.sub.orders") },
          { to: `${base}/interfaces`, label: t("consultations.sub.interfaces") },
          { to: `${base}/documents`, label: t("consultations.sub.documents") },
        ]}
      />
      <Routes>
        <Route index element={<Tenders project={project} base={base} />} />
        <Route path="commandes" element={<Orders project={project} />} />
        <Route path="interfaces" element={<InterfaceMatrix orgId={project.org_id} projectId={project.id} />} />
        <Route path="documents" element={<ProjectCompliance project={project} />} />
      </Routes>
    </>
  );
}

function Tenders({ project, base }: { project: Project; base: string }) {
  const org = useCurrentOrg();
  const { canEditCosts } = useOrg();
  const tenders = useProjectTenders(project.id);
  const lots = useLots(project.id);
  const partners = usePartners(org.id);
  const ids = useMemo(() => (tenders.data ?? []).map((x) => x.id), [tenders.data]);
  const invitations = useInvitationsOf(project.id, ids);
  const [creating, setCreating] = useState(false);

  const lotName = new Map((lots.data ?? []).map((l) => [l.id, [l.code, l.name].filter(Boolean).join(" · ")]));
  const partnerName = new Map((partners.data ?? []).map((p) => [p.id, p.name]));

  const newButton = canEditCosts && (
    <button type="button" className="btn-accent" onClick={() => setCreating(true)}>
      <Plus className="h-4 w-4" />
      {t("consultations.new")}
    </button>
  );

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-sm text-muted">{t("consultations.intro")}</p>
        {newButton}
      </div>
      <ErrorNote error={tenders.error} />
      {tenders.isLoading ? (
        <Spinner />
      ) : (tenders.data ?? []).length === 0 ? (
        <EmptyState icon={<Send className="h-8 w-8" />} title={t("consultations.empty")} body={t("consultations.emptyBody")} action={newButton || undefined} />
      ) : (
        <div className="card divide-y divide-line/70 overflow-hidden">
          {(tenders.data ?? []).map((tender) => {
            const inv = (invitations.data ?? []).filter((i) => i.tender_id === tender.id);
            const answered = inv.filter((i) => ["submitted", "awarded", "not_retained"].includes(i.status)).length;
            const due = inv.filter((i) => reminderDue(tender, i)).length;
            const winner = inv.find((i) => i.status === "awarded");
            return (
              <Link key={tender.id} to={`${base}/ao/${tender.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4 transition-colors hover:bg-surface-2/60">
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
                    {tender.number && <span className="num">{tender.number}</span>}
                    {tender.lot_id && lotName.get(tender.lot_id) && <span>{lotName.get(tender.lot_id)}</span>}
                    {tender.deadline && <span>{t("consultations.deadlineOn", { date: fmtDateTime(tender.deadline) })}</span>}
                    {winner && <span>{t("consultations.awardedTo", { name: partnerName.get(winner.partner_id) ?? "—" })}</span>}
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
      {creating && <TenderForm project={project} existingCount={(tenders.data ?? []).length} base={base} onClose={() => setCreating(false)} />}
    </>
  );
}
