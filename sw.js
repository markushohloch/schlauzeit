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
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const alt = await c.match(e.request, { ignoreSearch: true });
    const netz = fetch(e.request.url, { cache: 'no-cache' }).then(r => {
      if (r.ok) c.put(e.request, r.clone());
      return r;
    });
    if (!alt) return netz;
    const reserve = netz.then(r => r.ok ? r : alt, () => alt);
    return Promise.race([reserve, new Promise(r => setTimeout(() => r(alt), 2500))]);
  })());
});
