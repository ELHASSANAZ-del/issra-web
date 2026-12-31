// Les pages de villes donnent les heures de l app 1.9.21 : temoin releve dans l app, a la minute.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { calculerApp, METHODES_APP, PROPOSEES } from "../src/lib/moteur-app.mjs";
import { reglages } from "../src/lib/moteur-app-lieu.mjs";
import { hhmm } from "../src/lib/horaires.mjs";
import { H } from "../src/i18n-horaires.mjs";
const { villes } = JSON.parse(readFileSync(new URL("moteur-app-1921.json", import.meta.url), "utf8"));

test("memes heures que l app 1.9.21, a la minute", () => {
  let n = 0;
  for (const [nom, v] of Object.entries(villes)) for (const [date, attendu] of Object.entries(v.jours)) {
    const [annee, mois, jour] = date.split("-").map(Number);
    const t = calculerApp({ annee, mois, jour, lat: v.lat, lon: v.lon, tzOffsetHours: v.decalage, ...reglages(v) });
    ["fajr", "lever", "dhuhr", "asr", "maghrib", "isha"].forEach((k, i) => { if (attendu[i]) { assert.equal(hhmm(t[k]), attendu[i], `${nom} ${date} ${k}`); n++; } });
  }
  assert.ok(n >= 400, `${n} heures relues`);
});

test("chaque methode a un nom dans les trois langues", () => {
  for (const l of ["fr", "ar", "en"]) for (const k of Object.keys(METHODES_APP)) assert.ok(H[l].methodes[k], `${l} ${k}`);
  assert.equal(PROPOSEES.length, 18);
});
