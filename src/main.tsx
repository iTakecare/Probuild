import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "./index.css";
// Le registre enregistre les traductions du socle et des modules : à importer avant tout rendu.
import { modulePublicRoutes } from "@/modules/registry";
import { AuthProvider } from "@/app/auth";
import { AppRoot } from "@/app/AppRoot";
import { Login } from "@/app/pages/Login";

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false } },
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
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
