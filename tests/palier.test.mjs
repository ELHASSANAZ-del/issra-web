// Paliers de publication (D20261129071825635, quota Firebase Spark) : palier 1 = 10 pays, <= 10 000 pages ;
// les tests tournent sur la construction complete, jamais sur une construction d un autre palier que le leur.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";

test("la construction testee est celle du palier des tests", () => {
  const f = new URL("../dist/palier.txt", import.meta.url);
  if (!existsSync(f)) return assert.fail("construction absente : npm run build");
  assert.equal(readFileSync(f, "utf8").trim(), process.env.ISSRA_PALIER ?? "1");
});

test("palier 1 : 10 pays (Laayoune comprise, au Maroc), sous 10 000 pages, sans Jerusalem ni ville hors palier", () => {
  const r = JSON.parse(execFileSync(process.execPath, ["--input-type=module", "-e", `
    const m = await import(${JSON.stringify(new URL("../src/lib/villes.mjs", import.meta.url).href)});
    const { liste, pays } = m.villes();
    const n = m.LANGUES_H.reduce((t, l) => t + 1 + pays.filter((p) => m.paysPublie(p, l)).length + liste.filter((v) => m.publiee(v, l)).length, 230);
    const cc = [...new Set(liste.filter((v) => m.publiee(v, "fr")).map((v) => v.pays.cc))].sort();
    const eh = m.publiee(liste.find((v) => v.id === 2462881), "fr") && m.publiee(liste.find((v) => v.id === 2462881), "ar");
    console.log(JSON.stringify({ n, cc, eh, jer: m.publiee(liste.find((v) => v.id === 281184), "fr") }));`], { env: { ...process.env, ISSRA_PALIER: "1" } }));
  assert.deepEqual(r.cc, ["BE", "DZ", "EG", "FR", "ID", "MA", "PK", "SA", "TN", "TR"]);
  assert.ok(r.n <= 10000, `${r.n} pages`);
  assert.equal(r.eh, true);
  assert.equal(r.jer, false);
});

test("palier 2 : palier 1 + GB AE QA KW (Londres comprise), sous 10 000 pages", () => {
  const r = JSON.parse(execFileSync(process.execPath, ["--input-type=module", "-e", `
    const m = await import(${JSON.stringify(new URL("../src/lib/villes.mjs", import.meta.url).href)});
    const { liste, pays } = m.villes();
    const n = m.LANGUES_H.reduce((t, l) => t + 1 + pays.filter((p) => m.paysPublie(p, l)).length + liste.filter((v) => m.publiee(v, l)).length, 230);
    const cc = [...new Set(liste.filter((v) => m.publiee(v, "fr")).map((v) => v.pays.cc))].sort();
    const londres = liste.find((v) => v.id === 2643743);
    console.log(JSON.stringify({ n, cc, londres: ["fr", "en", "ar"].map((l) => m.publiee(londres, l) && m.urlVille(londres, l)), jer: m.publiee(liste.find((v) => v.id === 281184), "fr") }));`], { env: { ...process.env, ISSRA_PALIER: "2" } }));
  assert.deepEqual(r.cc, ["AE", "BE", "DZ", "EG", "FR", "GB", "ID", "KW", "MA", "PK", "QA", "SA", "TN", "TR"]);
  assert.ok(r.n <= 10000, `${r.n} pages`);
  assert.ok(r.londres.every(Boolean), JSON.stringify(r.londres));
  assert.equal(r.jer, false);
});

test("noms publies : apostrophe typographique, aucun numero de chak en toutes lettres (relecteur #5 d3, d4)", () => {
  const r = JSON.parse(execFileSync(process.execPath, ["--input-type=module", "-e", `
    const m = await import(${JSON.stringify(new URL("../src/lib/villes.mjs", import.meta.url).href)});
    const { liste } = m.villes();
    const droites = liste.flatMap((v) => ["fr", "en"].flatMap((l) => [v.noms[l], v.region?.[l]])).filter((s) => s?.includes("'"));
    const chak = liste.filter((v) => /^Chak\\b/.test(v.noms.en) && m.NOM_ABERRANT.test(v.noms.en)).map((v) => v.noms.en);
    const taif = liste.find((v) => v.id === 107968);
    console.log(JSON.stringify({ droites: droites.slice(0, 5), n: droites.length, chak, taif: taif && [taif.noms.en, taif.slugs.en] }));`], { env: { ...process.env, ISSRA_PALIER: "tout" } }));
  assert.equal(r.n, 0, r.droites.join(" | "));
  assert.deepEqual(r.chak, []);
  assert.deepEqual(r.taif, ["Ta’if", "ta-if"]);
});
