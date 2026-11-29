// Telephone 360-430 px : le tableau du mois montre ses colonnes (sans « Lever » sous 400 px) sans defilement horizontal (FR, AR, EN) ; annuel complet a 390.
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
    for (const largeur of [360, 390, 412, 430]) {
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
        // Tableau annuel : mois abreges a l ecran (nom complet pour le lecteur d ecran), sans defilement a 360 et 390.
        {
          const a = await page.locator(".an .defile").evaluate((e) => ({ sw: e.scrollWidth, cw: e.clientWidth }));
          assert.ok(a.sw <= a.cw, `annuel ${l} ${largeur} px : ${a.sw} > ${a.cw}`);
        }
        // Jury W1c 29/11 : corps >= 14 px, en-tetes, jours et mois >= 12 px ; colonne « Lever » retiree sous 400 px seulement.
        const m = await page.evaluate(() => {
          const px = (sel) => [...document.querySelectorAll(sel)].filter((e) => e.offsetParent || e.getClientRects().length).map((e) => parseFloat(getComputedStyle(e).fontSize));
          const vis = (sel) => [...document.querySelectorAll(sel)].map((e) => getComputedStyle(e).display !== "none");
          return { td: px(".tab td"), thead: px(".tab thead th"), sem: px("#mois-corps .sem"), moisAn: [...document.querySelectorAll(".an tbody th")].map((e) => parseFloat(getComputedStyle(e, "::before").fontSize)), moisCourt: [...document.querySelectorAll(".an tbody th")].map((e) => getComputedStyle(e, "::before").content), lever: vis(".tab thead th:nth-child(3)") };
        });
        assert.ok(m.td.length && Math.min(...m.td) >= 14, `${l} ${largeur} px : heures ${Math.min(...m.td)} px`);
        assert.ok(Math.min(...m.thead, ...m.sem, ...m.moisAn) >= 12, `${l} ${largeur} px : en-tetes/jours/mois < 12 px`);
        assert.deepEqual(m.lever, [largeur >= 400, largeur >= 400], `${l} ${largeur} px : colonne Lever`);
        // Mois abrege affiche en contenu genere ; le lecteur d ecran lit le nom complet seul, et l abrege n est pas dans le texte de la page.
        assert.ok(m.moisCourt.length === 12 && m.moisCourt.every((c) => c !== "none" && c !== "normal" && c.length > 2), `${l} ${largeur} px : mois abreges ${m.moisCourt[0]}`);
        const nom = await page.locator(".an tbody th").first().ariaSnapshot();
        assert.doesNotMatch(nom, /\./, `${l} ${largeur} px : nom accessible du mois ${nom}`);
        assert.equal(await page.locator(".an tbody th .mc").count(), 0, "aucun mois abrege dans le texte HTML");
        // Jour de semaine empile au-dessus du numero : chaque date sur deux lignes regulieres, heures sur une ligne.
        const h = await page.locator("#mois-corps tr").first().evaluate((tr) => [...tr.children].filter((c) => getComputedStyle(c).display !== "none").map((c) => c.getBoundingClientRect().height));
        assert.ok(h.every((x) => x === h[0]), `${l} ${largeur} px : hauteurs de cellules ${h}`);
      }
      await page.close();
    }
  } finally { await b.close(); }
});
