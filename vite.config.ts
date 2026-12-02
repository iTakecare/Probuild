import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import fs from "fs";
import { createHash } from "crypto";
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

/**
 * Service worker (/sw.js) : émis à chaque construction à partir de src/lib/offline/sw.template.js, avec la liste des
 * fichiers de la version (pour ouvrir l'application sans réseau) et un identifiant qui change à chaque version.
 * Le moteur du lecteur PDF (plus d'un mégaoctet) n'est pas gardé d'avance : il l'est à sa première utilisation.
 */
function serviceWorker(): Plugin {
  return {
    name: "service-worker",
    apply: "build",
    generateBundle(_options, bundle) {
      const assets = Object.values(bundle)
        .filter((f) => f.fileName.startsWith("assets/") && !f.fileName.endsWith(".map") && !/pdf\.worker/.test(f.fileName))
        .map((f) => `/${f.fileName}`)
        .sort();
      const build = createHash("sha256").update(`${pkgVersion()}|${assets.join("|")}`).digest("hex").slice(0, 12);
      const template = fs.readFileSync(path.resolve(__dirname, "src/lib/offline/sw.template.js"), "utf8");
      this.emitFile({ type: "asset", fileName: "sw.js", source: template.replace('"__BUILD__"', JSON.stringify(build)).replace("__PRECACHE__", JSON.stringify(assets)) });
    },
  };
}

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(pkgVersion()) },
  server: { host: "::", port: 8082 },
  plugins: [react(), versionJson(), serviceWorker()],
  resolve: { alias: { "@": path.resolve(__dirname, "./src") } },
});
