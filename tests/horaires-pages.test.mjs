// Pages « horaires de priere » : modele (URL uniques, territoires), HTML statique (tableau annuel) et
// rendu navigateur a horloge figee compare au moteur (meme calcul que l app), sur la construction servie.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { chromium } from "playwright";
import { villes, urlVille, urlPays, LANGUES_H, tableauAnnuel } from "../src/lib/villes.mjs";
import { calculer, hhmm } from "../src/lib/horaires.mjs";

const BASE = process.env.ISSRA_URL || "http://localhost:4391";
const { liste, pays, paysDe } = villes();
const trouve = (id) => liste.find((v) => v.id === id);
const PARIS = trouve(2988507), CASA = trouve(2553604), JERUSALEM = trouve(281184), LAAYOUNE = trouve(2462881);

test("modele : URL uniques par langue, pays uniques, voisines du meme pays", () => {
  for (const l of LANGUES_H) {
    const u = liste.map((v) => urlVille(v, l));
    assert.equal(new Set(u).size, u.length, `URL ville en double (${l})`);
    const p = pays.map((x) => urlPays(x, l));
    assert.equal(new Set(p).size, p.length, `URL pays en double (${l})`);
  }
  for (const v of liste) for (const w of v.voisines) assert.equal(w.cc, v.cc);
  assert.ok(liste.length > 30000 && pays.length > 240, `${liste.length} villes, ${pays.length} pays`);
});

test("modele : territoires (EH rattache au Maroc, Jerusalem en Palestine) et methodes par defaut", () => {
  assert.equal(paysDe.get("EH"), undefined);
  assert.equal(LAAYOUNE.cc, "MA");
  assert.equal(JERUSALEM.cc, "PS");
  assert.equal(JERUSALEM.pays.noms.fr, "Palestine");
  assert.equal(urlVille(PARIS, "fr"), "/issra/fr/horaires-priere/france/paris/");
  assert.equal(urlVille(CASA, "ar"), "/issra/ar/mawaqit-al-salat/morocco/casablanca/");
  assert.equal(urlVille(trouve(360630), "fr"), "/issra/fr/horaires-priere/egypte/le-caire/");
  assert.equal(urlVille(trouve(360630), "en"), "/issra/en/prayer-times/egypt/cairo/");
  assert.deepEqual([PARIS.pays.methode, CASA.pays.methode, paysDe.get("PK").asr], ["FRANCE", "MOROCCO", "HANAFI"]);
});

test("HTML statique : tableau annuel = moteur, aucune mention interdite", () => {
  const f = "dist" + urlVille(PARIS, "fr") + "index.html";
  if (!existsSync(f)) return assert.fail("construction absente : npm run build");
  const h = readFileSync(f, "utf8");
  for (const r of tableauAnnuel(PARIS)) for (const k of ["fajr", "dhuhr", "isha"]) assert.ok(h.includes(`<td>${r[k]}</td>`), `${r.mois} ${k}`);
  assert.doesNotMatch(h.replace(/id=net\.ihyinspiration\.iqra\b/g, ""), /iqra/i, "seul l identifiant Play technique est admis");
  assert.match(h, /geonames\.org/);
});

test("navigateur : horaires du jour, prochaine priere, reglage garde sans cookie (FR et AR)", { timeout: 60000 }, async () => {
  const b = await chromium.launch();
  try {
    const c = await b.newContext({ timezoneId: "America/New_York" }); // fuseau du visiteur != fuseau de la ville
    const page = await c.newPage();
    const hors = [];
    page.on("request", (r) => { if (new URL(r.url()).host !== new URL(BASE).host) hors.push(r.url()); });
    await page.clock.setFixedTime(new Date("2026-12-01T09:00:00Z")); // 10:00 a Paris
    await page.goto(BASE + urlVille(PARIS, "fr"), { waitUntil: "networkidle" });
    const attendu = calculer({ annee: 2026, mois: 12, jour: 1, lat: PARIS.lat, lon: PARIS.lon, tzOffsetHours: 1, methode: "FRANCE", asr: "STANDARD" });
    for (const k of ["fajr", "lever", "dhuhr", "asr", "maghrib", "isha"]) assert.equal(await page.locator(`[data-p=${k}] time`).textContent(), hhmm(attendu[k]), k);
    assert.equal(await page.locator("#prochaine-nom").textContent(), "Dhuhr");
    assert.equal(await page.locator("[data-prochaine]").getAttribute("data-p"), "dhuhr");
    assert.equal(await page.locator("#mois-corps tr").count(), 31);
    assert.equal(await page.locator("#mois-corps tr[aria-current=date] th").textContent(), "mar. 1");
    assert.equal(await page.evaluate(() => localStorage.length), 0, "rien n est stocke sans action");
    await page.selectOption("#methode", "MWL");
    const mwl = calculer({ annee: 2026, mois: 12, jour: 1, lat: PARIS.lat, lon: PARIS.lon, tzOffsetHours: 1, methode: "MWL", asr: "STANDARD" });
    assert.equal(await page.locator("[data-p=fajr] time").textContent(), hhmm(mwl.fajr));
    assert.notEqual(hhmm(mwl.fajr), hhmm(attendu.fajr));
    await page.reload({ waitUntil: "networkidle" });
    assert.equal(await page.locator("#methode").inputValue(), "MWL", "reglage garde");
    assert.deepEqual(await c.cookies(), []);

    await page.goto(BASE + urlVille(CASA, "ar"), { waitUntil: "networkidle" });
    assert.equal(await page.getAttribute("html", "dir"), "rtl");
    assert.match(await page.locator("[data-p=fajr] time").textContent(), /^\d\d:\d\d$/, "chiffres latins");
    assert.deepEqual(hors, [], "requete hors du site");
  } finally { await b.close(); }
});

test("navigateur : recherche de ville sur la page pays (sans accents)", { timeout: 30000 }, async () => {
  const b = await chromium.launch();
  try {
    const page = await b.newPage();
    await page.goto(BASE + urlPays(paysDe.get("FR"), "fr"));
    await page.fill("#q", "saint etienne");
    const vis = await page.locator("#liste li:visible a").allTextContents();
    assert.ok(vis.includes("Saint-Étienne"), vis.slice(0, 5).join(", "));
    await page.fill("#q", "zzzz");
    assert.equal(await page.locator("#liste li:visible").count(), 0);
    assert.ok(await page.locator("#vide").isVisible());
  } finally { await b.close(); }
});

test("licence GeoNames : registre et empreintes des fichiers bruts = ceux de data/villes.json", () => {
  const S = JSON.parse(readFileSync("data/SOURCES.json", "utf8")).geonames;
  const V = JSON.parse(readFileSync("data/villes.json", "utf8")).source;
  assert.deepEqual(S.fichiers, V.fichiers);
  assert.equal(V.licence, "CC BY 4.0");
  assert.match(readFileSync("data/LICENCES-ISSRA.csv", "utf8"), /^villes\.json,villes,GeoNames[^\n]*CC BY 4\.0[^\n]*,oui,autorise,/m);
});
