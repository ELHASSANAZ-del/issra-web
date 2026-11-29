// Noms de pays FR/AR/EN figes dans data/pays-noms.json (source des titres ET des URL /<pays>/).
// Intl.DisplayNames change avec la version d ICU (Node 24 « St. Helena », Node 26 « St. Helena, Ascension & Tristan da Cunha ») :
// des URL deja indexees changeraient a chaque mise a jour de Node. Fichier genere une fois, versionne ; un pays nouveau
// est ajoute sans toucher aux noms existants. Usage : node scripts/pays-noms.mjs
import { readFileSync, writeFileSync, existsSync } from "node:fs";
const F = "data/pays-noms.json";
const d = JSON.parse(readFileSync("data/villes.json", "utf8")), i = d.colonnes.indexOf("cc");
// EH : villes rattachees au Maroc (TERRITOIRES), aucun nom de pays propre.
const ccs = [...new Set(d.villes.map((r) => r[i]))].filter((cc) => cc !== "EH").sort();
const avant = existsSync(F) ? JSON.parse(readFileSync(F, "utf8")).noms : {};
const dn = Object.fromEntries(["fr", "ar", "en"].map((l) => [l, new Intl.DisplayNames([l], { type: "region" })]));
const noms = { ...avant };
let ajouts = 0;
for (const cc of ccs) if (!noms[cc]) { noms[cc] = Object.fromEntries(Object.entries(dn).map(([l, x]) => [l, x.of(cc)])); ajouts++; }
const tri = Object.fromEntries(Object.keys(noms).sort().map((k) => [k, noms[k]]));
writeFileSync(F, JSON.stringify({ source: `Intl.DisplayNames (CLDR via ICU ${process.versions.icu}, Node ${process.version}) au premier ajout ; jamais regenere`, noms: tri }, null, 0).replace(/},"/g, '},\n"') + "\n");
console.log(`${F} : ${Object.keys(tri).length} pays, ${ajouts} ajout(s)`);
