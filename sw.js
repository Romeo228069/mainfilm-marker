// Mainfilm Marker ohne Netz. Am Set zaehlt der sofortige Start, deshalb kommt alles aus der Kopie. Neue Fassungen laden im Hintergrund.
const V = 'mfm-10640fc7';
const KERN = ['./', 'index.html', 'css/app.css', 'manifest.webmanifest', 'js/app.js', ...['timecode', 'uhr', 'farben', 'dreh', 'speicher'].map(n => `js/kern/${n}.js`), ...['formate', 'pdf'].map(n => `js/ausgabe/${n}.js`), ...['h', 'vorbereiten', 'lage', 'zeit', 'teilen', 'blaetter', 'liste', 'drehen', 'start', 'schluss', 'rechner'].map(n => `js/ui/${n}.js`), 'schrift/Poppins-400.ttf', 'schrift/Poppins-500.ttf', 'symbol/logo.svg', 'symbol/symbol.svg', 'symbol/180.png', 'symbol/192.png', 'symbol/512.png', 'symbol/512m.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(KERN.map(u => new Request(u, { cache: 'reload' }))))));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('mfm-') && n !== V).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('message', e => { if (e.data === 'jetzt') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url); if (r.method !== 'GET' || u.origin !== location.origin || u.pathname.includes('/vorfuehrung/')) return; // die Vorfuehrung liegt daneben und gehoert nicht zur App
  e.respondWith(caches.open(V).then(async c => (await c.match(r, { ignoreSearch: true })) || (r.mode === 'navigate' && await c.match('index.html')) || fetch(r)));
});
