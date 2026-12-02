// Vérifie que chaque clé t("…") écrite en dur dans src/ existe dans un dictionnaire français.
//   node scripts/check-i18n.mjs
import fs from "node:fs";
import path from "node:path";

const files = [];
const walk = (dir) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.tsx?$/.test(e.name)) files.push(p);
  }
};
walk("src");

// Clés déclarées : on aplatit les objets littéraux de src/i18n/fr.ts et src/modules/*/fr.ts (lecture simple, sans exécuter le TypeScript).
const declared = new Set();
const flatten = (file, ns) => {
  const src = fs.readFileSync(file, "utf8");
  const body = src.slice(src.indexOf("= {") + 2);
  const stack = ns ? [ns] : [];
  for (const line of body.split("\n")) {
    const inline = line.match(/^\s*"?([\w]+)"?:\s*\{(.*)\}\s*,?\s*$/);
    if (inline) {
      for (const m of inline[2].matchAll(/"?(\w+)"?:\s*"/g)) declared.add([...stack, inline[1], m[1]].join("."));
      continue;
    }
    const open = line.match(/^\s*"?([\w]+)"?:\s*\{\s*$/);
    if (open) { stack.push(open[1]); continue; }
    if (/^\s*\},?\s*$/.test(line)) { stack.pop(); continue; }
    const leaf = line.match(/^\s*"?([\w]+)"?:\s*["`]/);
    if (leaf) declared.add([...stack, leaf[1]].join("."));
  }
};
flatten("src/i18n/fr.ts", "");
for (const m of fs.readdirSync("src/modules", { withFileTypes: true })) {
  const f = path.join("src/modules", m.name, "fr.ts");
  if (m.isDirectory() && fs.existsSync(f)) flatten(f, m.name);
}

let missing = 0;
for (const f of files) {
  if (f.endsWith(path.join("i18n", "index.ts"))) continue; // exemples en commentaire
  const src = fs.readFileSync(f, "utf8");
  for (const m of src.matchAll(/\bt\(\s*"([a-zA-Z0-9_.]+)"/g)) {
    if (!declared.has(m[1])) { console.log(`${f}: clé absente « ${m[1]} »`); missing++; }
  }
  for (const m of src.matchAll(/(?:labelKey|titleKey):\s*"([a-zA-Z0-9_.]+)"|titleKey="([a-zA-Z0-9_.]+)"/g)) {
    const k = m[1] ?? m[2];
    if (!declared.has(k)) { console.log(`${f}: clé absente « ${k} »`); missing++; }
  }
}
console.log(missing ? `${missing} clé(s) absente(s)` : `Traductions : ${declared.size} clés, aucune absente.`);
process.exit(missing ? 1 : 0);
