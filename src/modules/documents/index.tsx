import { useState } from "react";
import type { ModuleDef, ProjectTabProps } from "@/modules/types";
import { t } from "@/i18n";
import { TabBar, tabClass } from "@/components/ui";
import { fr } from "./fr";
import { DocumentsPanel } from "./DocumentsPanel";
import { PlansPanel } from "./PlansPanel";
import { HandoverPanel } from "./HandoverPanel";

const SECTIONS = ["docs", "plans", "handover"] as const;

/** Onglet « Documents » de la fiche chantier : documents par dossier, plans et points sur plan, dossier de fin de chantier. */
function DocumentsTab({ project }: ProjectTabProps) {
  const [section, setSection] = useState<(typeof SECTIONS)[number]>("docs");
  return (
    <div>
      <TabBar>
        {SECTIONS.map((s) => (
          <button key={s} type="button" className={tabClass(section === s)} onClick={() => setSection(s)}>
            {t(`documents.sections.${s}`)}
          </button>
        ))}
      </TabBar>
      {section === "docs" && <DocumentsPanel project={project} />}
      {section === "plans" && <PlansPanel project={project} />}
      {section === "handover" && <HandoverPanel project={project} />}
    </div>
  );
}

const documents: ModuleDef = {
  key: "documents",
  projectTabs: [{ key: "documents", labelKey: "documents.tab", component: DocumentsTab, order: 60 }],
  fr,
};
export default documents;
