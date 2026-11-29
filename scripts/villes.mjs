// Genere data/villes.json depuis GeoNames (CC BY 4.0) : cities15000 + noms fr/ar/en (alternateNamesV2 filtre).
// Usage : node scripts/villes.mjs <dossier brut>  (cities15000.txt, admin1CodesASCII.txt, alt-villes-fr-ar-en.tsv)
// Le fichier produit est versionne : la construction du site ne telecharge rien.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { INVISIBLES } from "../src/lib/villes.mjs";
// Marques bidi et caracteres invisibles retires des la generation (R6) : data/villes.json versionne propre.
const net = (s) => s.replace(INVISIBLES, "").trim();

const BRUT = process.argv[2];
if (!BRUT) { console.error("usage : node scripts/villes.mjs <dossier brut>"); process.exit(2); }
const lignes = (f) => readFileSync(join(BRUT, f), "utf8").split("\n").filter(Boolean).map((l) => l.split("\t"));

// Nom par langue : prefere (col 5 = 1) d abord, puis le premier nom ni court, ni familier, ni historique.
const noms = new Map();
for (const c of lignes("alt-villes-fr-ar-en.tsv")) {
  const [, id, l, nom, pref, court, fam, hist, , fin] = c;
  if (fam === "1" || hist === "1" || fin) continue;
  const rang = pref === "1" ? 0 : court === "1" ? 2 : 1;
  const k = id + "|" + l, act = noms.get(k);
  if (!act || rang < act.rang) noms.set(k, { nom, rang });
}
const nomDe = (id, l) => { const n = noms.get(id + "|" + l)?.nom; return n ? net(n) || null : null; };
// Region (admin1) : nom ASCII GeoNames + noms fr/ar/en par son geonameid.
const admin1 = new Map(lignes("admin1CodesASCII.txt").map((c) => [c[0], [c[2], nomDe(c[3], "fr"), nomDe(c[3], "ar"), nomDe(c[3], "en")]]));

const villes = lignes("cities15000.txt").map((c) => ({
  id: +c[0], nom: net(c[1]), ascii: c[2], cc: c[8], a1: admin1.get(c[8] + "." + c[10]) ?? null,
  lat: +(+c[4]).toFixed(4), lon: +(+c[5]).toFixed(4), pop: +c[14], tz: c[17],
  fr: nomDe(c[0], "fr"), ar: nomDe(c[0], "ar"), en: nomDe(c[0], "en"),
  fc: c[7],
})).filter((v) => v.tz && v.cc && v.fc !== "PPLX") // PPLX = quartier d une ville deja listee
  .sort((a, b) => a.cc.localeCompare(b.cc) || b.pop - a.pop || a.id - b.id);

// Format compact (une ligne par ville) : colonnes nommees dans "colonnes".
const colonnes = ["id", "nom", "ascii", "cc", "a1", "lat", "lon", "pop", "tz", "fr", "ar", "en"];
const sortie = { source: { nom: "GeoNames cities15000 + alternateNamesV2", licence: "CC BY 4.0", lien: "https://www.geonames.org", fichiers: {} }, colonnes, villes: villes.map((v) => colonnes.map((c) => v[c])) };
for (const f of ["cities15000.txt", "admin1CodesASCII.txt", "alt-villes-fr-ar-en.tsv"]) sortie.source.fichiers[f] = createHash("sha256").update(readFileSync(join(BRUT, f))).digest("hex");
writeFileSync(new URL("../data/villes.json", import.meta.url), JSON.stringify({ ...sortie, villes: undefined }).slice(0, -1) + ',"villes":[\n' + sortie.villes.map((v) => JSON.stringify(v)).join(",\n") + "\n]}\n");
console.log(`${villes.length} villes, ${new Set(villes.map((v) => v.cc)).size} pays`);
