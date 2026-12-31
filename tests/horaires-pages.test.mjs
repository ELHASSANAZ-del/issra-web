// Pages « horaires de priere » : modele (URL uniques, territoires), HTML statique (tableau annuel) et
// rendu navigateur a horloge figee compare au moteur (meme calcul que l app), sur la construction servie.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { chromium } from "playwright";
import { villes, urlVille, urlPays, LANGUES_H, tableauAnnuel, reglagesVille, publiee, paysPublie, INVISIBLES } from "../src/lib/villes.mjs";
import { definis, hhmm } from "../src/lib/horaires.mjs";
import { calculerApp } from "../src/lib/moteur-app.mjs";

const BASE = process.env.ISSRA_URL || "http://localhost:4391";
const { liste, pays, paysDe } = villes();
const trouve = (id) => liste.find((v) => v.id === id);
const PARIS = trouve(2988507), CASA = trouve(2553604), JERUSALEM = trouve(281184), LAAYOUNE = trouve(2462881);
const BRUXELLES = trouve(2800866), MOURMANSK = trouve(524305), PROTARAS = trouve(18918);
const ISTANBUL = trouve(745044);
// Heures attendues : moteur de l app 1.9.21 avec les reglages de la ville (accord ecrit de Billal, 31/12/2026).
const heuresApp = (v, o) => calculerApp({ ...reglagesVille(v), ...o });
const chiffres = (s) => (s.match(/\d+/g) ?? []).map(Number);
const dansMin = (s) => { const c = chiffres(s); return c.length === 2 ? c[0] * 60 + c[1] : c[0]; };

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
    const attendu = heuresApp(PARIS, { annee: 2026, mois: 12, jour: 1, lat: PARIS.lat, lon: PARIS.lon, tzOffsetHours: 1, methode: "FRANCE", asr: "STANDARD" });
    for (const k of ["fajr", "lever", "dhuhr", "asr", "maghrib", "isha"]) assert.equal(await page.locator(`[data-p=${k}] time`).textContent(), hhmm(attendu[k]), k);
    assert.equal(await page.locator("#prochaine-nom").textContent(), "Dhuhr");
    assert.equal(await page.locator("[data-prochaine]").getAttribute("data-p"), "dhuhr");
    assert.equal(await page.locator("#mois-corps tr").count(), 31);
    assert.equal(await page.locator("#mois-corps tr[aria-current=date] th").textContent(), "mar. 1");
    assert.equal(await page.evaluate(() => localStorage.length), 0, "rien n est stocke sans action");
    await page.selectOption("#methode", "MWL");
    const mwl = heuresApp(PARIS, { annee: 2026, mois: 12, jour: 1, lat: PARIS.lat, lon: PARIS.lon, tzOffsetHours: 1, methode: "MWL", asr: "STANDARD" });
    assert.equal(await page.locator("[data-p=fajr] time").textContent(), hhmm(mwl.fajr));
    assert.notEqual(hhmm(mwl.fajr), hhmm(attendu.fajr));
    await page.reload({ waitUntil: "networkidle" });
    assert.equal(await page.locator("#methode").inputValue(), "MWL", "reglage garde");
    assert.deepEqual(await c.cookies(), []);

    await page.goto(BASE + urlVille(CASA, "ar"), { waitUntil: "networkidle" });
    assert.equal(await page.getAttribute("html", "dir"), "rtl");
    assert.match(await page.locator("[data-p=fajr] time").textContent(), /^\d\d:\d\d$/, "chiffres latins");
    assert.deepEqual(hors, [], "requete hors du site");
    // Maroc et Turquie : le Maghrib affiche porte la marge de l autorite (il etait 5 a 7 min trop tot jusqu au 31/12/2026).
    // Visiteur neuf : la methode choisie plus haut (MWL) reste gardee, elle fausserait la comparaison.
    const neuf = await (await b.newContext({ timezoneId: "America/New_York" })).newPage();
    for (const [v, l, h, iso] of [[CASA, "ar", 0, "2026-12-31T09:00:00Z"], [ISTANBUL, "fr", 3, "2026-12-31T09:00:00Z"]]) {
      await neuf.clock.setFixedTime(new Date(iso));
      await neuf.goto(BASE + urlVille(v, l), { waitUntil: "networkidle" });
      const t = heuresApp(v, { annee: 2026, mois: 12, jour: 31, lat: v.lat, lon: v.lon, tzOffsetHours: h });
      for (const k of ["fajr", "lever", "dhuhr", "asr", "maghrib", "isha"]) assert.equal(await neuf.locator(`[data-p=${k}] time`).textContent(), hhmm(t[k]), `${v.id} ${k}`);
    }
    assert.equal(hhmm(heuresApp(ISTANBUL, { annee: 2026, mois: 12, jour: 31, lat: ISTANBUL.lat, lon: ISTANBUL.lon, tzOffsetHours: 3 }).maghrib), "17:52");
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

