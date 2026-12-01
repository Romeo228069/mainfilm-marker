// Die Uhr eines Drehs. Ein Anker sagt: zum Zeitpunkt t zeigt die Kamera Bild b. Ab dem Zeitpunkt ab gilt dieser Anker.
// Marker speichern nur Zeitpunkte, der Timecode entsteht erst hier. Deshalb laesst sich ein Versatz auch nach dem Dreh noch richten.
import * as TC from './timecode.js';

/** Jetzt in Millisekunden seit 1970, mit Bruchteilen */
export const jetzt = () => (typeof performance !== 'undefined' && performance.timeOrigin ? Math.max(performance.timeOrigin + performance.now(), 0) : Date.now());
/** Zeitpunkt eines Tipps: der Stempel des Ereignisses, sonst jetzt. Alte oder unsinnige Stempel werden verworfen. */
export function tippZeit(e) {
  const n = jetzt(), t = e && e.timeStamp > 0 && typeof performance !== 'undefined' ? performance.timeOrigin + e.timeStamp : n;
  return t > n || n - t > 400 ? n : t;
}
/** Wanduhr der Seite und Systemuhr koennen auseinanderlaufen, etwa nach langem Schlaf. Liefert den Unterschied in ms. */
export const schlupf = () => Date.now() - jetzt();

/** Mitternacht Ortszeit zum Zeitpunkt t */
export function mitternacht(t) { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); }
/** Millisekunden seit Mitternacht nach der Wanduhr, auch an Tagen mit Zeitumstellung */
export function tagMs(t) { const d = new Date(t); return ((d.getHours() * 60 + d.getMinutes()) * 60 + d.getSeconds()) * 1000 + d.getMilliseconds() + (t - Math.floor(t)); }

/** Anker auf die Tageszeit. Ganze Raten haengen an Mitternacht, gebrochene laufen ab jetzt in ihrem eigenen Takt weiter, wie in der Kamera. */
export function ankerUhr(t, id) {
  const r = TC.rate(id), s = tagMs(t);
  if (r.n === 1) return { ab: t, t: t - s, b: 0 };
  const voll = Math.floor(s / 1000), rest = s - voll * 1000;                  // volle Sekunde genau treffen
  const b = TC.bildAus(Math.floor(voll / 3600), Math.floor(voll / 60) % 60, voll % 60, 0, id);
  return { ab: t, t: t - rest, b };
}
/** Anker auf einen abgelesenen Timecode */
export const ankerBild = (t, b) => ({ ab: t, t, b });

/** Gueltiger Anker zum Zeitpunkt t. Vor dem ersten Anker gilt der erste. */
export function ankerBei(dreh, t) { const L = dreh.anker; let a = L[0]; for (const x of L) if (x.ab <= t) a = x; return a; }
/** Bildnummer zum Zeitpunkt t */
export function bildBei(dreh, t) {
  const a = ankerBei(dreh, t), T = TC.tagBilder(dreh.rate), d = t - a.t;
  const b = d >= 0 ? TC.bilderIn(d, dreh.rate) : -TC.bilderIn(-d, dreh.rate) - (TC.bilderIn(-d, dreh.rate) * TC.bildMs(dreh.rate) < -d - 1e-6 ? 1 : 0);
  return (((a.b + b) % T) + T) % T;
}
export const tcBei = (dreh, t) => TC.text(bildBei(dreh, t), dreh.rate);
/** Teilstriche fuer ein Lineal. Grosse Striche liegen auf runden Sekunden des Timecodes, nach jedem neuen Anker in dessen Timecode.
 *  schritt: Abstand grosser Striche in Sekunden, unter einer Sekunde zaehlen Bilder. Liefert die Striche und die Zeitpunkte, an denen der Timecode springt. */
export function striche(dreh, von, bis, schritt) {
  const id = dreh.rate, r = TC.rate(id), bm = TC.bildMs(id), T = TC.tagBilder(id), n = Math.max(1, Math.round(schritt * r.zaehl)), unt = n >= 10 && n % 5 === 0 ? 5 : n >= 4 && n % 4 === 0 ? 4 : 1, klein = n / unt, L = [];
  const spruenge = [...new Set(dreh.anker.slice(1).map(a => a.ab))].filter(t => t > von && t < bis).sort((a, b) => a - b);
  [von, ...spruenge].forEach((l, i) => {
    const e = spruenge[i] ?? bis, a = ankerBei(dreh, l), b0 = a.b + (l - a.t) / bm, da = (b, gross) => { const t = a.t + (b - a.b) * bm; if (t > e - 1e-6 && e !== bis || t > e) return false; if (t >= l - 1e-3) L.push({ t, b: ((b % T) + T) % T, gross }); return L.length < 900; };
    if (schritt < 1) { for (let k = Math.floor(b0 / klein); da(k * klein, k % unt === 0); k++); return; }
    let tag = Math.floor(b0 / T), [h, m, s] = TC.teile(b0 - tag * T, id), k = Math.floor(((h * 60 + m) * 60 + s) / schritt), weiter = true;
    while (weiter) { let q = k * schritt; if (q >= 86400) { tag++; k = 0; q = 0; } const b = tag * T + TC.bildAus(Math.floor(q / 3600), Math.floor(q / 60) % 60, q % 60, 0, id); weiter = da(b, true); for (let j = 1; j < unt && weiter; j++) weiter = da(b + j * klein, false); k++; }
  });
  return { striche: L, spruenge };
}
/** Anzahl Bilder zwischen zwei Zeitpunkten, mindestens eins, auch ueber Mitternacht */
export function bilderVonBis(dreh, von, bis) {
  if (bis == null || bis <= von) return 1;
  if (ankerBei(dreh, von) !== ankerBei(dreh, bis)) return Math.max(1, TC.bilderIn(bis - von, dreh.rate)); // dazwischen springt der Timecode, dann zaehlt die verstrichene Zeit
  const T = TC.tagBilder(dreh.rate), d = bildBei(dreh, bis) - bildBei(dreh, von);
  return Math.max(1, ((d % T) + T) % T);
}
/** Verschiebt den letzten Anker um n Bilder. Wirkt auf alles ab diesem Anker. */
export function stupse(dreh, n) { const L = dreh.anker.slice(), a = L[L.length - 1], T = TC.tagBilder(dreh.rate); L[L.length - 1] = { ...a, b: (((a.b + n) % T) + T) % T }; return L; }
