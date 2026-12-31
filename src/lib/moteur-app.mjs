// Port JS du calcul de l app 1.9.21 (PrayerTimes.kt : calcule, computePrecis, computeRecale, jamaisAvantLeCoucher).
// Sans dependance ni donnee lourde : la page de la ville porte ses propres corrections (moteur-app-lieu.mjs).
// horaires.mjs garde l ancien moteur : il ne sert plus qu au choix des villes publiees, pour des adresses stables.
// Hors port : tables telechargees (Habous, JAKIM), mosquee choisie, angles et minutes personnels.
const plafond = { heure: true, maghribPlafond: true };
// f, i : angles ; im : minutes fixes apres Maghrib ; m : minutes ajoutees [Fajr, lever, Dhuhr, Asr, Maghrib, Isha].
const M = (f, i, im, m, r = {}) => ({ f, i, im, m: m ?? [0, 0, 0, 0, 0, 0], h0: 0.833, ...r });
export const METHODES_APP = {
  MWL: M(18, 17, null, null, plafond),
  ISNA: M(15, 15, null, null, plafond),
  EGYPT: M(19.5, 17.5, null, null, plafond),
  MAKKAH: M(18.5, null, 90, null, { ...plafond, ramadan: 120 }),
  KARACHI: M(18, 18, null, null, plafond),
  MOROCCO: M(19, 17, null, [0, -8, 6, 1, 8, 1]),
  FRANCE: M(12, 12, null, null, plafond),
  DIYANET: M(18, 17, null, [0, -7, 5, 4, 7, 0]),
  DIYANET_16: M(18, 16, null, [0, -7, 5, 4, 7, 0], { variante: true }),
  KEMENAG: M(20, 18, null, [2, -4, 3, 2, 3, 2], { h0: 0.77, plafond: true, precis: true }),
  JAKIM: M(18, 18, null, [1, -1, 2, 1, 1, 1]),
  MUIS: M(20, 18, null, [1, 1, 2, 1, 1, 1]),
  QATAR: M(18, null, 90, [-1, 0, 1, 1, 3, 3]),
  UAE: M(18, 18.3, null, [-1, -4, 2, 0, 3, -1], { heure: true }),
  BOSNIA: M(18, 16, null, [0, -6, 1, 0, 6, 0], { heure: true }),
  UZBEKISTAN: M(15.5, 15, null, [0, -5, 5, 0, 4, -1], { heure: true }),
  LONDRES: M(18, 18, null, [-7, -3, 5, 2, 4, 5], { heure: true }),
  ALGERIA: M(18, 17, null, [0, 0, 0, 0, 4, 0], { heure: true }),
  TUNISIA: M(18, 18, null, [-1, 0, 7, 0, 3, 1], { heure: true }),
};
export const PROPOSEES = Object.keys(METHODES_APP).filter((k) => !METHODES_APP[k].variante);

const rad = (d) => (d * Math.PI) / 180, deg = (r) => (r * 180) / Math.PI;
const sind = (d) => Math.sin(rad(d)), cosd = (d) => Math.cos(rad(d)), tand = (d) => Math.tan(rad(d));
const mod = (a, n) => ((a % n) + n) % n;
const acosd = (x) => deg(Math.acos(Math.max(-1, Math.min(1, x))));
const jour1440 = (n) => mod(n, 1440);

function jourJulien(y, m, d) {
  if (m <= 2) { y -= 1; m += 12; }
  const a = Math.floor(y / 100), b = 2 - a + Math.floor(a / 4);
  return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + b - 1524.5;
}
function soleil0h(jd) {
  const d = jd - 2451545;
  const g = mod(357.529 + 0.98560028 * d, 360), q = mod(280.459 + 0.98564736 * d, 360);
  const l = mod(q + 1.915 * sind(g) + 0.02 * sind(2 * g), 360), e = 23.439 - 0.00000036 * d;
  const ra = mod(deg(Math.atan2(cosd(e) * sind(l), cosd(l))), 360) / 15;
  return { decl: deg(Math.asin(sind(e) * sind(l))), eqt: (q / 15 - ra) * 60 };
}
function soleilPrecis(jde) { // Meeus, chapitre 25
  const t = (jde - 2451545) / 36525;
  const l0 = mod(280.46646 + 36000.76983 * t + 0.0003032 * t * t, 360);
  const m = rad(mod(357.52911 + 35999.05029 * t - 0.0001537 * t * t, 360));
  const c = (1.914602 - 0.004817 * t - 0.000014 * t * t) * Math.sin(m) + (0.019993 - 0.000101 * t) * Math.sin(2 * m) + 0.000289 * Math.sin(3 * m);
  const om = 125.04 - 1934.136 * t, la = l0 + c - 0.00569 - 0.00478 * sind(om);
  const eps = 23 + 26 / 60 + (21.448 - 46.815 * t - 0.00059 * t * t + 0.001813 * t * t * t) / 3600 + 0.00256 * cosd(om);
  const ra = deg(Math.atan2(cosd(eps) * sind(la), cosd(la))) / 15;
  const e = l0 - 0.0057183 - ra * 15 - 0.00478 * sind(om) * cosd(eps);
  return { decl: deg(Math.asin(sind(eps) * sind(la))), eqt: (mod(e + 180, 360) - 180) * 4 };
}
const cosH = (lat, decl, alt) => (sind(alt) - sind(lat) * sind(decl)) / (cosd(lat) * cosd(decl));
const altAsr = (lat, decl, facteur) => deg(Math.atan2(1, facteur + tand(Math.abs(lat - decl))));

