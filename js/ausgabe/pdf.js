// Dreh Bericht als PDF, ohne fremde Bibliothek. Schriften werden eingebettet, Texte bleiben suchbar.
import * as TC from '../kern/timecode.js'; import { farbe } from '../kern/farben.js'; import { tcBei } from '../kern/uhr.js'; import { gedreht } from '../kern/dreh.js'; import { zeilen, anfang, schluss, datum, uhrzeit } from './formate.js';

class Schrift {
  constructor(buf, name) {
    this.b = buf instanceof Uint8Array ? buf : new Uint8Array(buf); this.name = name; const v = new DataView(this.b.buffer, this.b.byteOffset, this.b.byteLength), T = {};
    for (let i = 0, n = v.getUint16(4); i < n; i++) { const o = 12 + i * 16; T[String.fromCharCode(...this.b.subarray(o, o + 4))] = v.getUint32(o + 8); }
    this.em = v.getUint16(T.head + 18); this.box = [0, 1, 2, 3].map(i => v.getInt16(T.head + 36 + i * 2)); this.auf = v.getInt16(T.hhea + 4); this.ab = v.getInt16(T.hhea + 6);
    const nh = v.getUint16(T.hhea + 34), ng = v.getUint16(T.maxp + 4); this.w = []; for (let i = 0; i < ng; i++) this.w.push(v.getUint16(T.hmtx + Math.min(i, nh - 1) * 4));
    this.c = new Map(); for (let i = 0, n = v.getUint16(T.cmap + 2); i < n; i++) {
      const o = T.cmap + v.getUint32(T.cmap + 4 + i * 8 + 4); if (v.getUint16(o) !== 4) continue; const sc = v.getUint16(o + 6) / 2, E = o + 14, S = E + sc * 2 + 2, D = S + sc * 2, R = D + sc * 2;
      for (let k = 0; k < sc; k++) { const e = v.getUint16(E + k * 2), s = v.getUint16(S + k * 2), d = v.getInt16(D + k * 2), ro = v.getUint16(R + k * 2); for (let c = s; c <= e && c < 65535; c++) { let g = ro ? v.getUint16(R + k * 2 + ro + (c - s) * 2) : (c + d) & 65535; if (ro && g) g = (g + d) & 65535; if (g) this.c.set(c, g); } }
    }
    this.da = new Map();
  }
  g(z) { let c = z.codePointAt(0), g = this.c.get(c); if (!g && c === 0xa0) g = this.c.get(32); if (g) this.da.set(g, c === 0xa0 ? 32 : c); return g || 0; }
  sauber(t) { return [...String(t).normalize('NFC')].filter(z => this.c.get(z.codePointAt(0)) || z === '\u00a0').join('').replace(/ {2,}/g, ' '); }
  breite(t, p) { let s = 0; for (const z of t) s += this.w[this.g(z)] || 0; return s / this.em * p; }
  hex(t) { let s = ''; for (const z of t) s += this.g(z).toString(16).padStart(4, '0'); return s; }
  /** Umbruch auf Breite b, lange Woerter werden geteilt */
  umbruch(t, p, b) {
    const A = []; let z = ''; for (let w of t.split(' ')) { while (this.breite(w, p) > b) { let k = w.length; while (k > 1 && this.breite(w.slice(0, k), p) > b) k--; if (z) { A.push(z); z = ''; } A.push(w.slice(0, k)); w = w.slice(k); } const n = z ? z + ' ' + w : w; if (this.breite(n, p) > b) { A.push(z); z = w; } else z = n; }
    if (z) A.push(z); return A;
  }
}
const zahl = n => String(Math.round(n * 100) / 100);
const rgb = h => [1, 3, 5].map(i => zahl(parseInt(h.slice(i, i + 2), 16) / 255)).join(' ');
async function packe(u) { if (typeof CompressionStream === 'undefined') return null; try { const s = new Blob([u]).stream().pipeThrough(new CompressionStream('deflate')); return new Uint8Array(await new Response(s).arrayBuffer()); } catch { return null; } }

