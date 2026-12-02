import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import fs from "fs";
import type { Plugin } from "vite";

/**
 * Version de l'application (package.json), émise dans /version.json à chaque construction : l'application ouverte
 * la relit de temps en temps et propose de s'actualiser quand une version plus récente a été déployée.
 */
const pkgVersion = () => (JSON.parse(fs.readFileSync(path.resolve(__dirname, "package.json"), "utf8")).version as string) ?? "0.0.0";
function versionJson(): Plugin {
  return {
    name: "version-json",
    generateBundle() {
      this.emitFile({ type: "asset", fileName: "version.json", source: JSON.stringify({ version: pkgVersion() }) });
    },
    configureServer(server) {
      server.middlewares.use("/version.json", (_req, res) => {
        res.setHeader("Content-Type", "application/json");
        res.setHeader("Cache-Control", "no-store");
        res.end(JSON.stringify({ version: pkgVersion() }));
      });
    },
  };
}

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(pkgVersion()) },
  server: { host: "::", port: 8082 },
  plugins: [react(), versionJson()],
  resolve: { alias: { "@": path.resolve(__dirname, "./src") } },
});
