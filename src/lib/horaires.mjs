// Port JS fidele de PrayerTimes.compute (app Android Issra, commit c4a5550, sha256 du fichier dans tests/horaires-app-20villes.json).
// Meme algorithme PrayTimes simplifie : memes resultats que l app (ecart 0 min teste sur 20 villes, 6720 valeurs). Aucune dependance.
export const METHODES = {
  MWL: { fajr: 18, isha: 17, ishaMin: null },
  ISNA: { fajr: 15, isha: 15, ishaMin: null },
  EGYPT: { fajr: 19.5, isha: 17.5, ishaMin: null },
  MAKKAH: { fajr: 18.5, isha: null, ishaMin: 90 },
  KARACHI: { fajr: 18, isha: 18, ishaMin: null },
  MOROCCO: { fajr: 19, isha: 17, ishaMin: null },
  FRANCE: { fajr: 12, isha: 12, ishaMin: null },
};
const rad = d => (d * Math.PI) / 180, deg = r => (r * 180) / Math.PI;
const sind = d => Math.sin(rad(d)), cosd = d => Math.cos(rad(d)), tand = d => Math.tan(rad(d));
const mod = (a, n) => ((a % n) + n) % n;
const acosd = x => deg(Math.acos(Math.max(-1, Math.min(1, x))));

function julianDay(y, m, day) {
  if (m <= 2) { y -= 1; m += 12; }
  const a = Math.floor(y / 100), b = 2 - a + Math.floor(a / 4);
  return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + day + b - 1524.5;
}
function sunPosition(jd) {
  const d = jd - 2451545.0;
  const g = mod(357.529 + 0.98560028 * d, 360), q = mod(280.459 + 0.98564736 * d, 360);
  const l = mod(q + 1.915 * sind(g) + 0.02 * sind(2 * g), 360), e = 23.439 - 0.00000036 * d;
  const decl = deg(Math.asin(sind(e) * sind(l)));
  const ra = mod(deg(Math.atan2(cosd(e) * sind(l), cosd(l))), 360) / 15;
  return { decl, eqt: (q / 15 - ra) * 60 };
}
export function minutes(h) { // arrondi a la minute comme l app (floor(x*60+0.5)), en minutes depuis minuit
  let t = Math.floor(mod(h, 24) * 60 + 0.5); if (t >= 1440) t -= 1440; return t;
}
export const hhmm = t => String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0');

/** @returns {{fajr,lever,dhuhr,asr,maghrib,isha}} minutes depuis minuit (heure locale selon tzOffsetHours). */
export function calculer({ annee, mois, jour, lat, lon, tzOffsetHours, methode = 'MWL', asr = 'STANDARD' }) {
  const m = METHODES[methode];
  const { decl, eqt } = sunPosition(julianDay(annee, mois, jour));
  const dhuhr = 12 + tzOffsetHours - lon / 15 - eqt / 60;
  const cosH = alt => (sind(alt) - sind(lat) * sind(decl)) / (cosd(lat) * cosd(decl));
  const t = alt => acosd(cosH(alt)) / 15;
  const h0 = 0.833;
  const lever = dhuhr - t(-h0), maghrib = dhuhr + t(-h0);
  let fajr = dhuhr - t(-m.fajr);
  let isha = m.ishaMin != null ? maghrib + m.ishaMin / 60 : dhuhr + t(-(m.isha ?? 17));
  if (Math.abs(cosH(-h0)) <= 1) {
    const nuit = 24 - (maghrib - lever);
    const pf = (m.fajr / 60) * nuit;
    if (Math.abs(cosH(-m.fajr)) > 1 || lever - fajr > pf) fajr = lever - pf;
    if (m.ishaMin == null) {
      const a = m.isha ?? 17, pi = (a / 60) * nuit;
      if (Math.abs(cosH(-a)) > 1 || isha - maghrib > pi) isha = maghrib + pi;
    }
  }
  const facteur = asr === 'HANAFI' ? 2 : 1;
  const altAsr = deg(Math.atan2(1, facteur + tand(Math.abs(lat - decl))));
  const asrT = dhuhr + t(altAsr);
  return { fajr: minutes(fajr), lever: minutes(lever), dhuhr: minutes(dhuhr), asr: minutes(asrT), maghrib: minutes(maghrib), isha: minutes(isha) };
}

/** Horaires definis ce jour (hors moteur de l app, qui renvoie des valeurs repliees) : sans lever ni coucher du soleil
 *  (soleil de minuit, nuit polaire), Fajr, lever, Maghrib et Isha n existent pas ; Asr seulement si le soleil atteint sa hauteur. */
export function definis({ annee, mois, jour, lat, asr = 'STANDARD' }) {
  const { decl } = sunPosition(julianDay(annee, mois, jour));
  const cosH = alt => (sind(alt) - sind(lat) * sind(decl)) / (cosd(lat) * cosd(decl));
  const soleil = Math.abs(cosH(-0.833)) <= 1;
  const altAsr = deg(Math.atan2(1, (asr === 'HANAFI' ? 2 : 1) + tand(Math.abs(lat - decl))));
  return { fajr: soleil, lever: soleil, dhuhr: true, asr: Math.abs(cosH(altAsr)) <= 1, maghrib: soleil, isha: soleil };
}
