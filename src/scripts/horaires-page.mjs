// Page ville : horaires du jour, prochaine priere, mois en cours. Calcul local (meme moteur que l app), aucun appel reseau.
// Reglages (methode, Asr) gardes dans localStorage seulement si l utilisateur les change ; aucun cookie.
import { calculer, definis, hhmm } from "../lib/horaires.mjs";
import { decalageH, maintenant, zoneConnue } from "../lib/fuseau.mjs";

const racine = document.querySelector("[data-ville]");
// Fuseau inconnu du navigateur (base IANA ancienne) : alias ancien nom, sinon page sans horaires du jour (note visible).
const tz = racine && zoneConnue(racine.dataset.tz);
if (racine && !tz) document.documentElement.classList.remove("js");
if (racine && tz) {
  const { lat, lon, m, a, lang } = racine.dataset;
  const L = JSON.parse(racine.dataset.l);
  const ORDRE = ["fajr", "lever", "dhuhr", "asr", "maghrib", "isha"];
  const selM = document.getElementById("methode"), selA = document.getElementById("asr");
  const lire = (k, d) => { try { return localStorage.getItem("issra-" + k) || d; } catch { return d; } };
  const ecrire = (k, v) => { try { localStorage.setItem("issra-" + k, v); } catch { /* stockage refuse : reglage pour cette visite */ } };
  selM.value = lire("methode", m); selA.value = lire("asr", a);
  if (!selM.value) selM.value = m;
  const jour = (y, mo, d) => calculer({ annee: y, mois: mo, jour: d, lat: +lat, lon: +lon, tzOffsetHours: decalageH(tz, y, mo, d), methode: selM.value, asr: selA.value });
  const fmtDate = new Intl.DateTimeFormat(L.locale, { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const fmtHijri = new Intl.DateTimeFormat(L.locale.replace(/-u-.*/, "") + "-u-ca-islamic-umalqura" + (lang === "ar" ? "-nu-latn" : ""), { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const fmtSem = new Intl.DateTimeFormat(L.locale, { weekday: "short", timeZone: "UTC" });
  const fmtNum = new Intl.DateTimeFormat(L.locale, { day: "numeric", timeZone: "UTC" });
  const fmtMois = new Intl.DateTimeFormat(L.locale, { month: "long", year: "numeric", timeZone: "UTC" });
  // Francais : sans l ere « AH » (abreviation anglaise), le nom du mois hegirien suffit.
  const hijri = (d) => (lang === "fr" ? fmtHijri.formatToParts(d).filter((p) => p.type !== "era").map((p) => p.value).join("").trim() : fmtHijri.format(d));
  const duree = (min) => { const h = Math.floor(min / 60), mn = min % 60; return (h ? new Intl.NumberFormat(L.locale, { style: "unit", unit: "hour" }).format(h) + " " : "") + new Intl.NumberFormat(L.locale, { style: "unit", unit: "minute" }).format(mn); };

  const def = (y, mo, d) => definis({ annee: y, mois: mo, jour: d, lat: +lat, asr: selA.value });
  const affiche = (t, ok, k) => (ok[k] ? hhmm(t[k]) : "—");
  // Prieres d un jour sur une ligne de temps continue (instants UTC) : Fajr et lever avant Dhuhr, Asr..Isha apres
  // (Isha apres minuit reste la priere du soir, jamais confondue avec la nuit precedente).
  function instants(y, mo, d) {
    const t = jour(y, mo, d), ok = def(y, mo, d), base = Date.UTC(y, mo - 1, d) - decalageH(tz, y, mo, d) * 36e5;
    return ORDRE.filter((k) => k !== "lever" && ok[k]).map((k) => {
      let mn = t[k];
      if ((k === "fajr") && mn > t.dhuhr) mn -= 1440;
      if (k !== "fajr" && k !== "dhuhr" && mn < t.dhuhr) mn += 1440;
      return { k, mn, at: base + mn * 6e4 };
    });
  }
  const decale = (utc, j) => { const x = new Date(utc.getTime() + j * 864e5); return [x.getUTCFullYear(), x.getUTCMonth() + 1, x.getUTCDate()]; };

  function rendre() {
    const n = maintenant(tz), utc = new Date(Date.UTC(n.annee, n.mois - 1, n.jour)), t = jour(n.annee, n.mois, n.jour), ok = def(n.annee, n.mois, n.jour);
    document.getElementById("date-jour").textContent = fmtDate.format(utc) + " · " + hijri(utc);
    // Prochaine priere (le lever du soleil n est pas une priere) : premier instant a venir sur hier, aujourd hui, demain.
    const maint = Date.now(), suite = [-1, 0, 1, 2].flatMap((j) => instants(...decale(utc, j)).map((e) => ({ ...e, j }))).sort((x, y) => x.at - y.at).find((e) => e.at > maint);
    for (const k of ORDRE) {
      const li = document.querySelector(`[data-p="${k}"]`);
      li.querySelector("time").textContent = affiche(t, ok, k);
      const p = k === suite?.k && suite.j === 0; // ligne du jour seulement pour une priere du jour
      li.toggleAttribute("data-prochaine", p);
      if (p) li.setAttribute("aria-current", "time"); else li.removeAttribute("aria-current");
    }
    const nom = document.getElementById("prochaine-nom"), txt = suite ? L.prieres[suite.k] : "—";
    if (nom.textContent !== txt) nom.textContent = txt; // annonce vocale seulement quand la priere change
    document.getElementById("prochaine-heure").textContent = suite ? hhmm(((suite.mn % 1440) + 1440) % 1440) : "--:--";
    // Fajr du lendemain apres Isha : « demain » explicite, la ligne date restant celle d aujourd hui.
    document.getElementById("prochaine-dans").textContent = suite ? (suite.j > 0 ? L.demain + " · " : "") + L.dans + " " + duree(Math.ceil((suite.at - maint) / 6e4)) : "";
    document.getElementById("polaire").hidden = ORDRE.every((k) => ok[k]);
    // Mois en cours, jour courant marque.
    const nb = new Date(Date.UTC(n.annee, n.mois, 0)).getUTCDate(), corps = document.getElementById("mois-corps");
    document.getElementById("mois-titre").textContent = fmtMois.format(utc);
    const lignes = [];
    for (let d = 1; d <= nb; d++) {
      const x = jour(n.annee, n.mois, d), xo = def(n.annee, n.mois, d), tr = document.createElement("tr");
      if (d === n.jour) tr.setAttribute("aria-current", "date");
      // Jour de semaine et numero dans deux spans : en ligne sur grand ecran, empiles sur telephone (colonne etroite).
      const th = document.createElement("th"), sem = document.createElement("span"), dt = new Date(Date.UTC(n.annee, n.mois - 1, d));
      th.scope = "row"; sem.className = "sem"; sem.textContent = fmtSem.format(dt); th.append(sem, " " + fmtNum.format(dt)); tr.append(th);
      for (const k of ORDRE) { const td = document.createElement("td"); td.textContent = affiche(x, xo, k); tr.append(td); }
      lignes.push(tr);
    }
    corps.replaceChildren(...lignes);
    racine.removeAttribute("aria-busy");
  }
  selM.addEventListener("change", () => { ecrire("methode", selM.value); rendre(); });
  selA.addEventListener("change", () => { ecrire("asr", selA.value); rendre(); });
  rendre();
  // Compte a rebours : mise a jour a chaque minute pleine.
  const s = maintenant(tz).secondes;
  setTimeout(() => { rendre(); setInterval(rendre, 60000); }, (60 - s) * 1000);
}
