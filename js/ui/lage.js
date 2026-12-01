// Zustand der App und alles, was man mit einem Dreh tun kann. Jede Aenderung wird sofort gespeichert.
import * as D from '../kern/dreh.js'; import * as U from '../kern/uhr.js'; import * as SP from '../kern/speicher.js'; import * as TC from '../kern/timecode.js';
export const S = { drehs: [], dreh: null, marker: [], rueck: [], bereit: false };
const H = new Set(); export const hoer = f => { H.add(f); return () => H.delete(f); }; export const melde = (was, x) => { for (const f of [...H]) f(was, x); };
const dauerhaft = () => S.dreh && !S.dreh.probe;
const speichere = L => { if (dauerhaft()) SP.merke(L); };
const setzDreh = d => { S.dreh = d; S.drehs = S.drehs.some(x => x.id === d.id) ? S.drehs.map(x => x.id === d.id ? d : x) : d.probe ? S.drehs : [d, ...S.drehs]; speichere([{ s: 'drehs', o: d }]); };
export async function lade() { await SP.start(); S.drehs = await SP.drehs(); S.bereit = true; }
export const laufender = () => S.drehs.find(d => d.stand === 'laeuft' || d.stand === 'pause');
export async function oeffne(id) { if (S.dreh?.id === id) return S.dreh; const d = S.drehs.find(x => x.id === id); if (!d) return null; await SP.fertig(); S.dreh = d; S.marker = D.sortiert(await SP.markerVon(id)); S.rueck = []; melde('dreh'); return d; }
export function legeAn(o) { const d = D.neuerDreh({ t: U.jetzt(), ...o }); S.marker = []; S.rueck = []; setzDreh(d); if (!d.probe) SP.bleibe(); melde('dreh'); return d; }
export function nimm(d, marker) { S.drehs = [d, ...S.drehs.filter(x => x.id !== d.id)]; return SP.markerVon(d.id).then(alt => SP.merke([...alt.filter(a => !marker.some(m => m.id === a.id)).map(a => ({ s: 'marker', id: a.id })), { s: 'drehs', o: d }, ...marker.map(o => ({ s: 'marker', o }))])).then(() => { if (S.dreh?.id === d.id) { S.dreh = d; S.marker = D.sortiert(marker); } melde('liste'); }); }
export async function wirfWeg(id) { S.drehs = S.drehs.filter(d => d.id !== id); if (S.dreh?.id === id) { S.dreh = null; S.marker = []; } await SP.loescheDreh(id); melde('liste'); }
export const aendereDreh = p => { setzDreh({ ...S.dreh, ...p }); melde('dreh'); };

const schliessAlles = t => { const L = S.marker.filter(m => m.offen).map(m => { const n = { ...m, bis: Math.max(t, m.von) }; delete n.offen; return n; }); if (L.length) { S.marker = S.marker.map(m => L.find(x => x.id === m.id) || m); speichere(L.map(o => ({ s: 'marker', o }))); } };
export function start(t = U.jetzt()) { setzDreh(D.starte(S.dreh, t)); melde('lauf', 'start'); }
export function pause(t = U.jetzt()) { schliessAlles(t); setzDreh(D.pausiere(S.dreh, t)); melde('lauf', 'pause'); }
export function naechster(t = U.jetzt()) { schliessAlles(t); setzDreh(D.naechsterTake(S.dreh, t)); melde('lauf', 'take'); }
export function ende(t = U.jetzt()) { schliessAlles(t); setzDreh(D.beende(S.dreh, t)); melde('lauf', 'ende'); }

const rein = m => { S.marker = D.sortiert([...S.marker, m]); speichere([{ s: 'marker', o: m }]); };
const raus = id => { S.marker = S.marker.filter(m => m.id !== id); speichere([{ s: 'marker', id }]); };
const merkRueck = (text, f) => { S.rueck.push({ text, f }); if (S.rueck.length > 60) S.rueck.shift(); };
/** Ein Tipp. Bei Strecken beginnt er sie oder schliesst die offene. Liefert den Marker. */
export function tipp(k, t) {
  const off = k.art === 'strecke' && S.marker.find(m => m.offen && m.knopf === k.id); if (off) return schliess(off.id, t);
  const m = D.marker(S.dreh, k, t, k.art === 'strecke' ? { offen: true } : {}); rein(m); merkRueck(`${k.name} entfernt`, () => raus(m.id)); melde('marker', { neu: m }); return m;
}
export const offene = k => S.marker.find(m => m.offen && m.art === 'strecke' && m.knopf === k.id);
export function schliess(id, t) { const m = S.marker.find(x => x.id === id); if (!m) return; const n = { ...m, bis: Math.max(t, m.von + TC.bildMs(S.dreh.rate)) }; delete n.offen; S.marker = D.sortiert(S.marker.map(x => x.id === id ? n : x)); speichere([{ s: 'marker', o: n }]); melde('marker', { zu: n }); return n; }
export function aendere(id, p, still) { const m = S.marker.find(x => x.id === id); if (!m) return; const n = { ...m, ...p }; if (n.bis != null && n.bis < n.von) n.bis = n.von; S.marker = D.sortiert(S.marker.map(x => x.id === id ? n : x)); speichere([{ s: 'marker', o: n }]); if (!still) merkRueck('Änderung zurückgenommen', () => { S.marker = D.sortiert(S.marker.map(x => x.id === id ? m : x)); speichere([{ s: 'marker', o: m }]); }); melde('marker', { neu: null, geaendert: n }); return n; }
export function loesche(id) { const m = S.marker.find(x => x.id === id); if (!m) return; raus(id); merkRueck(`${m.name} ist wieder da`, () => rein(m)); melde('marker', { weg: m }); return m; }
export function zurueck() { const r = S.rueck.pop(); if (!r) return null; r.f(); melde('marker', { zurueck: true }); return r.text; }
export const stups = n => { setzDreh({ ...S.dreh, anker: U.stupse(S.dreh, n) }); melde('uhr'); };
/** Timecode der Kamera uebernehmen. Laeuft der Dreh schon, gilt er ab jetzt, sonst von Anfang an. */
export function abgleich(bild, t) { const a = U.ankerBild(t, bild), L = S.dreh.takes.length ? [...S.dreh.anker, a] : [a]; setzDreh({ ...S.dreh, modus: 'kamera', anker: L }); melde('uhr'); }
/** Derselbe Abgleich fuer den ganzen Dreh, etwa wenn die Kamera die ganze Zeit frei durchlief. Laesst sich zuruecknehmen. */
export function abgleichGanz(bild, t) { const alt = S.dreh.anker; setzDreh({ ...S.dreh, modus: 'kamera', anker: [U.ankerBild(t, bild)] }); merkRueck('Timecode gilt wieder ab dem Abgleich', () => { setzDreh({ ...S.dreh, anker: alt }); melde('uhr'); }); melde('uhr'); }
export function aufUhr(t = U.jetzt()) { const a = U.ankerUhr(t, S.dreh.rate), L = S.dreh.takes.length ? [...S.dreh.anker, a] : [a]; setzDreh({ ...S.dreh, modus: 'uhr', anker: L }); melde('uhr'); }
