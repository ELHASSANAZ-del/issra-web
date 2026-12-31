// Reglages d une ville comme dans l app 1.9.21 (CalcMethod.resolve, AsrMethod.defaultFor, HabousRecalage, ReliefTunisie).
// Construction du site seulement : le navigateur recoit le resultat dans les attributs de la page.
import { HABOUS, RELIEF, ZONES_16 } from "./moteur-app-donnees.mjs";
const Z16 = new Set(ZONES_16);
const GROENLAND = new Set(["America/Godthab", "America/Nuuk", "America/Thule", "America/Scoresbysund", "America/Danmarkshavn"]);
const ISNA = new Set(ZONES_16.filter((z) => (/^(America|Canada|US)\//.test(z) || ["Navajo", "Pacific/Honolulu", "Pacific/Johnston"].includes(z)) && !GROENLAND.has(z)));
const PAR_ZONE = {
  "Africa/Casablanca": "MOROCCO", "Africa/El_Aaiun": "MOROCCO", "Europe/Istanbul": "DIYANET", "Europe/Tirane": "DIYANET",
  "Asia/Jakarta": "KEMENAG", "Asia/Pontianak": "KEMENAG", "Asia/Makassar": "KEMENAG", "Asia/Ujung_Pandang": "KEMENAG", "Asia/Jayapura": "KEMENAG",
  "Asia/Kuala_Lumpur": "JAKIM", "Asia/Kuching": "JAKIM", "Asia/Singapore": "MUIS", "Africa/Cairo": "EGYPT", Egypt: "EGYPT",
  "Asia/Riyadh": "MAKKAH", "Asia/Karachi": "KARACHI", "Asia/Qatar": "QATAR", "Asia/Dubai": "UAE", "Africa/Algiers": "ALGERIA", "Africa/Tunis": "TUNISIA",
  "Europe/Sarajevo": "BOSNIA", "Asia/Tashkent": "UZBEKISTAN", "Asia/Samarkand": "UZBEKISTAN", "Europe/Paris": "FRANCE",
};
const HANAFI = new Set(["Asia/Karachi", "Asia/Kolkata", "Asia/Calcutta", "Asia/Dhaka", "Asia/Dacca", "Asia/Kabul", "Asia/Tashkent", "Asia/Samarkand",
  "Asia/Dushanbe", "Asia/Bishkek", "Asia/Frunze", "Asia/Ashgabat", "Asia/Ashkhabad", "Asia/Almaty", "Asia/Qyzylorda", "Asia/Qostanay", "Asia/Aqtobe", "Asia/Aqtau", "Asia/Atyrau", "Asia/Oral"]);
const plan = (la, lo, lb, mb, ref) => Math.hypot((la - lb) * 111.2, (lo - mb) * 111.2 * Math.cos((ref * Math.PI) / 180));
function km(a, b, c, d) {
  const r = Math.PI / 180, x = Math.sin(((c - a) * r) / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin(((d - b) * r) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(Math.min(1, x)));
}
export const methodeZone = (tz) => { const m = ISNA.has(tz) ? "ISNA" : PAR_ZONE[tz] ?? "MWL"; return m === "DIYANET" && Z16.has(tz) ? "DIYANET_16" : m; };
export const asrZone = (tz) => (HANAFI.has(tz) ? "HANAFI" : "STANDARD");
const proche = (liste, dist) => liste.reduce((b, p) => { const d = dist(p); return d < b[0] ? [d, p] : b; }, [Infinity, null]);
/** @returns {{methode, asr, habous, relief}} a passer tel quel a calculerApp. */
export function reglages({ lat, lon, tz }) {
  const londres = tz === "Europe/London" && plan(lat, lon, 51.5177, -0.0656, 51.5177) <= 32;
  const methode = londres ? "LONDRES" : methodeZone(tz);
  const h = methode === "MOROCCO" ? proche(HABOUS, (p) => km(lat, lon, p[1], p[2])) : null;
  const t = methode === "TUNISIA" ? proche(RELIEF, (p) => plan(lat, lon, p[0] / 100, p[1] / 100, lat)) : null;
  return { methode, asr: asrZone(tz), habous: h && h[0] <= 25 ? h[1].slice(1) : null, relief: t && t[0] <= 100 ? t[1].slice(2) : null };
}
