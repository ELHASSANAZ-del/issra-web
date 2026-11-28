import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { calculer, hhmm, minutes } from '../src/lib/horaires.mjs';
const fx = JSON.parse(readFileSync(new URL('./horaires-app-20villes.json', import.meta.url)));
const toMin = s => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
const CLES = { fajr: 'fajr', lever: 'lever', dhuhr: 'dhuhr', asr: 'asr_h', maghrib: 'maghrib', isha: 'isha' };

test('fixture : 20 villes, 4 dates, 7 methodes x 2 ecoles', () => {
  assert.equal(new Set(fx.horaires.map(h => h.ville)).size, 20);
  assert.equal(fx.horaires.length, 1120);
  assert.match(fx.source.commit, /^[0-9a-f]{40}$/);
  assert.match(fx.source.sha256_fichier, /^[0-9a-f]{64}$/);
  for (const h of fx.horaires) for (const f of Object.values(CLES)) assert.match(h[f], /^\d\d:\d\d$/);
});
test('horaires web = app Android : ecart 0 min (6720 valeurs ; la tolerance de 1 min de la fiche ne sert qu a l arrondi JVM/JS, mesure: 0)', () => {
  const rates = []; let n = 0;
  for (const h of fx.horaires) {
    const [annee, mois, jour] = h.date.split('-').map(Number);
    const r = calculer({ annee, mois, jour, lat: h.lat, lon: h.lon, tzOffsetHours: h.decalage_h, methode: h.methode, asr: h.asr });
    for (const [k, f] of Object.entries(CLES)) {
      n++; let e = Math.abs(r[k] - toMin(h[f])); if (e > 720) e = 1440 - e;
      if (e > 0) rates.push(`${h.ville} ${h.date} ${h.methode}/${h.asr} ${k} web=${hhmm(r[k])} app=${h[f]}`);
    }
  }
  assert.equal(n, 6720);
  assert.deepEqual(rates.slice(0, 10), []);
});
test('arrondi a la minute : repli a minuit (23.9999 h -> 00:00, jamais 24:00)', () => {
  assert.equal(minutes(23.9999), 0);
  assert.equal(minutes(24), 0);
  assert.equal(minutes(-0.001), 0);
  assert.equal(hhmm(minutes(23.9999)), '00:00');
  assert.equal(minutes(12.5), 750);
});
