// Regenere la section horaires de tests/echantillon.txt (fiche §3) : 3 racines, 10 pays x 3 langues,
// 50 villes de 30 pays (graine fixe ; Paris, Casablanca, Bruxelles, La Mecque, Mourmansk imposees) x langues publiees.
// La section Coran (W1a) au-dessus du marqueur reste inchangee. Usage : node scripts/echantillon.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { villes, urlVille, urlPays, LANGUES_H, SEG_H, publiee, paysPublie } from "../src/lib/villes.mjs";

const F = new URL("../tests/echantillon.txt", import.meta.url), MARQUE = "# --- W1b horaires (genere par scripts/echantillon.mjs) ---";
const { liste, pays, paysDe } = villes();
let a = 20261129 >>> 0;
const r = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const IMPOSEES = [2988507, 2553604, 2800866, 104515, 524305];
const choisies = IMPOSEES.map((id) => liste.find((v) => v.id === id));
const ccs = new Set(choisies.map((v) => v.cc));
const autres = pays.filter((p) => !ccs.has(p.cc) && liste.some((v) => v.cc === p.cc));
while (ccs.size < 30) ccs.add(autres[Math.floor(r() * autres.length)].cc);
const parCc = [...ccs].map((cc) => liste.filter((v) => v.cc === cc && !IMPOSEES.includes(v.id)));
for (let i = 0; choisies.length < 50; i++) { const l = parCc[i % parCc.length]; if (l.length) choisies.push(l.splice(Math.floor(r() * l.length), 1)[0]); }
const paysEch = ["MA", "FR", "BE", "SA", "EG", "DZ", "TN", "TR", "ID", "PK"].map((cc) => paysDe.get(cc));

const lignes = [MARQUE, ...LANGUES_H.map((l) => `/issra/${l}/${SEG_H[l]}/`)];
for (const p of paysEch) for (const l of LANGUES_H) if (paysPublie(p, l)) lignes.push(urlPays(p, l));
for (const v of choisies) for (const l of LANGUES_H) if (publiee(v, l)) lignes.push(urlVille(v, l));
const tete = readFileSync(F, "utf8").split(MARQUE)[0].trimEnd();
writeFileSync(F, tete + "\n" + lignes.join("\n") + "\n");
console.log(`${lignes.length - 1} URL horaires, ${new Set(choisies.map((v) => v.cc)).size} pays, ${choisies.length} villes`);
