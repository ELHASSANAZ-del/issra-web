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
