// Netz zuerst, Cache als Reserve: neue Themen erscheinen ohne Versionspflege, offline läuft der letzte Stand.
const CACHE = 'schlauzeit';
const BASIS = ['./', 'index.html', 'app.css', 'app.js', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'themen/index.json'];

async function vorladen() {
  const c = await caches.open(CACHE);
  await c.addAll(BASIS.map(u => new Request(u, { cache: 'reload' })));
  const themen = await (await c.match('themen/index.json')).json();
  for (const t of themen) {
    const ordner = `themen/${t.id}/`;
    await c.add(ordner + 'thema.json');
    const d = await (await c.match(ordner + 'thema.json')).json();
    const bilder = new Set(d.aufgaben.filter(a => a.bild).map(a => a.bild));
    if (d.karte) bilder.add(d.karte);
    await c.addAll([...bilder].map(b => ordner + b));
  }
}

self.addEventListener('install', e => e.waitUntil(vorladen().then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.searchParams.has('neu')) return; // ?neu = immer frisch
  e.respondWith(teil(e.request, (async () => {
    const c = await caches.open(CACHE);
    const alt = await c.match(e.request.url, { ignoreSearch: true });
    if (alt && url.pathname.endsWith('.mp3')) return alt; // Aufnahmen ändern sich nicht
    const netz = fetch(e.request.url, { cache: 'no-cache' }).then(r => {
      if (r.status === 200) c.put(e.request.url, r.clone());
      return r;
    });
    if (!alt) return netz;
    const reserve = netz.then(r => r.ok ? r : alt, () => alt);
    return Promise.race([reserve, new Promise(r => setTimeout(() => r(alt), 2500))]);
  })()));
});

// Safari fordert Ton in Teilstücken an und spielt nichts ab, wenn es stattdessen die ganze Datei bekommt
async function teil(anfrage, antwort) {
  const r = await antwort, m = /^bytes=(\d+)-(\d*)$/.exec(anfrage.headers.get('range') || '');
  if (!m || r.status !== 200) return r;
  const b = await r.blob(), von = +m[1], bis = m[2] ? Math.min(+m[2], b.size - 1) : b.size - 1;
  if (von > bis) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${b.size}` } });
  return new Response(b.slice(von, bis + 1), { status: 206, headers: { 'Content-Type': r.headers.get('Content-Type') || 'audio/mpeg', 'Content-Length': bis - von + 1, 'Content-Range': `bytes ${von}-${bis}/${b.size}`, 'Accept-Ranges': 'bytes' } });
}
