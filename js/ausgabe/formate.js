// Ausgabe eines Drehs in Dateien. Reine Funktionen, jede liefert Text.
import * as TC from '../kern/timecode.js'; import { bildBei, tcBei, bilderVonBis, tagMs } from '../kern/uhr.js'; import { sortiert, gedreht, ARTEN } from '../kern/dreh.js'; import { farbe } from '../kern/farben.js';
const zeile = s => String(s ?? '').replace(/[\r\n\t]+/g, ' ').replace(/\s{2,}/g, ' ').trim();
const xml = s => zeile(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/[\u0000-\u001f]/g, '');
const zwei = n => String(n).padStart(2, '0');
const MON = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
export const datum = t => { const d = new Date(t); return `${d.getDate()}. ${MON[d.getMonth()]} ${d.getFullYear()}`; };
export const uhrzeit = t => { const d = new Date(t); return `${zwei(d.getHours())}:${zwei(d.getMinutes())}`; };
export const anfang = (d, L) => d.takes[0]?.von ?? L[0]?.von ?? d.angelegt;
export const schluss = (d, L) => Math.max(d.ende ?? 0, d.takes.at(-1)?.bis ?? 0, ...L.map(m => m.bis ?? m.von), anfang(d, L) + 1000);
export const dateiName = (d, was, endung) => `${zeile(d.titel).replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').replace(/[. ]+$/, '').slice(0, 60) || 'Dreh'} ${was}.${endung}`;

/** Marker als Zeilen mit Timecode, in Drehreihenfolge */
export function zeilen(d, marker) {
  return sortiert(marker).map((m, i) => ({ m, nr: i + 1, bild: bildBei(d, m.von), bilder: m.bis == null ? 1 : bilderVonBis(d, m.von, m.bis), ein: tcBei(d, m.von), aus: m.bis == null ? '' : tcBei(d, m.bis), name: zeile(m.name), notiz: zeile(m.notiz), farbe: farbe(m.farbe) }));
}
/** Resolve fuehrt je Bild nur einen Marker. Doppelte ruecken auf das naechste freie Bild. */
export function entzerrt(Z, T) { const weg = new Set(); return Z.map(z => { let b = z.bild; while (weg.has(b)) b = (b + 1) % T; weg.add(b); return { ...z, bild: b, verschoben: b !== z.bild }; }); }

