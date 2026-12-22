/* LeSacA Hub · © 2026 Dr LESACA Julien. Tous droits réservés. Voir LICENSE. */
/* LeSacA Hub : service worker.
   - l'application et ses polices sont mises en cache à l'installation ;
   - catalog.json passe d'abord par le réseau (pour recevoir les mises à jour), sinon par le cache ;
   - les contenus du catalogue sont mis en cache à la demande de l'application (message « precache »),
     tous en même temps, pour que le serveur ne puisse pas savoir quel parcours un téléphone consulte ;
     le bouton « mettre à jour » de l'application les retélécharge tous (force) ;
   - les vidéos ne passent pas par le cache (lecture en continu). */
const VERSION = 'lesaca-hub-v5';
const CORE = ['./', 'index.html', 'app.js', 'styles.css', 'catalog.json'];
const EXTRA = [
  'manifest.webmanifest',
  'confidentialite.html',
  'fonts/atkinson.css',
  'fonts/atkinson-hyperlegible-latin-400-normal.woff2',
  'fonts/atkinson-hyperlegible-latin-700-normal.woff2',
  'fonts/atkinson-hyperlegible-latin-400-italic.woff2',
  'icons/logo-512.png',
  'icons/icon-192.png',
  'icons/icon-48.png'
];

/* « reload » : on ignore le cache HTTP du navigateur (10 min sur GitHub Pages),
   sinon une nouvelle version pourrait enregistrer les anciens fichiers. */
const fresh = (u) => new Request(u, { cache: 'reload' });

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(VERSION)
      .then((c) => c.addAll(CORE.map(fresh)).then(() => Promise.all(EXTRA.map((u) => c.add(fresh(u)).catch(() => {})))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type !== 'precache' || !Array.isArray(data.urls)) return;
  const force = data.force === true; // bouton « mettre à jour » : on retélécharge même ce qui est déjà en cache
  event.waitUntil(
    caches.open(VERSION).then((cache) => Promise.all(data.urls.map(async (u) => {
      try {
        const hit = await cache.match(u);
        if (hit && !force) return;
        const res = await fetch(u, { cache: 'no-cache' });
        if (res.ok) await cache.put(u, res);
      } catch (e) { /* fichier absent ou hors connexion : on réessaiera plus tard */ }
    })))
  );
});

const isVideo = (req, url) => req.headers.has('range') || /\.(mp4|webm|m4v|mov)$/i.test(url.pathname);

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (isVideo(req, url)) return;

  // pages : réseau d'abord, sinon l'application en cache (fonctionne hors connexion)
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).then((res) => {
        if (res.ok && !url.search) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
        return res;
      }).catch(async () => (await caches.match(req, { ignoreSearch: true })) || caches.match('index.html'))
    );
    return;
  }

  // catalogue : réseau d'abord pour recevoir les nouveaux contenus
  if (url.pathname.endsWith('/catalog.json')) {
    event.respondWith(
      fetch(req).then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put('catalog.json', copy)); }
        return res;
      }).catch(() => caches.match('catalog.json'))
    );
    return;
  }

  // le reste : cache d'abord, puis réseau (et mise en cache si la réponse est complète)
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok && res.status === 200 && res.type === 'basic') {
        const copy = res.clone();
        caches.open(VERSION).then((c) => c.put(req, copy));
      }
      return res;
    }))
  );
});
