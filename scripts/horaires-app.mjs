// Donnees du moteur d heures de l app (1.9.21), lues dans le code Android, jamais recopiees a la main :
// node scripts/horaires-app.mjs <depot iqra-android>  ->  src/lib/moteur-app-donnees.mjs
// Contenu : villes Habous (decalages), relief de la Tunisie, pays ou la nuit se calcule a 16 degres.
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
const depot = process.argv[2];
if (!depot) throw new Error("usage : node scripts/horaires-app.mjs <depot iqra-android>");
const lire = (f) => readFileSync(join(depot, "app/src/main/java/com/iqra/app/data", f), "utf8");
const T = lire("PrayerTimes.kt"), R = lire("HabousRecalage.kt");
const bloc = (s, debut, fin) => { const i = s.indexOf(debut), j = s.indexOf(fin, i + debut.length); if (i < 0 || j < 0) throw new Error(`introuvable : ${debut}`); return s.slice(i + debut.length, j); };
const habous = bloc(R, 'TEXTE = """', '"""').split(/[;\n]/).map((x) => x.trim().split("|")).filter((x) => x.length === 9).map((x) => x.map(Number));
const relief = bloc(T, 'POINTS: List<IntArray> = """', '"""').split(",").map((x) => x.trim().split(/\s+/).map(Number));
const zones16 = bloc(T, 'CREPUSCULE_16_ZONES: Set<String> = """', '"""').split("\n").map((x) => x.trim()).filter(Boolean).flatMap((x) => x.slice(x.indexOf("|") + 1).split(" "));
if (habous.length < 160 || relief.length < 150 || zones16.length < 150 || [...habous, ...relief].flat().some((n) => !Number.isFinite(n))) throw new Error("lecture incomplete");
const sha = (s) => createHash("sha256").update(s).digest("hex");
writeFileSync(new URL("../src/lib/moteur-app-donnees.mjs", import.meta.url), `// Genere par scripts/horaires-app.mjs, ne pas modifier a la main.
// PrayerTimes.kt ${sha(T)}
// HabousRecalage.kt ${sha(R)}
// Ville Habous : code, lat, lon, puis minutes Fajr, lever, Dhuhr, Asr, Maghrib, Isha.
export const HABOUS = ${JSON.stringify(habous).replaceAll("],[", "],\n[")};
// Tunisie : lat et lon (centiemes de degre), minutes retirees a l aube, minutes ajoutees au Maghrib.
export const RELIEF = ${JSON.stringify(relief)};
export const ZONES_16 = ${JSON.stringify(zones16)};
`);
console.log(`${habous.length} villes Habous, ${relief.length} points de relief, ${zones16.length} fuseaux`);