/** schriften: { titel, lauf, fett } als ArrayBuffer. Liefert die fertige Datei als Uint8Array. */
export async function pdf(d, marker, schriften) {
  const W = 595.28, H = 841.89, L = 42, R = W - 42, F = { t: new Schrift(schriften.titel, 'T'), l: new Schrift(schriften.lauf, 'L'), f: new Schrift(schriften.fett, 'F') };
  const seiten = []; let o, y; const neueSeite = () => { o = []; seiten.push(o); y = H - 46; };
  const rect = (x, yy, b, h, c) => o.push(`${rgb(c)} rg ${zahl(x)} ${zahl(yy)} ${zahl(b)} ${zahl(h)} re f`);
  const flagge = (x, yy, c, g = 8) => o.push(`${rgb(c)} rg 0.35 0.35 0.35 RG 0.25 w ${zahl(x)} ${zahl(yy + g * 1.2)} m ${zahl(x + g)} ${zahl(yy + g * 1.2)} l ${zahl(x + g)} ${zahl(yy + g * .45)} l ${zahl(x + g / 2)} ${zahl(yy)} l ${zahl(x)} ${zahl(yy + g * .45)} l b`);
  const txt = (s, x, yy, p, f = 'l', c = '#111111', rechts = false) => { const S = F[f]; s = S.sauber(s); if (!s) return 0; const b = S.breite(s, p); o.push(`BT /${S.name} ${zahl(p)} Tf ${rgb(c)} rg ${zahl(rechts ? x - b : x)} ${zahl(yy)} Td <${S.hex(s)}> Tj ET`); return b; };
  const Z = zeilen(d, marker), a = anfang(d, marker), e = schluss(d, marker), sp = Math.max(1000, e - a);
  neueSeite();
  // Kopf mit Logo, Verlauf wie im Original
  if (schriften.logo) { const s = 118 / 1000, q = schriften.logo.replace(/Z/g, ' h ').replace(/([ML])(-?[\d.]+) (-?[\d.]+)/g, (_, c, px, py) => `${zahl(L + px * s)} ${zahl(y - py * s + 8)} ${c === 'M' ? 'm' : 'l'} `); o.push(`q ${q} W* n /V1 sh Q`); y -= 62; }
  let p = 30; const gross = F.t.sauber(String(d.titel || 'Dreh')); while (p > 18 && F.t.breite(gross, p) > R - L) p -= 1; y -= p * .86; for (const z of F.t.umbruch(gross, p, R - L).slice(0, 2)) { txt(z, L, y, p, 't', '#000000'); y -= p * 1.12; }
  y += p * 1.12 - 20; txt(`${datum(a)}, ${uhrzeit(a)} bis ${uhrzeit(e)} Uhr`, L, y, 10.5, 'f'); y -= 15;
  const n = d.takes.length; txt(`Timecode ${tcBei(d, a)} bis ${tcBei(d, e)}, ${TC.rate(d.rate).name} Bilder je Sekunde, ${TC.laenge(gedreht(d, e))} gedreht in ${n === 1 ? 'einem Take' : n + ' Takes'}, ${Z.length === 1 ? 'ein Marker' : Z.length + ' Marker'}`, L, y, 9, 'l', '#555555'); y -= 30;
  // Ablauf als Timeline
  const bx = t => L + (t - a) / sp * (R - L); rect(L, y - 34, R - L, 34, '#f1edf4'); for (const t of d.takes) { const x = bx(t.von), b = Math.max(1, bx(t.bis ?? e) - x); rect(x, y - 34, b, 34, '#240334'); if (b > 16) txt(String(t.n), x + 4, y - 30, 7, 'f', '#b99cc9'); }
  for (const z of Z) if (z.m.bis != null) rect(bx(z.m.von), y - 22, Math.max(1.2, bx(z.m.bis) - bx(z.m.von)), 4, z.farbe.hex); for (const z of Z) flagge(bx(z.m.von) - 3, y - 14, z.farbe.hex, 6);
  txt(tcBei(d, a), L, y - 45, 7, 'l', '#777777'); txt(tcBei(d, e), R, y - 45, 7, 'l', '#777777', true); y -= 66;
  // Legende
  const G = new Map(); for (const z of Z) { const k = z.farbe.id + z.name; G.set(k, { f: z.farbe.hex, n: z.name, z: (G.get(k)?.z || 0) + 1 }); } let x = L; for (const g of [...G.values()].sort((p, q) => q.z - p.z)) { const s = `${g.n} ${g.z}`, b = F.l.breite(F.l.sauber(s), 9) + 30; if (x + b > R) { x = L; y -= 17; } flagge(x, y - 1, g.f, 7); txt(s, x + 13, y, 9); x += b; } y -= 26;
  // Tabelle
  const SP = { nr: L + 16, f: L + 26, tc: L + 42, dau: L + 122, name: L + 164, take: L + 284, not: L + 320 };
  const kopf = () => { for (const [s, xx] of [['Timecode', SP.tc], ['Dauer', SP.dau], ['Knopf', SP.name], ['Take', SP.take], ['Notiz', SP.not]]) txt(s, xx, y, 7.5, 'l', '#777777'); y -= 8; }; kopf();
  Z.forEach((z, i) => {
    const N = z.notiz ? F.l.umbruch(F.l.sauber(z.notiz), 9, R - SP.not - 4) : [], NA = F.f.umbruch(F.f.sauber(z.name), 9, SP.take - SP.name - 8), h = Math.max(1, N.length, NA.length) * 12 + 9;
    if (y - h < 52) { neueSeite(); y -= 8; kopf(); }
    if (i % 2 === 0) rect(L, y - h, R - L, h, '#f6f3f8'); const b = y - 14.5; txt(String(z.nr), SP.nr, b, 8, 'l', '#888888', true); flagge(SP.f, b - 1.4, z.farbe.hex, 7.4); txt(z.ein, SP.tc, b, 9, 'f'); if (z.m.bis != null) txt(TC.dauer(z.m.bis - z.m.von), SP.dau, b, 9, 'l', '#555555'); NA.forEach((s, k) => txt(s, SP.name, b - k * 12, 9, 'f')); if (z.m.take) txt(String(z.m.take), SP.take, b, 9, 'l', '#555555'); N.forEach((s, k) => txt(s, SP.not, b - k * 12, 9)); y -= h;
  });
  if (!Z.length) txt('Kein Marker in diesem Dreh.', L, y - 14, 10, 'l', '#777777');
  seiten.forEach((s, i) => { o = s; txt('Mainfilm Marker', L, 26, 7.5, 'f', '#999999'); txt(`Seite ${i + 1} von ${seiten.length}`, R, 26, 7.5, 'l', '#999999', true); });
  // Datei zusammensetzen
  const enc = new TextEncoder(), teile = [], off = []; let lng = 0; const roh = u => { if (typeof u === 'string') u = enc.encode(u); teile.push(u); lng += u.length; }; let nr = 0; const obj = async (kopf2, strom) => { const i = ++nr; off[i] = lng; roh(`${i} 0 obj\n`); if (strom) { const q = await packe(strom), s = q || strom; roh(`<< ${kopf2} ${q ? '/Filter /FlateDecode ' : ''}/Length ${s.length} >>\nstream\n`); roh(s); roh('\nendstream'); } else roh(kopf2); roh('\nendobj\n'); return i; };
  roh('%PDF-1.7\n%\xe2\xe3\xcf\xd3\n'); const res = [];
  for (const S of Object.values(F)) {
    const m = v => Math.round(v / S.em * 1000), U = [...S.da].sort((p, q) => p[0] - q[0]), datei = await obj(`/Length1 ${S.b.length}`, S.b), ps = `Marker${S.name}`;
    const bf = []; for (let i = 0; i < U.length; i += 100) { const t = U.slice(i, i + 100); bf.push(`${t.length} beginbfchar\n${t.map(([g, c]) => `<${g.toString(16).padStart(4, '0')}> <${c.toString(16).padStart(4, '0')}>`).join('\n')}\nendbfchar`); }
    const tu = await obj('', enc.encode(`/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def /CMapName /Adobe-Identity-UCS def /CMapType 2 def 1 begincodespacerange <0000> <ffff> endcodespacerange\n${bf.join('\n')}\nendcmap CMapName currentdict /CMap defineresource pop end end`));
    const des = await obj(`<< /Type /FontDescriptor /FontName /${ps} /Flags 4 /FontBBox [${S.box.map(m).join(' ')}] /ItalicAngle 0 /Ascent ${m(S.auf)} /Descent ${m(S.ab)} /CapHeight ${m(S.auf)} /StemV 80 /FontFile2 ${datei} 0 R >>`);
    const cid = await obj(`<< /Type /Font /Subtype /CIDFontType2 /BaseFont /${ps} /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor ${des} 0 R /CIDToGIDMap /Identity /DW ${m(S.w[0] || S.em)} /W [${U.map(([g]) => `${g} [${m(S.w[g])}]`).join(' ')}] >>`);
    res.push(`/${S.name} ${await obj(`<< /Type /Font /Subtype /Type0 /BaseFont /${ps} /Encoding /Identity-H /DescendantFonts [${cid} 0 R] /ToUnicode ${tu} 0 R >>`)} 0 R`);
  }
  const inhalt = []; for (const s of seiten) inhalt.push(await obj('', enc.encode(s.join('\n')))); const baum = nr + seiten.length + 1, S2 = []; for (const i of inhalt) S2.push(await obj(`<< /Type /Page /Parent ${baum} 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << ${res.join(' ')} >> /Shading << /V1 << /ShadingType 2 /ColorSpace /DeviceRGB /Coords [42 0 160 0] /Function << /FunctionType 2 /Domain [0 1] /C0 [0.898 0.2 0.502] /C1 [0.514 0.004 0.502] /N 1 >> /Extend [true true] >> >> >> /Contents ${i} 0 R >>`));
  await obj(`<< /Type /Pages /Kids [${S2.map(i => i + ' 0 R').join(' ')}] /Count ${S2.length} >>`); const kat = await obj(`<< /Type /Catalog /Pages ${baum} 0 R /Lang (de) >>`); const u16 = s => '<feff' + [...s].map(c => { const p = c.codePointAt(0); return p > 65535 ? '' : p.toString(16).padStart(4, '0'); }).join('') + '>'; const inf = await obj(`<< /Title ${u16(String(d.titel || 'Dreh'))} /Creator ${u16('Mainfilm Marker')} >>`);
  const xr = lng; roh(`xref\n0 ${nr + 1}\n0000000000 65535 f \n${Array.from({ length: nr }, (_, i) => String(off[i + 1]).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${nr + 1} /Root ${kat} 0 R /Info ${inf} 0 R >>\nstartxref\n${xr}\n%%EOF\n`);
  const aus = new Uint8Array(lng); let q = 0; for (const u of teile) { aus.set(u, q); q += u.length; } return aus;
}
