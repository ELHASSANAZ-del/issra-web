// Modele des pages « horaires de priere » : villes GeoNames (data/villes.json), slugs, pays, methode, qibla, voisines.
// Tout est deterministe (meme entree -> meme sortie) : aucune date courante, aucun appel reseau.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { calculer, definis, hhmm } from "./horaires.mjs";
import { calculerApp } from "./moteur-app.mjs";
import { reglages, methodeZone, asrZone } from "./moteur-app-lieu.mjs";
import { decalageH } from "./fuseau.mjs";

export const LANGUES_H = ["fr", "ar", "en"];
export const SEG_H = { fr: "horaires-priere", ar: "mawaqit-al-salat", en: "prayer-times" };
// Tableau annuel (1er de chaque mois) : annee civile de la construction, l annee suivante des le 1er novembre.
// Date de construction = SOURCE_DATE_EPOCH si fournie (constructions reproductibles), sinon l horloge.
// Reconstruction annuelle obligatoire avant le 1er janvier (registre : REPRISE issra-web, echeance 01/11 de chaque annee).
// Les tableaux statiques dependent des regles de fuseau embarquees dans Node (tzdata) : Node 22.16 (2025b)
// decale Casablanca d une heure ; 2026e (Node 24.22.3) est valide contre l app et IslamicFinder.
export const TZDATA_MIN = "2026e";
if (!(process.versions.tz >= TZDATA_MIN)) throw new Error(`tzdata ${process.versions.tz} < ${TZDATA_MIN} : construire avec Node >= 24.22`);
if (process.env.CI && !process.env.SOURCE_DATE_EPOCH) throw new Error("CI : SOURCE_DATE_EPOCH obligatoire (ANNEE_REF reproductible)");
export const SOURCE_DATE = process.env.SOURCE_DATE_EPOCH ? "SOURCE_DATE_EPOCH" : "horloge";
const BUILD = process.env.SOURCE_DATE_EPOCH ? new Date(+process.env.SOURCE_DATE_EPOCH * 1000) : new Date();
export const ANNEE_REF = BUILD.getUTCFullYear() + (BUILD.getUTCMonth() >= 10 ? 1 : 0);

// Territoires : nom et rattachement affiches (decision a trancher, voir PLANCHE). Cle = code GeoNames.
export const TERRITOIRES = {
  EH: { cc: "MA" }, // villes du Sahara rattachees au Maroc
  PS: { noms: { fr: "Palestine", ar: "فلسطين", en: "Palestine" } },
};
const VILLE_PAYS = { 281184: "PS" }; // Jerusalem (GeoNames IL) -> Palestine

// Ancien reglage par pays : ne sert plus qu a reperer les doublons (tabMin), pour que les adresses deja en ligne ne bougent pas.
// Les heures affichees suivent l app 1.9.21 (moteur-app.mjs, reglages par fuseau et par ville).
const METHODE_PAYS = {
  MA: "MOROCCO", EH: "MOROCCO", FR: "FRANCE",
  US: "ISNA", CA: "ISNA",
  SA: "MAKKAH", AE: "MAKKAH", KW: "MAKKAH", QA: "MAKKAH", BH: "MAKKAH", OM: "MAKKAH", YE: "MAKKAH",
  EG: "EGYPT", SD: "EGYPT", LY: "EGYPT", SY: "EGYPT", LB: "EGYPT", JO: "EGYPT", PS: "EGYPT", IQ: "EGYPT", MY: "EGYPT", ID: "EGYPT", BN: "EGYPT", SG: "EGYPT",
  PK: "KARACHI", IN: "KARACHI", BD: "KARACHI", AF: "KARACHI", NP: "KARACHI", LK: "KARACHI",
};
export const methodePays = (cc) => METHODE_PAYS[cc] ?? "MWL";
// Asr hanafite par defaut la ou l ecole hanafite domine.
const HANAFI = new Set(["PK", "IN", "BD", "AF", "TR", "AZ", "KZ", "UZ", "TM", "TJ", "KG", "BA", "AL", "XK", "MK"]);
export const asrPays = (cc) => (HANAFI.has(cc) ? "HANAFI" : "STANDARD");

export const slug = (s) => s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/ß/g, "ss").replace(/[æ]/g, "ae").replace(/[øØ]/g, "o").replace(/[łŁ]/g, "l").replace(/[đĐ]/g, "d").replace(/ı/g, "i").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

