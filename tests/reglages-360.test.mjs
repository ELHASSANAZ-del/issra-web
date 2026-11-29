// Telephone 360/390 px : page sans debordement horizontal, listes de reglage dans leur carte (FR, AR, EN).
import { test } from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { villes, urlVille } from "../src/lib/villes.mjs";

const BASE = process.env.ISSRA_URL || "http://localhost:4391";
const { liste } = villes();
const CASA = liste.find((v) => v.id === 2553604), PARIS = liste.find((v) => v.id === 2988507);

test("360 et 390 px : page sans debordement, reglages dans leur carte", { timeout: 90000 }, async () => {
  const b = await chromium.launch();
  try {
    for (const largeur of [360, 390]) {
      const page = await b.newPage({ viewport: { width: largeur, height: 800 } });
      await page.clock.setFixedTime(new Date("2026-12-01T09:00:00Z"));
      for (const [v, l] of [[PARIS, "fr"], [CASA, "ar"], [CASA, "en"]]) {
        await page.goto(BASE + urlVille(v, l), { waitUntil: "networkidle" });
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `${l} ${largeur} px : page plus large que l ecran`);
        // Libelles longs « Standard (Chafiite, Malikite, Hanbalite) » : la liste reste dans la carte.
        const sorties = await page.evaluate(() => [...document.querySelectorAll(".reglages select")].filter((e) => { const r = e.getBoundingClientRect(), c = e.closest(".jour").getBoundingClientRect(); return r.left < c.left || r.right > c.right; }).length);
        assert.equal(sorties, 0, `${l} ${largeur} px : liste de reglage hors de sa carte`);
      }
      await page.close();
    }
  } finally { await b.close(); }
});
