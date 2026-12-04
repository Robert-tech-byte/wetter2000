/* Wetter2000 service worker: instant start and offline use.
 * - App files with a content hash (assets/*) and fonts: cache first (they never change).
 * - Page, data files and weather APIs: network first with a short timeout, otherwise the
 *   last stored answer. Answers from the store carry the header x-w2k-cached-at so the app
 *   can say how old the shown data are.
 */
const VERSION = 'w2k-v1';
const SHELL = `${VERSION}-shell`;
const DATA = `${VERSION}-data`;
const PAGE_TIMEOUT_MS = 3000;
const API_TIMEOUT_MS = 6000;

self.addEventListener('install', (event) => {
  self.skipWaiting();
  const base = new URL(self.registration.scope).pathname;
  event.waitUntil(caches.open(SHELL).then((c) => c.addAll([base, `${base}manifest.webmanifest`, `${base}icon.svg`]).catch(() => undefined)));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

const isApi = (url) => /(^|\.)open-meteo\.com$|^api\.brightsky\.dev$/.test(url.hostname);
const isFont = (url) => url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';

async function cacheFirst(req) {
  const hit = await caches.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) (await caches.open(SHELL)).put(req, res.clone());
  return res;
}

async function store(cache, req, res) {
  const headers = new Headers(res.headers);
  headers.set('x-w2k-stored-at', String(Date.now()));
  await cache.put(req, new Response(await res.blob(), { status: res.status, statusText: res.statusText, headers }));
}

async function networkFirst(event, storeName, timeoutMs) {
  const req = event.request;
  const cache = await caches.open(storeName);
  const network = fetch(req).then(async (res) => {
    if (res.ok) await store(cache, req, res.clone());
    return res;
  });
  // A slow answer still finishes in the background and refreshes the store.
  event.waitUntil(network.catch(() => undefined));
  try {
    const res = await Promise.race([network, new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), timeoutMs))]);
    // Quota exhausted (429) or server error: stored data are more useful than an error.
    if (res.status === 429 || res.status >= 500) throw new Error(`HTTP ${res.status}`);
    return res;
  } catch (err) {
    const hit = await cache.match(req);
    if (!hit) return network;
    // Mark answers from the store so the app can show their age.
    const headers = new Headers(hit.headers);
    headers.set('x-w2k-cached-at', hit.headers.get('x-w2k-stored-at') || '0');
    return new Response(await hit.blob(), { status: hit.status, statusText: hit.statusText, headers });
  }
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (isFont(url)) return event.respondWith(cacheFirst(req));
  if (isApi(url)) return event.respondWith(networkFirst(event, DATA, API_TIMEOUT_MS));
  if (url.origin !== self.location.origin) return;
  if (url.pathname.includes('/assets/')) return event.respondWith(cacheFirst(req));
  if (req.mode === 'navigate') return event.respondWith(networkFirst(event, SHELL, PAGE_TIMEOUT_MS));
  if (url.pathname.endsWith('.json') || url.pathname.endsWith('.webmanifest')) return event.respondWith(networkFirst(event, DATA, API_TIMEOUT_MS));
});
