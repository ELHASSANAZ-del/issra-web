// Corrections relecteur #3 (W1b) : La Mecque, comptes et pluriels, ecriture arabe, sans JavaScript, cibles tactiles,
// date hegirienne, prochaine priere annoncee, fuseaux anciens, donnees sans invisibles, similarite des pages.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { chromium } from "playwright";
import { villes, urlVille, urlPays, LANGUES_H, publiee, INVISIBLES } from "../src/lib/villes.mjs";
import { zoneConnue } from "../src/lib/fuseau.mjs";
import { mesurer } from "../scripts/similarite.mjs";

const BASE = process.env.ISSRA_URL || "http://localhost:4391";
const { liste, pays, paysDe } = villes();
const trouve = (id) => liste.find((v) => v.id === id);
const lire = (u) => { const f = "dist" + u + "index.html"; if (!existsSync(f)) assert.fail(`construction absente : ${u}`); return readFileSync(f, "utf8"); };
const visible = (h) => h.match(/<main[^>]*>([\s\S]*?)<\/main>/)[1].replace(/<(script|style|svg)[\s\S]*?<\/\1>/g, " ").replace(/<[^>]+>/g, " ");
const MECQUE = trouve(104515), PARIS = trouve(2988507), CASA = trouve(2553604);

test("La Mecque : qibla = la Kaaba, jamais « 0 km » ni boussole", () => {
  for (const l of LANGUES_H) {
    const h = lire(urlVille(MECQUE, l));
    assert.doesNotMatch(visible(h), /(^|\D)0\s*(km|كم)/, l);
    assert.doesNotMatch(h, /<svg viewBox="0 0 64 64"/, `boussole ${l}`);
    assert.match(h, /Kaaba|الكعبة/, l);
  }
  assert.match(lire(urlVille(PARIS, "fr")), /<svg viewBox="0 0 64 64"/, "boussole ailleurs");
});

test("racine : nombre de villes = pages publiees de la langue (arabe compris)", () => {
  for (const l of LANGUES_H) {
    const n = liste.filter((v) => publiee(v, l)).length;
    const h = lire(`/issra/${l}/${{ fr: "horaires-priere", ar: "mawaqit-al-salat", en: "prayer-times" }[l]}/`);
    const titre = h.match(/<title>([^<]*)<\/title>/)[1];
    assert.ok(titre.replace(/\D/g, "").includes(String(n)) || h.includes(String(n)), `${l} : ${n} absent`);
    if (l === "ar") assert.ok(n < liste.length / 2, "arabe : pas le total des villes");
  }
});

test("pays a une ville : singulier (FR, EN) et duel/singulier arabe", () => {
  const seul = pays.find((p) => liste.filter((v) => v.cc === p.cc && publiee(v, "fr")).length === 1);
  assert.ok(seul, "un pays a une seule ville");
  const d = (l) => lire(urlPays(seul, l)).match(/<meta name="description" content="([^"]*)"/)[1];
  assert.match(d("fr"), /dans 1 ville /);
  assert.match(d("en"), /for 1 city in/);
  for (const p of pays) for (const l of LANGUES_H) if (existsSync("dist" + urlPays(p, l) + "index.html")) assert.doesNotMatch(lire(urlPays(p, l)), /dans 1 villes|for 1 cities|في 1 مدينة|في 2 مدينة/, `${p.cc} ${l}`);
});

test("arabe : coordonnees et boussole sans lettres latines N/E/S/W", () => {
  const h = lire(urlVille(CASA, "ar"));
  const dl = h.match(/<dl class="infos">([\s\S]*?)<\/dl>/)[1].replace(/<[^>]+>/g, " ");
  assert.doesNotMatch(dl, /°\s*[NESWO]\b/);
  assert.match(dl, /°\s*(شمالاً|جنوباً)/);
  assert.doesNotMatch(h.match(/<svg viewBox="0 0 64 64"[\s\S]*?<\/svg>/)[0], />N</);
  assert.match(lire(urlVille(CASA, "fr")).match(/<dl class="infos">[\s\S]*?<\/dl>/)[0], /° N, [\d,]+° O</, "ouest = O en francais");
});

