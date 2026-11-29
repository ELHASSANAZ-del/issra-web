// Decalage UTC (heures) d un fuseau IANA a 12:00 locale du jour donne, comme l app (ZoneId.rules.getOffset(date 12:00)).
// Sans dependance : Node et navigateur.
export function decalageH(tz, annee, mois, jour) {
  const midi = Date.UTC(annee, mois - 1, jour, 12);
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date(midi)).map((x) => [x.type, x.value]));
  return (Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) - midi) / 3600000;
}
// Date du jour (annee, mois, jour) et minutes depuis minuit dans le fuseau de la ville.
export function maintenant(tz, d = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(d).map((x) => [x.type, x.value]));
  return { annee: +p.year, mois: +p.month, jour: +p.day, minutes: +p.hour * 60 + +p.minute, secondes: +p.second };
}
