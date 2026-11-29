// Pages horaires de l echantillon (tests/echantillon.txt) a 390 px sur la construction servie (ISSRA_URL) :
// statut 200, 0 requete hors liste blanche, 0 cookie, 0 erreur/avertissement console, 0 debordement horizontal,
// aucune heure « -- » une fois le script execute, un h1, JS <= 60 Ko gzip.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { chromium } from "playwright";

const BASE = process.env.ISSRA_URL || "http://localhost:4391";
const autorises = readFileSync("tests/domaines-autorises.txt", "utf8").split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
const hoteAutorise = (h) => h === new URL(BASE).hostname || autorises.some((d) => h === d || h.endsWith("." + d));
const URLS = readFileSync("tests/echantillon.txt", "utf8").split("\n").map((l) => l.trim())
  .filter((l) => l.startsWith("/") && /\/(horaires-priere|mawaqit-al-salat|prayer-times)\//.test(l));
const poids = new Map();
const gzipUrl = async (u) => poids.get(u) ?? poids.set(u, gzipSync(Buffer.from(await (await fetch(u)).arrayBuffer())).length).get(u);

test(`horaires : ${URLS.length} pages de l echantillon, reseau, cookies, console, debordement, JS`, { timeout: 900000 }, async () => {
  assert.ok(URLS.length >= 150, `echantillon horaires : ${URLS.length} URL`);
  const b = await chromium.launch();
  const defauts = [];
  try {
    const c = await b.newContext({ viewport: { width: 390, height: 844 } });
    for (const p of URLS) {
      const page = await c.newPage();
      const hors = [], scripts = [], consoleMsg = [];
      page.on("request", (r) => { const u = new URL(r.url()); if (!u.protocol.startsWith("data") && !hoteAutorise(u.hostname)) hors.push(r.url()); if (r.resourceType() === "script") scripts.push(r.url()); });
      page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") consoleMsg.push(m.text()); });
      page.on("pageerror", (e) => consoleMsg.push(String(e)));
      const rep = await page.goto(BASE + p, { waitUntil: "networkidle" });
      const etat = await page.evaluate(() => ({
        debord: document.documentElement.scrollWidth > window.innerWidth,
        tirets: /--:--/.test(document.querySelector("main")?.innerText ?? ""),
        h1: document.querySelectorAll("h1").length,
      }));
      let js = 0;
      for (const s of scripts) js += await gzipUrl(s);
      if (rep.status() !== 200) defauts.push(`${p} : statut ${rep.status()}`);
      if (hors.length) defauts.push(`${p} : hors liste blanche ${hors.join(" ")}`);
      if (consoleMsg.length) defauts.push(`${p} : console ${consoleMsg.join(" | ")}`);
      if (etat.debord) defauts.push(`${p} : debordement horizontal`);
      if (etat.tirets) defauts.push(`${p} : heure --:--`);
      if (etat.h1 !== 1) defauts.push(`${p} : ${etat.h1} h1`);
      if (js > 60 * 1024) defauts.push(`${p} : JS ${js} o gzip`);
      await page.close();
    }
    assert.deepEqual(await c.cookies(), [], "cookie depose");
  } finally { await b.close(); }
  assert.deepEqual(defauts, []);
});