test("arabe : page publiee seulement si le nom arabe existe (aucun titre en lettres latines), hreflang coherent", () => {
  const ar = liste.filter((v) => publiee(v, "ar"));
  assert.ok(ar.length > 8000 && ar.length < liste.length, `${ar.length} pages arabes`);
  const ARABE = /^[\p{Script_Extensions=Arabic}0-9\s'’(),.-]+$/u;
  for (const v of ar) assert.match(v.noms.ar, ARABE, `${v.id} ${v.noms.ar}`);
  for (const id of [2318123, 877178, 1150007, 1283465, 1608539, 2349276, 8601412]) assert.equal(trouve(id).arabe, false, `ecriture melangee ${id}`);
  for (const v of liste) for (const n of [...Object.values(v.noms), ...Object.values(v.region ?? {})]) if (n) assert.doesNotMatch(n, new RegExp(INVISIBLES.source), `invisible ${v.id}`);
  for (const v of ar) if (v.region?.ar) assert.match(v.region.ar, ARABE, `region ${v.id}`);
  assert.equal(publiee(PROTARAS, "ar"), false);
  const f = "dist" + urlVille(PROTARAS, "fr") + "index.html";
  if (!existsSync(f)) return assert.fail("construction absente : npm run build");
  const h = readFileSync(f, "utf8");
  assert.doesNotMatch(h, /hreflang="ar"/, "pas d alternate arabe vers une page absente");
  assert.equal(existsSync("dist" + urlVille(PROTARAS, "ar") + "index.html"), false);
  const hAr = readFileSync("dist" + urlVille(CASA, "ar") + "index.html", "utf8");
  for (const m of hAr.matchAll(/<h1>([^<]*)<\/h1>|<title>([^<]*)<\/title>/g)) assert.doesNotMatch((m[1] ?? m[2]).replace(/\bISSRA\b/g, ""), /[A-Za-z]{3}/, "titre arabe (hors marque)");
  for (const m of hAr.matchAll(/<ul class="liens">([\s\S]*?)<\/ul>/g)) assert.doesNotMatch(m[1].replace(/<[^>]+>/g, ""), /[A-Za-z]{3}/, "voisines en arabe");
  assert.ok(paysPublie(paysDe.get("MA"), "ar"));
});

test("polaire : jour sans lever ni coucher = « — » et note, jamais une heure absurde", () => {
  const ok = definis({ annee: 2027, mois: 6, jour: 1, lat: MOURMANSK.lat });
  assert.deepEqual([ok.fajr, ok.lever, ok.dhuhr, ok.maghrib, ok.isha], [false, false, true, false, false]);
  const juin = tableauAnnuel(MOURMANSK)[5];
  assert.deepEqual([juin.fajr, juin.lever, juin.maghrib, juin.isha], ["—", "—", "—", "—"]);
  assert.match(juin.dhuhr, /^\d\d:\d\d$/);
  const f = "dist" + urlVille(MOURMANSK, "fr") + "index.html";
  if (!existsSync(f)) return assert.fail("construction absente : npm run build");
  assert.match(readFileSync(f, "utf8"), /le soleil ne se lève pas ou ne se couche pas/);
});

test("navigateur : Isha apres minuit, apres Isha, passage a l heure d ete, jour polaire", { timeout: 60000 }, async () => {
  const b = await chromium.launch();
  try {
    const page = await b.newPage();
    const carte = async () => ({ nom: await page.locator("#prochaine-nom").textContent(), h: await page.locator("#prochaine-heure").textContent(), dans: dansMin(await page.locator("#prochaine-dans").textContent()) });
    // Bruxelles (MWL), 21 juin 2027 22:30 : Isha (apres minuit) est la prochaine, pas Fajr.
    const isha = heuresApp(BRUXELLES, { annee: 2027, mois: 6, jour: 21, lat: BRUXELLES.lat, lon: BRUXELLES.lon, tzOffsetHours: 2, methode: "MWL", asr: "STANDARD" }).isha;
    assert.ok(isha < 60, `isha ${hhmm(isha)} apres minuit`);
    await page.clock.setFixedTime(new Date("2027-06-21T20:30:00Z"));
    await page.goto(BASE + urlVille(BRUXELLES, "fr"), { waitUntil: "networkidle" });
    assert.deepEqual(await carte(), { nom: "Isha", h: hhmm(isha), dans: 90 + isha });
    // Le 22 a 00:00, Isha de la veille n est pas encore passee.
    await page.clock.setFixedTime(new Date("2027-06-21T22:00:00Z"));
    await page.reload({ waitUntil: "networkidle" });
    assert.deepEqual(await carte(), { nom: "Isha", h: hhmm(isha), dans: isha });
    // Paris, 1er decembre 2026 20:00 : apres Isha, la carte montre le Fajr du lendemain (heure ET delai).
    const fajr2 = heuresApp(PARIS, { annee: 2026, mois: 12, jour: 2, lat: PARIS.lat, lon: PARIS.lon, tzOffsetHours: 1, methode: "FRANCE", asr: "STANDARD" }).fajr;
    await page.clock.setFixedTime(new Date("2026-12-01T19:00:00Z"));
    await page.goto(BASE + urlVille(PARIS, "fr"), { waitUntil: "networkidle" });
    assert.deepEqual(await carte(), { nom: "Fajr", h: hhmm(fajr2), dans: 4 * 60 + fajr2 });
    // Paris, 28 mars 2027 01:00 (heure d hiver), bascule a 02:00 : delai en temps reel, pas en heure murale.
    const fajrE = heuresApp(PARIS, { annee: 2027, mois: 3, jour: 28, lat: PARIS.lat, lon: PARIS.lon, tzOffsetHours: 2, methode: "FRANCE", asr: "STANDARD" }).fajr;
    await page.clock.setFixedTime(new Date("2027-03-28T00:00:00Z"));
    await page.reload({ waitUntil: "networkidle" });
    assert.deepEqual(await carte(), { nom: "Fajr", h: hhmm(fajrE), dans: fajrE - 120 });
    // Paris, 31 octobre 2027 01:00 (heure d ete, retour a l heure d hiver a 03:00) : delai en temps reel.
    const fajrH = heuresApp(PARIS, { annee: 2027, mois: 10, jour: 31, lat: PARIS.lat, lon: PARIS.lon, tzOffsetHours: 1, methode: "FRANCE", asr: "STANDARD" }).fajr;
    await page.clock.setFixedTime(new Date("2027-10-30T23:00:00Z"));
    await page.reload({ waitUntil: "networkidle" });
    assert.deepEqual(await carte(), { nom: "Fajr", h: hhmm(fajrH), dans: fajrH });
    // Entre Fajr et le lever du soleil : la prochaine est Dhuhr (le lever n est pas une priere), ligne Dhuhr marquee.
    const p1 = heuresApp(PARIS, { annee: 2026, mois: 12, jour: 1, lat: PARIS.lat, lon: PARIS.lon, tzOffsetHours: 1, methode: "FRANCE", asr: "STANDARD" });
    await page.clock.setFixedTime(new Date(Date.UTC(2026, 11, 1) + (p1.fajr + 5 - 60) * 6e4));
    await page.reload({ waitUntil: "networkidle" });
    assert.ok(p1.fajr + 5 < p1.lever);
    assert.equal((await carte()).nom, "Dhuhr");
    assert.equal(await page.locator("[data-prochaine]").getAttribute("data-p"), "dhuhr");
    // Apres Isha : la carte montre le Fajr de demain, aucune ligne du jour n est marquee.
    await page.clock.setFixedTime(new Date("2026-12-01T21:00:00Z"));
    await page.reload({ waitUntil: "networkidle" });
    assert.equal(await page.locator("[data-prochaine]").count(), 0);
    // Mourmansk, 21 juin 2027 : « — » et note visible ; la prochaine priere est une priere definie.
    await page.clock.setFixedTime(new Date("2027-06-21T06:00:00Z"));
    await page.goto(BASE + urlVille(MOURMANSK, "fr"), { waitUntil: "networkidle" });
    assert.equal(await page.locator("[data-p=fajr] time").textContent(), "—");
    assert.equal(await page.locator("[data-p=isha] time").textContent(), "—");
    assert.ok(await page.locator("#polaire").isVisible());
    assert.ok(["Dhuhr", "Asr"].includes(await page.locator("#prochaine-nom").textContent()));
    await page.goto(BASE + urlVille(PARIS, "fr"), { waitUntil: "networkidle" });
    assert.equal(await page.locator("#polaire").isVisible(), false);
  } finally { await b.close(); }
});

test("CSP servie : 'self' seulement sur les pages horaires, pages Coran strictes", async () => {
  const csp = async (u) => (await fetch(BASE + u)).headers.get("content-security-policy");
  for (const u of [urlVille(PARIS, "fr"), urlVille(CASA, "ar"), urlPays(paysDe.get("FR"), "en")]) assert.match(await csp(u), /script-src 'self' 'unsafe-inline'/, u);
  for (const u of ["/issra/fr/coran/1-al-fatiha/", "/issra/en/quran/"]) {
    const c = await csp(u);
    assert.match(c, /script-src 'unsafe-inline'; worker-src 'self'/, u);
    assert.doesNotMatch(c, /(script|style)-src 'self'/, u);
  }
});
