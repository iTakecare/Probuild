import type { ModuleDef } from "@/modules/types";
import { fr } from "./fr";
import { TokenPage } from "./TokenPage";
import { MemberSpace } from "./MemberSpace";

import { ExchangesTab } from "./ExchangesTab";

const portail: ModuleDef = {
  key: "portail",
  projectTabs: [{ key: "echanges", labelKey: "portail.tab", component: ExchangesTab, order: 70 }],
  publicRoutes: [
    // Lien à jeton (§ 9.5) : /p/<jeton> ouvre UNE action, sans compte.
    { path: "p/:token", element: <TokenPage /> },
    // Espace des intervenants qui ont un compte (client, architecte, sous-traitant, ouvrier…) : vues portal_*.
    { path: "espace/*", element: <MemberSpace /> },
  ],
  fr,
};
export default portail;