// Noms de pays figes (data/pays-noms.json, scripts/pays-noms.mjs) : les URL ne dependent pas de la version d ICU de Node.
let NOMS_PAYS;
export const nomPays = (cc, l) => {
  if (TERRITOIRES[cc]?.noms?.[l]) return TERRITOIRES[cc].noms[l];
  NOMS_PAYS ??= JSON.parse(readFileSync(join(process.cwd(), "data", "pays-noms.json"), "utf8")).noms;
  const n = NOMS_PAYS[cc]?.[l];
  if (!n) throw new Error(`pays ${cc} absent de data/pays-noms.json : node scripts/pays-noms.mjs`);
  return n;
};
const nettoyerRegion = (s) => s?.replace(/^(Région|Region|Province de|Province of|Wilaya de|Préfecture de|Gouvernorat de)\s+/i, "").replace(/\s+(Region|Province|Governorate|Prefecture|Wilaya)$/i, "") ?? null;

// Noms affiches : apostrophe typographique (Ta’if, L’Haÿ-les-Roses), comme les textes d interface ; les slugs restent
// calcules sur le nom brut (slug traite ' et ’ de la meme facon) et la recherche ignore les deux.
export const typo = (s) => s?.replace(/'/g, "\u2019") ?? s;
// Noms GeoNames inexploitables (numeros de « chak » du Pendjab ecrits en toutes lettres : « Chak Thirty-one -Eleven Left ») :
// villes non publiees plutot qu un titre faux.
export const NOM_ABERRANT = /^Chak\b.*\b(One|Two|Three|Four|Five|Six|Seven|Eight|Nine|Ten|Eleven|Twelve|Thirteen|Fourteen|Fifteen|Sixteen|Seventeen|Eighteen|Nineteen|Twenty|Thirty|Forty|Fifty|Sixty|Seventy|Eighty|Ninety|Hundred)\b/;

// Qibla : azimut du grand cercle vers la Kaaba (21.4225 N, 39.8262 E), et distance (km).
const KAABA = [21.4225, 39.8262];
const R = Math.PI / 180;
export function qibla(lat, lon) {
  const [p1, p2, dl] = [lat * R, KAABA[0] * R, (KAABA[1] - lon) * R];
  const az = Math.atan2(Math.sin(dl), Math.cos(p1) * Math.tan(p2) - Math.sin(p1) * Math.cos(dl)) / R;
  return Math.round(((az % 360) + 360) % 360 * 10) / 10;
}
export function distanceKm(lat1, lon1, lat2, lon2) {
  const a = Math.sin(((lat2 - lat1) * R) / 2) ** 2 + Math.cos(lat1 * R) * Math.cos(lat2 * R) * Math.sin(((lon2 - lon1) * R) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(a));
}

// Nom arabe utilisable : uniquement l ecriture arabe (GeoNames range parfois sous « ar » une translitteration latine
// ou un melange cyrillique/thai/bengali), chiffres, espaces et ponctuation de nom.
export const arabeSeul = (s) => /^[\p{Script_Extensions=Arabic}0-9\s'’(),.-]+$/u.test(s ?? "") && /\p{Script=Arabic}/u.test(s);
// Marques bidi et caracteres invisibles (R6), retires par scripts/villes.mjs a la generation : U+200B-200F, U+202A-202E, U+2066-2069, U+FEFF.
const PLAGES = [[0x200b, 0x200f], [0x202a, 0x202e], [0x2066, 0x2069], [0xfeff, 0xfeff]];
export const INVISIBLES = new RegExp("[" + PLAGES.map(([a, b]) => String.fromCharCode(a) + "-" + String.fromCharCode(b)).join("") + "]", "g");

let cache;
// Tableau annuel en minutes (null = « — ») pour comparer deux villes ; ecart = plus grand ecart en minutes.
const minutes = new Map();
const enMinutes = (t) => t.flatMap((r) => Object.entries(r).filter(([k]) => k !== "mois").map(([, x]) => (x === "—" ? null : +x.slice(0, 2) * 60 + +x.slice(3))));
const tabMin = (v) => minutes.get(v) ?? minutes.set(v, enMinutes(tableau(v, calculer, { methode: methodePays(v.cc), asr: asrPays(v.cc) }))).get(v);
const affichees = new Map();
const tabApp = (v) => affichees.get(v) ?? affichees.set(v, enMinutes(tableauAnnuel(v))).get(v);
const ecartMin = (a, b) => { const A = tabMin(a), B = tabMin(b); let e = 0; for (let i = 0; i < A.length; i++) e = Math.max(e, (A[i] === null) !== (B[i] === null) ? Infinity : A[i] === null ? 0 : Math.abs(A[i] - B[i])); return e; };
// Heures affichees jumelles a moins de 5 km : au plus une heure de l annee differe, d une minute. Pays pas encore en ligne seulement.
const TEMOINS = new Set([1818550]); // Tiu Keng Leng : page de l echantillon controle (tests/echantillon.txt), gardee
const jumelles = (a, b, d) => {
  if (d >= 5 || PALIER_1.includes(a.cc) || TEMOINS.has(b.id)) return false;
  const A = tabApp(a), B = tabApp(b), n = A.filter((x, i) => x !== B[i]).length;
  return n <= 1 && A.every((x, i) => x === B[i] || (x !== null && B[i] !== null && Math.abs(x - B[i]) <= 1));
};
export function villes() {
  if (cache) return cache;
  const d = JSON.parse(readFileSync(join(process.cwd(), "data", "villes.json"), "utf8"));
  const col = Object.fromEntries(d.colonnes.map((c, i) => [c, i]));
  const liste = d.villes.filter((r) => !NOM_ABERRANT.test(r[col.en] ?? r[col.nom])).map((r) => {
    const cc = VILLE_PAYS[r[col.id]] ?? TERRITOIRES[r[col.cc]]?.cc ?? r[col.cc];
    const a1 = r[col.a1];
    return {
      id: r[col.id], cc, lat: r[col.lat], lon: r[col.lon], pop: r[col.pop], tz: r[col.tz], arabe: arabeSeul(r[col.ar]),
      noms: { fr: typo(r[col.fr] ?? r[col.nom]), ar: r[col.ar] ?? r[col.nom], en: typo(r[col.en] ?? r[col.nom]) },
      region: a1 ? { fr: typo(nettoyerRegion(a1[1] ?? a1[0])), ar: arabeSeul(a1[2]) ? nettoyerRegion(a1[2]) : null, en: typo(nettoyerRegion(a1[3] ?? a1[0])) } : null,
      bases: { fr: slug(r[col.fr] ?? r[col.ascii] ?? r[col.nom]) || slug(r[col.ascii] || r[col.nom]) || String(r[col.id]), en: slug(r[col.en] ?? r[col.ascii] ?? r[col.nom]) || slug(r[col.ascii] || r[col.nom]) || String(r[col.id]) },
      regionSlugs: a1 ? { fr: slug(a1[1] ?? a1[0]), en: slug(a1[3] ?? a1[0]) } : { fr: "", en: "" },
    };
  });
  // Doublons GeoNames : meme nom a moins de 3 km (« Mandaluyong » / « Mandaluyong City ») ou arrondissement numerote
  // d une ville plus peuplee a moins de 15 km (« Paris 16 Passy », « Marseille 08 ») : la plus peuplee reste.
  const garde = [], proches = new Map(), cleP = (v) => `${v.cc},${Math.round(v.lat * 20)},${Math.round(v.lon * 20)}`;
  const parNomEn = new Map();
  for (const v of liste) { const k = `${v.cc},${slug(v.noms.en)}`; (parNomEn.get(k) ?? parNomEn.set(k, []).get(k)).push(v); }
  for (const v of [...liste].sort((a, b) => b.pop - a.pop || a.id - b.id)) {
    const n = slug(v.noms.en), [ci, cj] = [Math.round(v.lat * 20), Math.round(v.lon * 20)];
    let doublon = false;
    for (let i = ci - 1; i <= ci + 1 && !doublon; i++) for (let j = cj - 1; j <= cj + 1 && !doublon; j++)
      for (const w of proches.get(`${v.cc},${i},${j}`) ?? []) { const m = slug(w.noms.en), d = distanceKm(v.lat, v.lon, w.lat, w.lon); if (((n.startsWith(m) || m.startsWith(n)) && d < 3)) { doublon = true; break; } }
    const mere = n.match(/^([a-z][a-z-]{2,}?)-\d/)?.[1]; // « paris-16-passy » -> « paris »
    if (!doublon && mere) doublon = (parNomEn.get(`${v.cc},${mere}`) ?? []).some((w) => distanceKm(v.lat, v.lon, w.lat, w.lon) < 15);
    // Meme lieu sous deux noms (« Majuro » / « Delap-Uliga-Djarrit », « Turaif » / « Ţurayf ») : meme pays, meme fuseau et
    // tableau annuel identique a moins de 12 km, ou a 1 min pres a moins de 2 km (3 km d une ville 10 fois plus peuplee :
    // quartier, « Tsim Sha Tsui » / « Hong Kong »), d une ville plus peuplee = meme page
    // (contenu mince evite, scripts/similarite.mjs) ; la plus peuplee reste.
    for (let i = ci - 2; i <= ci + 2 && !doublon; i++) for (let j = cj - 2; j <= cj + 2 && !doublon; j++)
      for (const w of proches.get(`${v.cc},${i},${j}`) ?? []) {
        if (w.tz !== v.tz) continue;
        const d = distanceKm(v.lat, v.lon, w.lat, w.lon), e = d < 12 ? ecartMin(w, v) : Infinity;
        if (e === 0 || jumelles(w, v, d) || (e <= 1 && (d < 2 || (d < 3 && w.pop >= 10 * v.pop)))) { doublon = true; break; }
      }
    if (doublon) continue;
    garde.push(v); (proches.get(cleP(v)) ?? proches.set(cleP(v), []).get(cleP(v))).push(v);
  }
  liste.length = 0; liste.push(...garde.sort((a, b) => a.id - b.id));
  // Slug unique par pays et par langue : nom, puis nom-region, puis nom-id (la plus peuplee garde le nom seul).
  const parPays = new Map();
  for (const v of liste) (parPays.get(v.cc) ?? parPays.set(v.cc, []).get(v.cc)).push(v);
  for (const vs of parPays.values()) {
    vs.sort((a, b) => b.pop - a.pop || a.id - b.id);
    for (const l of ["fr", "en"]) {
      const pris = new Set();
      for (const v of vs) {
        const b = v.bases[l], r = v.regionSlugs[l];
        let s = b;
        if (pris.has(s) && r) s = `${b}-${r}`;
        if (pris.has(s)) s = `${b}-${v.id}`;
        pris.add(s); (v.slugs ??= {})[l] = s;
      }
      for (const v of vs) v.slugs.ar = v.slugs.en; // l arabe reprend le slug anglais (comme les pays)
    }
  }
  // Pays : slug par langue (ar reprend le slug anglais), methode, villes.
  const pays = [...parPays.keys()].sort().map((cc) => ({
    cc, villes: parPays.get(cc), methode: methodeZone(parPays.get(cc)[0].tz), asr: asrZone(parPays.get(cc)[0].tz),
    noms: Object.fromEntries(LANGUES_H.map((l) => [l, nomPays(cc, l)])),
    slugs: { fr: slug(nomPays(cc, "fr")), en: slug(nomPays(cc, "en")), ar: slug(nomPays(cc, "en")) },
  }));
  const paysDe = new Map(pays.map((p) => [p.cc, p]));
  for (const l of LANGUES_H) { const vus = new Set(); for (const p of pays) { if (vus.has(p.slugs[l])) p.slugs[l] += "-" + p.cc.toLowerCase(); vus.add(p.slugs[l]); } }
  for (const v of liste) v.pays = paysDe.get(v.cc);
  // Voisines : 6 villes les plus proches du meme pays (grille de 2 degres pour rester rapide).
  for (const vs of parPays.values()) {
    const grille = new Map(), cle = (a, b) => `${a},${b}`;
    for (const v of vs) { const k = cle(Math.floor(v.lat / 2), Math.floor(v.lon / 2)); (grille.get(k) ?? grille.set(k, []).get(k)).push(v); }
    for (const v of vs) {
      let cands = [], r = 1;
      while (r <= 8) {
        cands = [];
        const [gi, gj] = [Math.floor(v.lat / 2), Math.floor(v.lon / 2)];
        for (let i = gi - r; i <= gi + r; i++) for (let j = gj - r; j <= gj + r; j++) for (const w of grille.get(cle(i, j)) ?? []) if (w !== v) cands.push(w);
        if (cands.length >= 6) break;
        r *= 2;
      }
      // Quartiers d une meme ville (< 5 km) seulement en dernier recours : on propose d abord de vraies villes voisines.
      const tri = cands.map((w) => [distanceKm(v.lat, v.lon, w.lat, w.lon), w]).sort((a, b) => (a[0] < 5) - (b[0] < 5) || a[0] - b[0] || a[1].id - b[1].id);
      v.voisines = tri.slice(0, 6).map((x) => x[1]);
    }
  }
  // Precision du titre quand deux villes du meme pays portent le meme nom : region, sinon coordonnees.
  for (const l of LANGUES_H) for (const vs of parPays.values()) {
    const compte = (f) => { const c = new Map(); for (const v of vs) c.set(f(v), (c.get(f(v)) ?? 0) + 1); return c; };
    const parNom = compte((v) => v.noms[l]), parNomRegion = compte((v) => v.noms[l] + "|" + (v.region?.[l] ?? ""));
    for (const v of vs) {
      v.ext ??= {};
      const r = v.region?.[l];
      v.ext[l] = parNom.get(v.noms[l]) < 2 ? null : r && r !== v.noms[l] && parNomRegion.get(v.noms[l] + "|" + r) < 2 ? r : `${v.lat.toFixed(2)}, ${v.lon.toFixed(2)}`;
    }
  }
  cache = { liste, pays, paysDe };
  return cache;
}

// Publication par paliers (D20261129071825635 : quota Firebase Spark, <= 10 000 pages par palier, palier suivant
// seulement apres lecture du transfert servi). ISSRA_PALIER=tout : construction complete pour les tests, jamais archivee.
const PALIER_1 = ["MA", "FR", "BE", "SA", "EG", "DZ", "TN", "TR", "ID", "PK"];
// Palier 2 (plan de vente valide par Billal 13/12, point 9 : pages par ville ; marches pub GB AE) : palier 1 + Royaume-Uni
// (Londres, Birmingham...) et Golfe (AE QA KW), < 10 000 pages. Publie seulement apres lecture du transfert servi (Air) :
// le palier par defaut reste 1 tant que ISSRA_PALIER=2 n est pas pose a la publication.
export const PALIERS = { 1: PALIER_1, 2: [...PALIER_1, "GB", "AE", "QA", "KW"] };
export const PALIER_NOM = process.env.ISSRA_PALIER ?? "1";
if (PALIER_NOM !== "tout" && !PALIERS[PALIER_NOM]) throw new Error(`ISSRA_PALIER inconnu : ${PALIER_NOM}`);
const PALIER = PALIER_NOM === "tout" ? null : new Set(PALIERS[PALIER_NOM]);
export const dansPalier = (v) => !PALIER || PALIER.has(v.pays.cc);
// Publication par langue : une page arabe n existe que si GeoNames donne le nom arabe de la ville (aucun titre en lettres latines).
export const publiee = (v, l) => dansPalier(v) && (l !== "ar" || v.arabe);
export const villesDe = (p, l) => p.villes.filter((v) => publiee(v, l));
export const paysPublie = (p, l) => villesDe(p, l).length > 0;

export const urlVille = (v, l) => `/issra/${l}/${SEG_H[l]}/${v.pays.slugs[l]}/${v.slugs[l]}/`;
export const urlPays = (p, l) => `/issra/${l}/${SEG_H[l]}/${p.slugs[l]}/`;
export const urlRacine = (l) => `/issra/${l}/${SEG_H[l]}/`;

// Tableau annuel statique : horaires du 1er de chaque mois de ANNEE_REF (methode et asr par defaut du pays).
// Reglages de la ville, comme l app les choisit (calcules une fois).
const parVille = new Map();
export const reglagesVille = (v) => parVille.get(v.id) ?? parVille.set(v.id, reglages(v)).get(v.id);
export const tableauAnnuel = (v) => tableau(v, calculerApp, reglagesVille(v));
function tableau(v, moteur, r) {
  return Array.from({ length: 12 }, (_, i) => {
    const t = moteur({ annee: ANNEE_REF, mois: i + 1, jour: 1, lat: v.lat, lon: v.lon, tzOffsetHours: decalageH(v.tz, ANNEE_REF, i + 1, 1), ...r });
    const ok = definis({ annee: ANNEE_REF, mois: i + 1, jour: 1, lat: v.lat, asr: r.asr });
    return { mois: i + 1, ...Object.fromEntries(Object.entries(t).map(([k, m]) => [k, ok[k] ? hhmm(m) : "—"])) };
  });
}
