// Dauerhafter Speicher. Jede Aenderung steht sofort im Merkzettel (localStorage, synchron) und danach in der Datenbank (IndexedDB).
// Erst wenn die Datenbank bestaetigt, verschwindet der Eintrag vom Merkzettel. So ueberlebt ein Marker auch einen Absturz im selben Moment.
const Z = 'mfm.merkzettel', N = 'mfm';
let db = null, zettel = [], lfd = 0, warte = Promise.resolve();
const ls = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); return true; } catch { return false; } } };
export let stand = { datenbank: false, merkzettel: true, fehler: '' };

function oeffne() {
  return new Promise((ja, nein) => {
    let r; try { r = indexedDB.open(N, 1); } catch (e) { return nein(e); }
    r.onupgradeneeded = () => { const d = r.result; d.createObjectStore('drehs', { keyPath: 'id' }); d.createObjectStore('marker', { keyPath: 'id' }).createIndex('dreh', 'dreh'); };
    r.onsuccess = () => ja(r.result); r.onerror = () => nein(r.error); r.onblocked = () => nein(new Error('gesperrt'));
  });
}
const ausZettel = () => { try { return JSON.parse(ls.get(Z) || '[]'); } catch { return []; } };
const sichere = () => { stand.merkzettel = ls.set(Z, JSON.stringify(zettel)); };

const pause = ms => new Promise(r => setTimeout(r, ms));
/** Verbindet neu. Safari verliert die Verbindung gelegentlich, wenn die App lange im Hintergrund lag. */
async function verbinde(mal = 1) {
  for (let i = 0; i < mal; i++) { try { db = await oeffne(); db.onclose = () => { db = null; }; db.onversionchange = () => { db?.close(); db = null; }; stand.datenbank = true; return true; } catch (e) { stand.fehler = String(e?.message || e); if (i + 1 < mal) await pause(200 * (i + 1)); } }
  stand.datenbank = false; return false;
}
/** Oeffnet die Datenbank und holt nach, was beim letzten Mal nicht mehr bestaetigt wurde. */
export async function start() {
  zettel = ausZettel(); lfd = zettel.reduce((m, e) => Math.max(m, e.n), 0);
  if (!(await verbinde(5))) { nachholen(); return false; }
  if (zettel.length) await schreibe(zettel.slice());
  return true;
}
function einmal(liste) {
  return new Promise(ja => {
    let tx; try { tx = db.transaction(['drehs', 'marker'], 'readwrite', { durability: 'strict' }); } catch (e) { stand.fehler = String(e); return ja(false); }
    try { for (const e of liste) { const s = tx.objectStore(e.s); e.o ? s.put(e.o) : s.delete(e.id); } } catch (e) { stand.fehler = String(e); return ja(false); }
    tx.oncomplete = () => { const fertig = new Set(liste.map(e => e.n)); zettel = zettel.filter(e => !fertig.has(e.n)); sichere(); ja(true); };
    tx.onerror = tx.onabort = () => { stand.fehler = String(tx.error || 'abgebrochen'); ja(false); };
  });
}
async function schreibe(liste) {
  for (let i = 0; i < 3; i++) { if (!db && !(await verbinde())) { await pause(150); continue; } if (await einmal(liste)) return true; try { db?.close(); } catch { } db = null; }
  nachholen(); return false;
}
let nachT = 0; function nachholen() { clearTimeout(nachT); nachT = setTimeout(() => { if (zettel.length || !db) warte = warte.then(() => zettel.length ? schreibe(zettel.slice()) : verbinde()); }, 1500); }
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (zettel.length) nachholen(); });
/** Aenderungen merken und schreiben. [{s:'marker', o:{...}}] oder [{s:'marker', id:'...'}] zum Loeschen. */
export function merke(liste) {
  const L = liste.map(e => ({ ...e, n: ++lfd })); zettel.push(...L); sichere();
  return (warte = warte.then(() => schreibe(L)));
}
export const fertig = () => warte;
const einmalHolen = (s, f) => new Promise((ja, nein) => { const r = f(db.transaction(s).objectStore(s)); r.onsuccess = () => ja(r.result); r.onerror = () => nein(r.error); });
const hole = async (s, f) => { try { return await einmalHolen(s, f); } catch (e) { db = null; if (!(await verbinde(3))) throw e; return einmalHolen(s, f); } };
export async function drehs() { if (!db) return ausZettel().filter(e => e.s === 'drehs' && e.o).map(e => e.o); return (await hole('drehs', s => s.getAll())).sort((a, b) => b.angelegt - a.angelegt); }
export async function markerVon(id) { if (!db) return []; return hole('marker', s => s.index('dreh').getAll(id)); }
export async function loescheDreh(id) { const L = await markerVon(id); return merke([{ s: 'drehs', id }, ...L.map(m => ({ s: 'marker', id: m.id }))]); }
/** Bittet den Browser, den Speicher nicht von selbst zu leeren */
export async function bleibe() { try { return await navigator.storage?.persist?.() ?? false; } catch { return false; } }
export const merk = (k, v) => v === undefined ? (() => { try { return JSON.parse(ls.get('mfm.' + k)); } catch { return null; } })() : ls.set('mfm.' + k, JSON.stringify(v));
