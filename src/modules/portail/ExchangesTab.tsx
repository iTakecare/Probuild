/** Onglet « Échanges » de la fiche chantier : messages, validations, PV de réunion, choix des finitions, notifications. */
import { Link, useParams } from "react-router-dom";
import type { ProjectTabProps } from "@/modules/types";
import { t } from "@/i18n";
import { useAuth } from "@/app/auth";
import { TabBar, tabClass } from "@/components/ui";
import { useNotifications } from "./api";
import { MessagesPanel } from "./MessagesPanel";
import { ValidationsPanel } from "./ValidationsPanel";
import { MinutesPanel } from "./MinutesPanel";
import { ChoicesPanel } from "./ChoicesPanel";
import { NotificationsPanel } from "./Notifications";

const SECTIONS = ["messages", "validations", "pv", "choix", "notifications"] as const;
type Section = (typeof SECTIONS)[number];

export function ExchangesTab({ project }: ProjectTabProps) {
  const { userId } = useAuth();
  const rest = useParams()["*"] ?? "";
  const section: Section = (SECTIONS as readonly string[]).includes(rest.split("/")[0]) ? (rest.split("/")[0] as Section) : "messages";
  const unread = (useNotifications(userId, project.id).data ?? []).filter((n) => !n.read_at).length;
  const base = `/app/chantiers/${project.id}/echanges`;
  return (
    <div>
      <TabBar>
        {SECTIONS.map((s) => (
          <Link key={s} to={s === "messages" ? base : `${base}/${s}`} className={tabClass(section === s)}>
            {t(`portail.sections.${s}`)}
            {s === "notifications" && unread > 0 && <span className="num ml-1.5 rounded-full bg-accent px-1.5 py-px text-[11px] font-semibold text-white">{unread}</span>}
          </Link>
        ))}
      </TabBar>
      {section === "messages" && <MessagesPanel project={project} />}
      {section === "validations" && <ValidationsPanel project={project} />}
      {section === "pv" && <MinutesPanel project={project} />}
      {section === "choix" && <ChoicesPanel project={project} />}
      {section === "notifications" && <NotificationsPanel projectId={project.id} />}
    </div>
  );
}