/** Marker EDL fuer DaVinci Resolve: Media Pool, Rechtsklick auf die Timeline, Timelines, Import, Timeline Markers from EDL */
export function edl(d, marker) {
  const T = TC.tagBilder(d.rate), Z = entzerrt(zeilen(d, marker), T), t = b => TC.text(b, d.rate), strich = s => s.replace(/\|/g, '/');
  return `TITLE: ${strich(zeile(d.titel)) || 'Dreh'}\nFCM: ${TC.rate(d.rate).df ? 'DROP FRAME' : 'NON-DROP FRAME'}\n\n` + Z.map(z => {
    const a = t(z.bild), b = t(z.bild + 1);
    return `${String(z.nr).padStart(3, '0')}  001      V     C        ${a} ${b} ${a} ${b}  \n${strich(z.notiz)} |C:ResolveColor${z.farbe.id} |M:${strich(z.name) || 'Marker'} |D:${z.bilder}\n`;
  }).join('\n');
}
/** Tabelle fuer Numbers und Excel, deutsch getrennt */
export function csv(d, marker) {
  const f = s => /[";\r\n]/.test(s) ? '"' + String(s).replace(/"/g, '""') + '"' : s;
  return '\ufeff' + [['Nr', 'Timecode', 'Ende', 'Bilder', 'Knopf', 'Art', 'Farbe', 'Take', 'Notiz', 'Uhrzeit', 'Bildrate'], ...zeilen(d, marker).map(z => [z.nr, z.ein, z.aus, z.bilder, z.name, ARTEN[z.m.art] || '', z.farbe.name, z.m.take || '', z.notiz, uhrzeit(z.m.von) + ':' + zwei(new Date(z.m.von).getSeconds()), TC.rate(d.rate).name])].map(r => r.map(x => f(String(x))).join(';')).join('\r\n') + '\r\n';
}
/** Lesbare Liste zum Verschicken */
export function notizen(d, marker, nur = null) {
  const Z = zeilen(d, marker).filter(z => !nur || nur.has(z.m.id)), a = anfang(d, marker), e = schluss(d, marker);
  return [zeile(d.titel), `${datum(a)}, ${uhrzeit(a)} bis ${uhrzeit(e)} Uhr, ${TC.rate(d.rate).name} Bilder je Sekunde`, '', ...Z.flatMap(z => [`${z.ein}  ${z.name}${z.m.bis != null ? ', ' + TC.dauer(z.m.bis - z.m.von) : ''}${z.m.take ? ', Take ' + z.m.take : ''}`, ...(z.notiz ? [z.notiz] : []), ''])].join('\n').trim() + '\n';
}
/** Avid Media Composer, Werkzeug Markers, Import */
const AVID = { Blue: 'blue', Cyan: 'cyan', Green: 'green', Yellow: 'yellow', Red: 'red', Pink: 'magenta', Purple: 'magenta', Fuchsia: 'magenta', Rose: 'magenta', Lavender: 'blue', Sky: 'cyan', Mint: 'green', Lemon: 'yellow', Sand: 'yellow', Cocoa: 'red', Cream: 'white' };
export const avid = (d, marker) => zeilen(d, marker).map(z => ['Mainfilm Marker', z.ein, 'V1', AVID[z.farbe.id], [z.name, z.notiz].filter(Boolean).join(': '), z.bilder].join('\t')).join('\r\n') + '\r\n';

const gerahmt = (d, marker) => { // Anfang auf volle Sekunde, Laenge mit fuenf Sekunden Luft
  const Z = zeilen(d, marker), T = TC.tagBilder(d.rate), r = TC.rate(d.rate), a = anfang(d, marker), null_ = Math.min(a, Z[0]?.m.von ?? a); let start = bildBei(d, null_); start -= TC.teile(start, d.rate)[3]; start = ((start % T) + T) % T;
  const rel = b => (((b - start) % T) + T) % T;
  if (d.anker.length > 1) { /* nach einem Abgleich kann der Timecode zurueckspringen, dann beginnt die Sequenz beim fruehesten Timecode */ const kurz = b => rel(b) > T / 2 ? rel(b) - T : rel(b), min = Math.min(0, kurz(bildBei(d, schluss(d, marker))), ...Z.map(z => kurz(z.bild))); start = (((start + min) % T) + T) % T; start -= TC.teile(start, d.rate)[3]; start = ((start % T) + T) % T; }
  const len = Math.max(rel(bildBei(d, schluss(d, marker))), ...Z.map(z => rel(z.bild) + z.bilder), r.zaehl) + 5 * r.zaehl; return { Z: Z.map(z => ({ ...z, rel: rel(z.bild) })), r, start, len };
};
/** Sequenz mit Markern fuer Premiere Pro (Final Cut Pro 7 XML) */
export function premiere(d, marker) {
  const { Z, r, start, len } = gerahmt(d, marker), R = `<rate><timebase>${r.zaehl}</timebase><ntsc>${r.n === 1 ? 'FALSE' : 'TRUE'}</ntsc></rate>`;
  return `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE xmeml>\n<xmeml version="5">\n<sequence id="dreh"><name>${xml(d.titel)}</name><duration>${len}</duration>${R}\n<timecode>${R}<string>${TC.text(start, d.rate)}</string><frame>${start}</frame><displayformat>${r.df ? 'DF' : 'NDF'}</displayformat></timecode>\n<media><video><format><samplecharacteristics>${R}<width>1920</width><height>1080</height><anamorphic>FALSE</anamorphic><pixelaspectratio>square</pixelaspectratio><fielddominance>none</fielddominance></samplecharacteristics></format><track></track></video><audio><track></track></audio></media>\n${Z.map(z => `<marker><name>${xml(z.name)}</name><comment>${xml(z.notiz)}</comment><in>${z.rel}</in><out>${z.bilder > 1 ? z.rel + z.bilder : -1}</out></marker>`).join('\n')}\n</sequence>\n</xmeml>\n`;
}
/** Projekt mit Markern auf einer Luecke fuer Final Cut Pro (FCPXML 1.9) */
export function finalcut(d, marker) {
  const { Z, r, start, len } = gerahmt(d, marker), s = b => `${b * r.n}/${r.z}s`;
  return `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE fcpxml>\n<fcpxml version="1.9">\n<resources><format id="r1" frameDuration="${r.n}/${r.z}s" width="1920" height="1080"/></resources>\n<library><event name="Mainfilm Marker"><project name="${xml(d.titel)}"><sequence format="r1" tcStart="${s(start)}" tcFormat="${r.df ? 'DF' : 'NDF'}" duration="${s(len)}"><spine><gap name="${xml(d.titel)}" offset="${s(start)}" start="${s(start)}" duration="${s(len)}">\n${Z.map(z => `<marker start="${s(start + z.rel)}" duration="${s(1)}" value="${xml(z.name)}" note="${xml([z.bilder > 1 ? TC.dauer(z.bilder * TC.bildMs(d.rate)) : '', z.notiz].filter(Boolean).join(', '))}"/>`).join('\n')}\n</gap></spine></sequence></project></event></library>\n</fcpxml>\n`;
}
/** Sicherung und Weg zum Mac */
export const sicherung = (d, marker) => JSON.stringify({ format: 'mainfilm-marker', v: 1, dreh: d, marker: sortiert(marker) }, null, 1);
export function liesSicherung(t) {
  let o; try { o = JSON.parse(t); } catch { throw new Error('Das ist keine Datei aus Mainfilm Marker.'); }
  if (!['mainfilm-marker', '228marker'].includes(o?.format) || !o.dreh?.id || !Array.isArray(o.marker) || !Array.isArray(o.dreh.anker) || !o.dreh.anker.length || !TC.RATEN[o.dreh.rate]) throw new Error('Das ist keine Datei aus Mainfilm Marker.');
  return { dreh: { takes: [], knoepfe: [], ...o.dreh }, marker: o.marker.filter(m => m && m.id && Number.isFinite(m.von)).map(m => ({ ...m, dreh: o.dreh.id })) };
}
export { gedreht };