let fmtMois;
function ramadan(a, m, j) { // calendrier Oumm al-Qoura, comme java.time.chrono.HijrahDate
  fmtMois ??= new Intl.DateTimeFormat("en-u-ca-islamic-umalqura-nu-latn", { month: "numeric", timeZone: "UTC" });
  return parseInt(fmtMois.format(new Date(Date.UTC(a, m - 1, j, 12))), 10) === 9;
}
const minutesIsha = (M, a, m, j) => (M.ramadan && ramadan(a, m, j) ? M.ramadan : M.im);

function leverEtCoucher(jd, lat, lon, tz, M) {
  const midi = 12 + tz - lon / 15;
  const c = (h) => cosH(lat, soleilPrecis(jd + (h - tz) / 24 + 69 / 86400).decl, -M.h0);
  return c(midi) <= 1 && c(midi - 12) >= -1 && c(midi + 12) >= -1;
}

// Aube et nuit selon la saison (formule publique du Moonsighting Committee), methode LONDRES.
const JOURS = [0, 91, 137, 183, 229, 275];
function saison(c, jour, lat, longueur) {
  const v = [0, 1, 2, 3, 2, 1, 0].map((i) => 75 + (c[i] / 55) * lat), i = JOURS.filter((x) => x <= jour).length - 1;
  const fin = i === 5 ? Math.max(longueur, 366) : JOURS[i + 1];
  return v[i] + ((v[i + 1] - v[i]) / (fin - JOURS[i])) * (jour - JOURS[i]);
}
function ecartsLondres(a, m, j, lat, nuit) {
  if (Math.abs(lat) > 55) return [nuit / 7, nuit / 7];
  const an = Date.UTC(a, 0, 1), longueur = (Date.UTC(a + 1, 0, 1) - an) / 864e5, rang = (Date.UTC(a, m - 1, j) - an) / 864e5 + 1;
  const jour = mod(rang + (lat >= 0 ? 10 : -(longueur === 366 ? 173 : 172)), longueur);
  return [saison([28.65, 19.44, 32.74, 48.1], jour, Math.abs(lat), longueur) / 60, saison([25.6, 2.05, -9.21, 6.14], jour, Math.abs(lat), longueur) / 60];
}

// Fajr, lever, midi, Asr, coucher, Isha en heures locales, avant arrondi et minutes de l autorite.
function heuresPrecises(a, m, j, lat, lon, tz, M, facteur, londres) {
  const jd = jourJulien(a, m, j), pos = (h) => soleilPrecis(jd + (h - tz) / 24 + 69 / 86400);
  const moyen = 12 + tz - lon / 15, declMidi = pos(moyen).decl;
  let midi = moyen; for (let k = 0; k < 3; k++) midi = moyen - pos(midi).eqt / 60;
  const possible = (cote, alt) => cosH(lat, declMidi, alt) <= 1 && cosH(lat, pos(moyen + cote * 12).decl, alt) >= -1;
  const passage = (cote, alt) => { let t = moyen; for (let k = 0; k < 10; k++) { const s = pos(t); t = moyen - s.eqt / 60 + (cote * acosd(cosH(lat, s.decl, alt))) / 15; } return t; };
  const lever = passage(-1, -M.h0), coucher = passage(1, -M.h0), normal = possible(-1, -M.h0) && possible(1, -M.h0), nuit = 24 - (coucher - lever);
  const aube = passage(-1, -M.f), pA = (M.f / 60) * nuit;
  const fajr = !normal || (possible(-1, -M.f) && lever - aube <= pA) ? aube : lever - pA;
  const im = minutesIsha(M, a, m, j), ai = M.i ?? 17, soir = passage(1, -ai), pN = (ai / 60) * nuit;
  const isha = im != null ? coucher + im / 60 : !normal || (possible(1, -ai) && soir - coucher <= pN) ? soir : coucher + pN;
  let asr = moyen; for (let k = 0; k < 10; k++) { const s = pos(asr); asr = moyen - s.eqt / 60 + acosd(cosH(lat, s.decl, altAsr(lat, s.decl, facteur))) / 15; }
  if (londres) { const [av, ap] = ecartsLondres(a, m, j, lat, nuit); return [lever - av, lever, midi, asr, coucher, coucher + ap]; }
  return [fajr, lever, midi, asr, coucher, isha];
}