test("textes : « Heure d’Asr », aucune espace manquante avant : en francais", () => {
  const h = lire(urlVille(PARIS, "fr"));
  assert.doesNotMatch(h, /Heure de Asr/);
  assert.doesNotMatch(visible(h), /\S[ ]:\s/, "espace normale avant deux-points (NBSP attendue)");
});

test("donnees : aucun caractere invisible dans data/villes.json", () => {
  const brut = readFileSync("data/villes.json", "utf8");
  assert.doesNotMatch(brut, new RegExp(INVISIBLES.source));
});

test("fuseaux : noms anciens des navigateurs acceptes, nom inconnu = null", () => {
  assert.equal(zoneConnue("Europe/Paris"), "Europe/Paris");
  assert.ok(zoneConnue("Europe/Kyiv"), "Kyiv ou alias Kiev");
  assert.equal(zoneConnue("Lune/Tranquillite"), null);
});

test("similarite : 2 000 paires par langue, aucune au-dessus de 0,60 hors gabarit", { timeout: 300000 }, () => {
  for (const l of LANGUES_H) {
    const r = mesurer(l);
    assert.equal(r.paires, 2000, l);
    assert.ok(r.maxParPays <= 200, `${l} : ${r.maxParPays} paires pour un pays`);
    assert.equal(r.auDessus, 0, `${l} : ${JSON.stringify(r.pires)}`);
  }
});

test("navigateur : sans JavaScript pas de « --:-- », note visible ; FR sans « AH » ; prochaine priere annoncee ; cibles >= 44 px", { timeout: 90000 }, async () => {
  const b = await chromium.launch();
  try {
    const sans = await b.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
    const p0 = await sans.newPage();
    await p0.goto(BASE + urlVille(PARIS, "fr"));
    assert.doesNotMatch(await p0.locator("main").innerText(), /--:--/);
    assert.ok(await p0.locator(".sans-js").isVisible(), "note sans JavaScript");
    assert.ok(await p0.locator("[aria-labelledby=t-an] table").isVisible(), "tableau annuel visible");
    assert.equal(await p0.locator(".mois").isVisible(), false, "mois vide masque");

    const c = await b.newContext({ viewport: { width: 390, height: 844 } });
    const p = await c.newPage();
    await p.clock.setFixedTime(new Date("2026-12-01T09:00:00Z"));
    await p.goto(BASE + urlVille(PARIS, "fr"), { waitUntil: "networkidle" });
    assert.equal(await p.locator(".sans-js").isVisible(), false);
    assert.doesNotMatch(await p.locator(".date").innerText(), /\bAH\b|ap\. ?H|de l.Hégire/);
    assert.equal(await p.locator("[data-prochaine]").getAttribute("aria-current"), "time");
    const petits = await p.evaluate(() => [...document.querySelectorAll("a, button, select")].filter((e) => e.offsetParent && !e.classList.contains("saut"))
      .map((e) => [e.textContent.trim().slice(0, 30), e.getBoundingClientRect()]).filter(([, r]) => r.width < 44 - 0.5 || r.height < 44 - 0.5).map(([t, r]) => `${t} ${Math.round(r.width)}x${Math.round(r.height)}`));
    assert.deepEqual(petits, [], "cibles tactiles");
  } finally { await b.close(); }
});

test("titres : courts (>= 97 % <= 60 caracteres, aucun > 95), sans liste des prieres", () => {
  for (const l of LANGUES_H) {
    const t = liste.filter((v) => publiee(v, l)).map((v) => lire(urlVille(v, l)).match(/<title>([^<]*)<\/title>/)[1]);
    const longs = t.filter((x) => [...x].length > 60).length;
    assert.ok(longs / t.length <= 0.03, `${l} : ${longs}/${t.length} titres > 60`);
    assert.ok(t.every((x) => [...x].length <= 95), `${l} : titre > 95`);
    assert.ok(t.every((x) => !/Fajr|Dhuhr|Maghrib|الفجر/.test(x)), `${l} : liste des prieres dans le titre`);
  }
});
