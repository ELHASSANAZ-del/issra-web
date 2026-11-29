// Telephone 360/390 px : le tableau du mois montre les 7 colonnes sans defilement horizontal (FR, AR, EN) ; annuel complet a 390.
import { test } from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { villes, urlVille } from "../src/lib/villes.mjs";

const BASE = process.env.ISSRA_URL || "http://localhost:4391";
const { liste } = villes();
const CASA = liste.find((v) => v.id === 2553604), PARIS = liste.find((v) => v.id === 2988507);

test("390 et 360 px : tableau du mois sans colonne hors champ", { timeout: 90000 }, async () => {
  const b = await chromium.launch();
  try {
    for (const largeur of [360, 390]) {
      const page = await b.newPage({ viewport: { width: largeur, height: 800 } });
      await page.clock.setFixedTime(new Date("2026-12-01T09:00:00Z"));
      for (const [v, l] of [[PARIS, "fr"], [CASA, "ar"], [CASA, "en"]]) {
        await page.goto(BASE + urlVille(v, l), { waitUntil: "networkidle" });
        const d = await page.locator(".mois .defile").evaluate((e) => ({ sw: e.scrollWidth, cw: e.clientWidth }));
        assert.ok(d.sw <= d.cw, `${l} ${largeur} px : ${d.sw} > ${d.cw}`);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `${l} ${largeur} px : page plus large que l ecran`);
        // Reglages : chaque liste reste dans sa carte (libelles longs « Standard (Chafiite, Malikite, Hanbalite) »).
        const sorties = await page.evaluate(() => [...document.querySelectorAll(".reglages select")].filter((e) => { const r = e.getBoundingClientRect(), c = e.closest(".jour").getBoundingClientRect(); return r.left < c.left || r.right > c.right; }).length);
        assert.equal(sorties, 0, `${l} ${largeur} px : liste de reglage hors de sa carte`);
        // Tableau annuel (noms de mois longs) : sans defilement a 390 ; a 360 il defile, colonne des mois figee.
        if (largeur === 390) {
          const a = await page.locator(".an .defile").evaluate((e) => ({ sw: e.scrollWidth, cw: e.clientWidth }));
          assert.ok(a.sw <= a.cw, `annuel ${l} 390 px : ${a.sw} > ${a.cw}`);
        }
        // Jour de semaine empile au-dessus du numero : chaque date sur deux lignes regulieres, heures sur une ligne.
        const h = await page.locator("#mois-corps tr").first().evaluate((tr) => [...tr.children].map((c) => c.getBoundingClientRect().height));
        assert.ok(h.every((x) => x === h[0]), `${l} ${largeur} px : hauteurs de cellules ${h}`);
      }
      await page.close();
    }
  } finally { await b.close(); }
});
