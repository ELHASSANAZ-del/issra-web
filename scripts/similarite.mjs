// Contenu mince (fiche W1b) : similarite de Jaccard des 5-grammes du texte visible de <main>, hors gabarit,
// entre pages villes construites. 2 000 paires par langue, graine fixe : 1 000 paires de meme pays (au plus 200
// par pays) + 1 000 paires quelconques, toutes distinctes. Gabarit = 5-grammes presents dans plus de 20 % des pages tirees.
// Usage : node scripts/similarite.mjs [dist] [--json fichier]  ; code 1 si une paire depasse 0,60.
import { readFileSync, readdirSync, existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { SEG_H } from "../src/lib/villes.mjs";

const DIST = process.argv[2] && !process.argv[2].startsWith("--") ? process.argv[2] : "dist";
const SEUIL = 0.6, PAIRES = 2000, MAX_PAYS = 200;

// PRNG deterministe (mulberry32).
function alea(graine) {
  let a = graine >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const texte = (f) => {
  const h = readFileSync(f, "utf8"), m = h.match(/<main[^>]*>([\s\S]*?)<\/main>/)?.[1] ?? "";
  return m.replace(/<(script|svg|style)[\s\S]*?<\/\1>/g, " ").replace(/<[^>]+>/g, " ").replace(/&[a-z#0-9]+;/gi, " ").split(/\s+/).filter(Boolean);
};
const grammes = (w) => { const s = new Set(); for (let i = 0; i + 5 <= w.length; i++) s.add(w.slice(i, i + 5).join(" ")); return s; };
const jaccard = (A, B) => { let i = 0; for (const g of A) if (B.has(g)) i++; const u = A.size + B.size - i; return u ? i / u : 0; };

export function mesurer(lang, graine = 20261129) {
  const racine = join(DIST, "issra", lang, SEG_H[lang]);
  const parPays = readdirSync(racine, { withFileTypes: true }).filter((d) => d.isDirectory())
    .map((d) => readdirSync(join(racine, d.name), { withFileTypes: true }).filter((v) => v.isDirectory() && existsSync(join(racine, d.name, v.name, "index.html"))).map((v) => join(racine, d.name, v.name, "index.html")))
    .filter((l) => l.length > 0);
  const toutes = parPays.flat(), r = alea(graine), pioche = (l) => l[Math.floor(r() * l.length)];
  const paires = [], deja = new Set(), parCompte = new Map(), multi = parPays.filter((l) => l.length >= 2);
  for (let essais = 0; paires.length < PAIRES / 2 && essais < PAIRES * 20; essais++) {
    const l = pioche(multi), n = parCompte.get(l) ?? 0;
    if (n >= MAX_PAYS) continue;
    const a = pioche(l), b = pioche(l);
    const k = [a, b].sort().join("|");
    if (a !== b && !deja.has(k)) { deja.add(k); paires.push([a, b, true]); parCompte.set(l, n + 1); }
  }
  while (paires.length < PAIRES) { const a = pioche(toutes), b = pioche(toutes), k = [a, b].sort().join("|"); if (a !== b && !deja.has(k)) { deja.add(k); paires.push([a, b, false]); } }
  const cache = new Map(), g = (f) => { if (!cache.has(f)) cache.set(f, grammes(texte(f))); return cache.get(f); };
  for (const [a, b] of paires) { g(a); g(b); }
  const freq = new Map();
  for (const s of cache.values()) for (const x of s) freq.set(x, (freq.get(x) ?? 0) + 1);
  const gabarit = new Set([...freq].filter(([, c]) => c > 0.2 * cache.size).map(([x]) => x));
  const propre = (f) => new Set([...g(f)].filter((x) => !gabarit.has(x)));
  const mesures = paires.map(([a, b, meme]) => ({ s: jaccard(propre(a), propre(b)), a: a.slice(DIST.length), b: b.slice(DIST.length), meme }));
  mesures.sort((x, y) => y.s - x.s);
  return { lang, paires: mesures.length, memePays: mesures.filter((m) => m.meme).length, maxParPays: Math.max(...parCompte.values()), pages: cache.size, gabarit: gabarit.size,
    max: +mesures[0].s.toFixed(3), moyenne: +(mesures.reduce((t, m) => t + m.s, 0) / mesures.length).toFixed(3), auDessus: mesures.filter((m) => m.s > SEUIL).length, pires: mesures.slice(0, 3) };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const res = Object.keys(SEG_H).map((l) => mesurer(l));
  const j = process.argv.indexOf("--json");
  if (j > 0) writeFileSync(process.argv[j + 1], JSON.stringify(res, null, 1));
  for (const x of res) console.log(`${x.lang} : ${x.paires} paires (${x.memePays} meme pays, max ${x.maxParPays}/pays), ${x.pages} pages, max ${x.max}, moyenne ${x.moyenne}, > ${SEUIL} : ${x.auDessus}`);
  process.exit(res.some((x) => x.auDessus > 0) ? 1 : 0);
}
