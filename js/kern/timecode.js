// Timecode nach SMPTE 12M. Alles rechnet in ganzen Bildern, Zeiten sind Millisekunden seit 1970.
// name: was im Menue steht. zaehl: gezaehlte Bilder je Sekunde. z/n: echte Rate als Bruch. df: Drop Frame.
export const RATEN = {
  '23.976': { name: '23,976', zaehl: 24, z: 24000, n: 1001, df: false },
  '24': { name: '24', zaehl: 24, z: 24, n: 1, df: false },
  '25': { name: '25', zaehl: 25, z: 25, n: 1, df: false },
  '29.97': { name: '29,97', zaehl: 30, z: 30000, n: 1001, df: false },
  '29.97df': { name: '29,97 DF', zaehl: 30, z: 30000, n: 1001, df: true },
  '30': { name: '30', zaehl: 30, z: 30, n: 1, df: false },
  '48': { name: '48', zaehl: 48, z: 48, n: 1, df: false },
  '50': { name: '50', zaehl: 50, z: 50, n: 1, df: false },
  '59.94': { name: '59,94', zaehl: 60, z: 60000, n: 1001, df: false },
  '59.94df': { name: '59,94 DF', zaehl: 60, z: 60000, n: 1001, df: true },
  '60': { name: '60', zaehl: 60, z: 60, n: 1, df: false },
};
/** Reihenfolge im Menue. Objektschluessel sortiert JavaScript sonst selbst um. */
export const REIHE = ['23.976', '24', '25', '29.97', '29.97df', '30', '48', '50', '59.94', '59.94df', '60'];
export const rate = id => RATEN[id] || RATEN['25'];
const zwei = n => (n < 10 ? '0' : '') + n;

/** Bilder in 24 Stunden Timecode */
export function tagBilder(id) { const r = rate(id); return r.df ? 144 * zehnMin(r) : 86400 * r.zaehl; }
const weg = r => Math.round(r.zaehl / 15);                 // 2 bei 29,97 und 4 bei 59,94
const zehnMin = r => 600 * r.zaehl - 9 * weg(r);           // Bilder in zehn Minuten Drop Frame
const eineMin = r => 60 * r.zaehl - weg(r);                // Bilder in einer Minute mit Auslassung

/** Bildnummer zu [h, m, s, f] */
export function teile(bild, id) {
  const r = rate(id), T = tagBilder(id); let b = ((Math.floor(bild) % T) + T) % T;
  if (r.df) {
    const d = Math.floor(b / zehnMin(r)), m = b % zehnMin(r), w = weg(r);
    b += 9 * w * d + (m >= w ? w * Math.floor((m - w) / eineMin(r)) : 0);
  }
  const f = b % r.zaehl, s = Math.floor(b / r.zaehl);
  return [Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60, s % 60, f];
}
/** Bildnummer zu Text. Drop Frame trennt die Bilder mit Semikolon. */
export function text(bild, id) { const [h, m, s, f] = teile(bild, id); return `${zwei(h)}:${zwei(m)}:${zwei(s)}${rate(id).df ? ';' : ':'}${zwei(f)}`; }

/** [h, m, s, f] zu Bildnummer, null bei ungueltigen Werten. Ausgelassene Nummern bei Drop Frame rutschen auf die naechste gueltige. */
export function bildAus(h, m, s, f, id) {
  const r = rate(id); if ([h, m, s, f].some(x => !Number.isInteger(x) || x < 0) || h > 23 || m > 59 || s > 59 || f >= r.zaehl) return null;
  if (!r.df) return ((h * 60 + m) * 60 + s) * r.zaehl + f;
  const w = weg(r); if (s === 0 && f < w && m % 10 !== 0) f = w;
  const M = h * 60 + m;
  return (M * 60 + s) * r.zaehl + f - w * (M - Math.floor(M / 10));
}
/** Text zu Bildnummer. Nimmt 09:44:07:14, 09:44:07;14 und 09440714. */
export function lies(t, id) {
  const z = String(t).trim(); let a = z.split(/[:;.,]/);
  if (a.length === 1 && /^\d{1,8}$/.test(z)) { const p = z.padStart(8, '0'); a = [p.slice(0, 2), p.slice(2, 4), p.slice(4, 6), p.slice(6, 8)]; }
  if (a.length !== 4 || a.some(x => !/^\d{1,2}$/.test(x))) return null;
  return bildAus(...a.map(Number), id);
}
/** Vergangene Bilder in ms Millisekunden. Zeiten seit 1970 sind als Kommazahl nur auf 0,0001 ms genau, der Zuschlag faengt das an der Bildgrenze ab. */
export function bilderIn(ms, id) { const r = rate(id); return Math.floor(ms * r.z / (1000 * r.n) + 3e-5); }
/** Dauer eines Bildes in Millisekunden */
export const bildMs = id => { const r = rate(id); return 1000 * r.n / r.z; };
/** Dauer in Sekunden als kurze Anzeige: 3,8 s, 1:04, 1:02:09 */
export function dauer(ms) {
  if (ms < 0) ms = 0;
  if (ms < 60000) return (Math.round(ms / 100) / 10).toFixed(1).replace('.', ',') + ' s';
  return laenge(ms);
}
/** Laufzeit als 04:07 oder 1:02:09 */
export function laenge(ms) {
  const s = Math.floor(Math.max(0, ms) / 1000), h = Math.floor(s / 3600);
  return h ? `${h}:${zwei(Math.floor(s / 60) % 60)}:${zwei(s % 60)}` : `${zwei(Math.floor(s / 60))}:${zwei(s % 60)}`;
}
