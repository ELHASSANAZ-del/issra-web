// Page ville : horaires du jour, prochaine priere, mois en cours. Calcul local (meme moteur que l app), aucun appel reseau.
// Reglages (methode, Asr) gardes dans localStorage seulement si l utilisateur les change ; aucun cookie.
import { calculer, hhmm } from "../lib/horaires.mjs";
import { decalageH, maintenant } from "../lib/fuseau.mjs";

const racine = document.querySelector("[data-ville]");
if (racine) {
  const { lat, lon, tz, m, a, lang } = racine.dataset;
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
  const fmtJour = new Intl.DateTimeFormat(L.locale, { weekday: "short", day: "numeric", timeZone: "UTC" });
  const fmtMois = new Intl.DateTimeFormat(L.locale, { month: "long", year: "numeric", timeZone: "UTC" });
  const duree = (min) => { const h = Math.floor(min / 60), mn = min % 60; return (h ? new Intl.NumberFormat(L.locale, { style: "unit", unit: "hour" }).format(h) + " " : "") + new Intl.NumberFormat(L.locale, { style: "unit", unit: "minute" }).format(mn); };

  function rendre() {
    const n = maintenant(tz), t = jour(n.annee, n.mois, n.jour), utc = new Date(Date.UTC(n.annee, n.mois - 1, n.jour));
    document.getElementById("date-jour").textContent = fmtDate.format(utc) + " · " + fmtHijri.format(utc);
    // Prochaine priere (le lever du soleil n est pas une priere) ; apres Isha : Fajr de demain.
    let prochaine = ORDRE.find((k) => k !== "lever" && t[k] > n.minutes), ecart;
    if (prochaine) ecart = t[prochaine] - n.minutes;
    else { const d = new Date(utc.getTime() + 864e5); prochaine = "fajr"; ecart = jour(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()).fajr + 1440 - n.minutes; }
    for (const k of ORDRE) {
      const li = document.querySelector(`[data-p="${k}"]`);
      li.querySelector("time").textContent = hhmm(t[k]);
      li.toggleAttribute("data-prochaine", k === prochaine);
    }
    document.getElementById("prochaine-nom").textContent = L.prieres[prochaine];
    document.getElementById("prochaine-heure").textContent = hhmm(t[prochaine] ?? 0);
    document.getElementById("prochaine-dans").textContent = L.dans + " " + duree(ecart);
    // Mois en cours, jour courant marque.
    const nb = new Date(Date.UTC(n.annee, n.mois, 0)).getUTCDate(), corps = document.getElementById("mois-corps");
    document.getElementById("mois-titre").textContent = fmtMois.format(utc);
    const lignes = [];
    for (let d = 1; d <= nb; d++) {
      const x = jour(n.annee, n.mois, d), tr = document.createElement("tr");
      if (d === n.jour) tr.setAttribute("aria-current", "date");
      const th = document.createElement("th"); th.scope = "row"; th.textContent = fmtJour.format(new Date(Date.UTC(n.annee, n.mois - 1, d))); tr.append(th);
      for (const k of ORDRE) { const td = document.createElement("td"); td.textContent = hhmm(x[k]); tr.append(td); }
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
