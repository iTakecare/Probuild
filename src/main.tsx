import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "./index.css";
import { startTheme } from "@/lib/theme";
import { pruneDrafts } from "@/lib/formDraft";
// Le registre enregistre les traductions du socle et des modules : à importer avant tout rendu.
import { modulePublicRoutes } from "@/modules/registry";
import { AuthProvider } from "@/app/auth";
import { AppRoot } from "@/app/AppRoot";
import { Login } from "@/app/pages/Login";
import { isNetworkError, reportNetworkFailure, startNet } from "@/lib/offline/net";
import { OFFLINE_GC_TIME, persistQueries, restoreQueries } from "@/lib/offline/persist";
import { startOutbox } from "@/lib/offline/outbox";
import { registerServiceWorker } from "@/lib/offline/sw";
import { OfflineBadge } from "@/lib/offline/OfflineBadge";

// Usage sur chantier sans réseau (src/lib/offline/) : l'état du réseau pilote React Query, les écrans consultés sont
// copiés sur l'appareil pour le compte connecté, et ce qui est saisi sans réseau attend dans une file d'envoi.
// Apparence (automatique, claire, sombre) : appliquée avant le premier rendu, pour ne pas afficher un écran clair puis sombre.
startTheme();
pruneDrafts();
startNet();
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: OFFLINE_GC_TIME,
      refetchOnWindowFocus: false,
      // Une requête qui n'atteint pas le serveur n'est pas une erreur à afficher : l'application passe hors connexion,
      // l'écran garde ce qu'il a, et la lecture reprend au retour du réseau.
      retry: (failures, error) => {
        if (isNetworkError(error)) {
          reportNetworkFailure();
          return failures < 4;
        }
        return failures < 1;
      },
    },
  },
});
persistQueries(queryClient);
startOutbox({ onSent: (keys) => keys.forEach((queryKey) => void queryClient.invalidateQueries({ queryKey })) });
registerServiceWorker();

const render = () =>
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <BrowserRouter>
            <OfflineBadge />
            <Routes>
              <Route path="/" element={<Navigate to="/app" replace />} />
              <Route path="/login" element={<Login />} />
              {modulePublicRoutes.map((r) => (
                <Route key={r.path} path={`/${r.path}`} element={r.element} />
              ))}
              <Route path="/app/*" element={<AppRoot />} />
              <Route path="*" element={<Navigate to="/app" replace />} />
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </QueryClientProvider>
    </StrictMode>,
  );

// La copie locale est relue avant le premier rendu (au plus 600 ms) : hors connexion, les écrans s'ouvrent déjà remplis.
void restoreQueries(queryClient).finally(render);
