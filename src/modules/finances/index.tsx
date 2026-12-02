import { useSearchParams } from "react-router-dom";
import { Wallet } from "lucide-react";
import { TabBar, tabClass } from "@/components/ui";
import { t } from "@/i18n";
import { useOrg } from "@/app/org";
import type { ModuleDef, ProjectTabProps } from "@/modules/types";
import { fr } from "./fr";
import { Overview } from "./Overview";
import { ChangeOrders } from "./ChangeOrders";
import { Invoices } from "./Invoices";
import { SupplierInvoices } from "./SupplierInvoices";
import { CompanyFinances } from "./Company";

type View = "synthese" | "avenants" | "factures" | "recues";

/** Onglet Finances d'un chantier : la vue se choisit par ?vue=… (lien direct depuis Overlane et depuis l'échéancier). */
function ProjectFinances({ project }: ProjectTabProps) {
  const { canSeeInvoicing, canSeeCosts } = useOrg();
  const [params, setParams] = useSearchParams();
  const views: { key: View; label: string; show: boolean }[] = [
    { key: "synthese", label: t("finances.view.overview"), show: canSeeCosts },
    { key: "avenants", label: t("finances.view.changeOrders"), show: true },
    { key: "factures", label: t("finances.view.invoices"), show: canSeeInvoicing },
    { key: "recues", label: t("finances.view.supplier"), show: canSeeCosts },
  ];
  const visible = views.filter((v) => v.show);
  const current = visible.find((v) => v.key === params.get("vue"))?.key ?? visible[0].key;
  return (
    <div>
      <TabBar>
        {visible.map((v) => (
          <button key={v.key} type="button" className={tabClass(current === v.key)} onClick={() => setParams({ vue: v.key }, { replace: true })}>
            {v.label}
          </button>
        ))}
      </TabBar>
      {current === "synthese" && <Overview project={project} />}
      {current === "avenants" && <ChangeOrders project={project} />}
      {current === "factures" && <Invoices project={project} />}
      {current === "recues" && <SupplierInvoices project={project} />}
    </div>
  );
}

const finances: ModuleDef = {
  key: "finances",
  nav: [{ to: "/app/finances", labelKey: "finances.nav", icon: Wallet, order: 60, roles: ["admin", "works_manager", "accountant"] }],
  routes: [{ path: "finances/*", element: <CompanyFinances /> }],
  projectTabs: [{ key: "finances", labelKey: "finances.tab", component: ProjectFinances, order: 50, roles: ["admin", "works_manager", "accountant"] }],
  fr,
};

export default finances;