function precis(a, m, j, lat, lon, tz, M, facteur, londres) {
  const h = heuresPrecises(a, m, j, lat, lon, tz, M, facteur, londres);
  const fin = (x, marge, haut) => { const t = mod(x, 24) * 60; return jour1440((haut ? Math.ceil(t - 1e-9) : Math.floor(t + 0.5)) + marge); };
  const r = h.map((x, i) => fin(x, M.m[i], M.plafond || (i === 4 && M.maghribPlafond)));
  const im = M.maghribPlafond ? minutesIsha(M, a, m, j) : null;
  if (im != null) r[5] = jour1440(r[4] + im);
  return r;
}

function zeroHeure(a, m, j, lat, lon, tz, M, facteur) {
  const jd = jourJulien(a, m, j), { decl, eqt } = soleil0h(jd), midi = 12 + tz - lon / 15 - eqt / 60;
  const c = (alt) => cosH(lat, decl, alt), t = (alt) => acosd(c(alt)) / 15;
  const lever = midi - t(-0.833), coucher = midi + t(-0.833), im = minutesIsha(M, a, m, j), ai = M.i ?? 17;
  let fajr = midi - t(-M.f), isha = im != null ? coucher + im / 60 : midi + t(-ai);
  const normal = Math.abs(c(-0.833)) <= 1;
  if (normal) {
    const nuit = 24 - (coucher - lever), pA = (M.f / 60) * nuit, pN = (ai / 60) * nuit;
    if (Math.abs(c(-M.f)) > 1 || lever - fajr > pA) fajr = lever - pA;
    if (im == null && (Math.abs(c(-ai)) > 1 || isha - coucher > pN)) isha = coucher + pN;
  }
  const r = [fajr, lever, midi, midi + t(altAsr(lat, decl, facteur)), coucher, isha].map((x, i) => jour1440(Math.floor(mod(x + M.m[i] / 60, 24) * 60 + 0.5)));
  // Maghrib jamais avant le coucher reel ; Isha a minutes fixes le suit.
  if (normal && leverEtCoucher(jd, lat, lon, tz, M)) {
    const vrai = heuresPrecises(a, m, j, lat, lon, tz, M, 1, false)[4];
    const avance = mod(Math.ceil(vrai * 60 - 1e-9) - r[4] + 720, 1440) - 720;
    if (avance > 0) { r[4] = jour1440(r[4] + avance); if (im != null) r[5] = jour1440(r[5] + avance); }
  }
  return r;
}

/**
 * Minutes depuis minuit, heure locale. habous : [lat, lon, 6 decalages] de la ville Habous proche ; relief : [aube, soir] en
 * Tunisie. Ces deux corrections ne jouent que pour la methode de leur pays, comme dans l app.
 */
export function calculerApp({ annee, mois, jour, lat, lon, tzOffsetHours, methode = "MWL", asr = "STANDARD", habous = null, relief = null }) {
  const M = METHODES_APP[methode], facteur = asr === "HANAFI" ? 2 : 1;
  let r;
  if (methode === "MOROCCO" && habous) {
    const h = heuresPrecises(annee, mois, jour, habous[0], habous[1], tzOffsetHours, M, facteur, false);
    r = h.map((x, i) => jour1440((i === 1 ? Math.ceil : Math.floor)(x * 60 + habous[2 + i])));
  } else if (M.precis || (M.heure && leverEtCoucher(jourJulien(annee, mois, jour), lat, lon, tzOffsetHours, M))) {
    r = precis(annee, mois, jour, lat, lon, tzOffsetHours, M, facteur, methode === "LONDRES");
  } else r = zeroHeure(annee, mois, jour, lat, lon, tzOffsetHours, M, facteur);
  if (methode === "TUNISIA" && relief) r = [r[0] - relief[0], r[1] - relief[1], r[2], r[3], r[4] + relief[1], r[5] + relief[1]].map(jour1440);
  return { fajr: r[0], lever: r[1], dhuhr: r[2], asr: r[3], maghrib: r[4], isha: r[5] };
}
