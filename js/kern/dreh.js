// Ein Dreh, seine Takes und seine Marker. Reine Funktionen ohne Bildschirm und ohne Speicher.
import { ankerUhr, ankerBild } from './uhr.js';
export const neu = () => (globalThis.crypto?.randomUUID?.() || 'x' + Math.random().toString(36).slice(2) + Date.now().toString(36)).replace(/-/g, '').slice(0, 16);

// art: punkt ein Bild, strecke halten oder zweimal tippen, rueck die letzten sek Sekunden, take der ganze Take, weg im Schnitt ueberspringen
export const ARTEN = { punkt: 'Moment', strecke: 'Strecke', rueck: 'Rückgriff', take: 'Ganzer Take', weg: 'Überspringen' };
const K = (name, farbe, art = 'punkt', sek) => ({ name, farbe, art, ...(sek ? { sek } : {}) });
export const VORLAGEN = {
  interview: { name: 'Interview', k: [K('Zitat', 'Red'), K('Top', 'Green'), K('Letzte 10 s', 'Purple', 'rueck', 10), K('In und Out', 'Sky', 'strecke'), K('Schnittbild', 'Yellow'), K('Nochmal', 'Pink')] },
  event: { name: 'Event', k: [K('Highlight', 'Green'), K('Letzte 10 s', 'Purple', 'rueck', 10), K('Rede', 'Red', 'strecke'), K('Publikum', 'Sky'), K('Detail', 'Yellow'), K('Weg damit', 'Cocoa', 'weg')] },
  werbung: { name: 'Werbung', k: [K('Take gut', 'Green', 'take'), K('Take vielleicht', 'Yellow', 'take'), K('Moment', 'Sky'), K('Letzte 5 s', 'Purple', 'rueck', 5), K('Tonproblem', 'Red'), K('Weg damit', 'Cocoa', 'weg')] },
  doku: { name: 'Doku', k: [K('Wichtig', 'Red'), K('Gefühl', 'Pink'), K('Letzte 20 s', 'Purple', 'rueck', 20), K('Szene', 'Sky', 'strecke'), K('Schnittbild', 'Yellow'), K('Notiz', 'Cream')] },
  podcast: { name: 'Podcast', k: [K('Clip', 'Green', 'strecke'), K('Lacher', 'Yellow'), K('Letzte 20 s', 'Purple', 'rueck', 20), K('Kapitel', 'Sky'), K('Schneiden', 'Red', 'weg'), K('Notiz', 'Cream')] },
};
export const knoepfe = art => VORLAGEN[art].k.map(k => ({ id: neu(), ...k }));

export function neuerDreh({ titel, art = 'interview', rate = '25', modus = 'uhr', ansicht = 'pult', knoepfe: ks, t, probe = false }) {
  return { id: neu(), v: 1, titel, art, rate, modus, ansicht, probe, knoepfe: ks || knoepfe(art), angelegt: t, anker: [modus === 'null' ? ankerBild(t, 0) : ankerUhr(t, rate)], takes: [], stand: 'bereit', ende: null };
}
export const laeuft = d => d.stand === 'laeuft';
export const take = d => d.takes[d.takes.length - 1] || null;

/** Start, Weiter, Pause, naechster Take, Ende. Liefert immer einen neuen Dreh. */
export function starte(d, t) {
  if (laeuft(d)) return d;
  const anker = d.takes.length ? d.anker : d.modus === 'null' ? [ankerBild(t, d.anker[0].b)] : d.anker;
  return { ...d, anker, stand: 'laeuft', ende: null, takes: [...d.takes, { n: (take(d)?.n || 0) + 1, von: t, bis: null }] };
}
export function pausiere(d, t) { if (!laeuft(d)) return d; const L = d.takes.slice(); L[L.length - 1] = { ...take(d), bis: t }; return { ...d, stand: 'pause', takes: L }; }
export function naechsterTake(d, t) { return laeuft(d) ? starte(pausiere(d, t), t) : starte(d, t); }
export function beende(d, t) { const p = pausiere(d, t); return { ...p, stand: 'fertig', ende: take(p)?.bis ?? t }; }

/** Gedrehte Zeit in ms */
export const gedreht = (d, t) => d.takes.reduce((s, x) => s + ((x.bis ?? t) - x.von), 0);
/** Der Take, in dem t liegt, sonst der letzte davor */
export function takeBei(d, t) { let r = null; for (const x of d.takes) if (x.von <= t) r = x; return r; }

/** Ein Tipp auf Knopf k zum Zeitpunkt t */
export function marker(d, k, t, mehr = {}) {
  const T = takeBei(d, t), m = { id: neu(), dreh: d.id, knopf: k.id, name: k.name, farbe: k.farbe, art: k.art, von: t, bis: null, take: T?.n || 0, notiz: '', t, ...mehr };
  if (k.art === 'rueck') { m.von = Math.max(t - (k.sek || 10) * 1000, T && T.bis == null ? T.von : t - (k.sek || 10) * 1000); m.bis = t; }
  if (k.art === 'take' && T) { m.von = T.von; m.bis = T.bis ?? t; if (T.bis == null) m.offen = true; }
  if (k.art === 'weg') { m.weg = true; }
  return m;
}
/** Offene Take-Marker schliessen, wenn der Take endet */
export function schliesse(liste, takeN, t) { return liste.filter(m => m.offen && m.take === takeN).map(m => { const n = { ...m, bis: t }; delete n.offen; return n; }); }
export const sortiert = L => L.slice().sort((a, b) => a.von - b.von || a.t - b.t);

/** Vorschlag fuer den Titel */
export function titelVorschlag(t, vorhanden = []) {
  const d = new Date(t), M = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
  const g = `Dreh ${d.getDate()}. ${M[d.getMonth()]}`; if (!vorhanden.includes(g)) return g;
  for (let i = 2; ; i++) if (!vorhanden.includes(`${g}, ${i}`)) return `${g}, ${i}`;
}
