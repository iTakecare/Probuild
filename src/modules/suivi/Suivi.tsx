/** Onglet « Suivi » d'un chantier : avancement, réserves, journal, réceptions, check-lists, présences. */
import { useState } from "react";
import type { ProjectTabProps } from "@/modules/types";
import { TabBar, tabClass } from "@/components/ui";
import { t } from "@/i18n";
import { AttendancePanel } from "./AttendancePanel";
import { ChecklistsPanel } from "./ChecklistsPanel";
import { JournalPanel } from "./JournalPanel";
import { ProgressPanel } from "./ProgressPanel";
import { ReceptionsPanel } from "./ReceptionsPanel";
import { ReservesPanel } from "./ReservesPanel";

const VIEWS = ["journal", "progress", "reserves", "receptions", "checklists", "attendance"] as const;
type View = (typeof VIEWS)[number];
const LS = "buildflow.suivi.view";

export function Suivi({ project }: ProjectTabProps) {
  const [view, setViewState] = useState<View>(() => {
    try {
      const saved = localStorage.getItem(LS) as View | null;
      return saved && VIEWS.includes(saved) ? saved : "journal";
    } catch {
      return "journal";
    }
  });
  const setView = (v: View) => {
    setViewState(v);
    try {
      localStorage.setItem(LS, v);
    } catch {
      // stockage indisponible : le choix n'est pas retenu
    }
  };
  return (
    <div>
      <TabBar>
        {VIEWS.map((v) => (
          <button key={v} type="button" className={tabClass(view === v)} onClick={() => setView(v)}>
            {t(`suivi.view.${v}`)}
          </button>
        ))}
      </TabBar>
      {view === "journal" && <JournalPanel project={project} />}
      {view === "progress" && <ProgressPanel project={project} />}
      {view === "reserves" && <ReservesPanel project={project} />}
      {view === "receptions" && <ReceptionsPanel project={project} />}
      {view === "checklists" && <ChecklistsPanel project={project} />}
      {view === "attendance" && <AttendancePanel project={project} />}
    </div>
  );
}
