import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const manifestPath = path.join(root, "manifest.webmanifest");
const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));

if (manifest.name !== "ESTIM CONNECT") throw new Error("Nom PWA incorrect.");
if (manifest.display !== "standalone") throw new Error("La PWA doit utiliser standalone.");
if (!Array.isArray(manifest.icons) || manifest.icons.length === 0) throw new Error("Aucune icône PWA déclarée.");

for (const icon of manifest.icons) {
  const file = path.join(root, icon.src);
  if (!fs.existsSync(file)) throw new Error(`Icône PWA introuvable : ${icon.src}`);
}

const shell = fs.readFileSync(path.join(root, "sw.js"), "utf8");
const required = ["./", "./index.html", "./Style.css", "./premium-3d.css", "./script.js", "./manifest.webmanifest"];
for (const asset of required) {
  if (!shell.includes(JSON.stringify(asset))) throw new Error(`Ressource absente du cache PWA : ${asset}`);
}

console.log("Validation PWA réussie : manifeste, icônes et ressources principales présents.");
