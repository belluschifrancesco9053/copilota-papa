/* Noi & Bebè — service worker (v3.1, 29/11/2026)
 * Cosa fa:
 *  - salva in memoria la pagina, il manifest, le icone e le librerie esterne
 *    (Tailwind, Supabase, Font Awesome, font Google) al primo caricamento;
 *  - la pagina viene sempre chiesta prima alla rete (così gli aggiornamenti arrivano subito)
 *    e, se manca la rete, si apre la copia salvata;
 *  - le librerie esterne vengono prese dalla copia salvata (più veloce e funziona offline);
 *  - NON salva mai nulla di Supabase (dati, accesso, foto): quelle richieste passano sempre dalla rete.
 *  - v3.1: riceve le notifiche push (promemoria acido folico, bigliettino nuovo) e al tocco apre l'app.
 * Per forzare un aggiornamento completo basta cambiare VERSIONE.
 */
const VERSIONE = 'noibebe-2026-12-18-propostab1';
const CACHE_PAGINA = VERSIONE + '-pagina';
const CACHE_LIBRERIE = 'noibebe-librerie-1';

const FILE_PAGINA = ['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png',
  './icon-maskable-192.png', './icon-maskable-512.png', './apple-touch-icon.png',
  './sviluppo/gem_01.webp',
  './sviluppo/gem_02.webp',
  './sviluppo/gem_03.webp',
  './sviluppo/gem_04.webp',
  './sviluppo/gem_05.webp',
  './sviluppo/gem_06.webp',
  './sviluppo/gem_07.webp',
  './sviluppo/gem_08.webp',
  './sviluppo/gem_09.webp',
  './sviluppo/gem_10.webp',
  './sviluppo/gem_11.webp',
  './sviluppo/gem_12.webp',
  './sviluppo/gem_13.webp',
  './sviluppo/sin_01.webp',
  './sviluppo/sin_02.webp',
  './sviluppo/sin_03.webp',
  './sviluppo/sin_04.webp',
  './sviluppo/sin_05.webp',
  './sviluppo/sin_06.webp',
  './sviluppo/sin_07.webp',
  './sviluppo/sin_08.webp',
  './sviluppo/sin_09.webp',
  './sviluppo/sin_10.webp',
  './sviluppo/sin_11.webp',
  './sviluppo/sin_12.webp',
  './sviluppo/sin_13.webp'];
const LIBRERIE = [
  'https://cdn.tailwindcss.com',
  'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2',
  'https://fonts.googleapis.com/css2?family=Nunito:wght@400;500;600;700&display=swap',
  'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css',
  'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/webfonts/fa-solid-900.woff2',
  'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/webfonts/fa-regular-400.woff2'
];
const HOST_LIBRERIE = ['cdn.tailwindcss.com', 'cdn.jsdelivr.net', 'cdnjs.cloudflare.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const pagina = await caches.open(CACHE_PAGINA);
    await Promise.all(FILE_PAGINA.map(async (u) => {
      try { const r = await fetch(u, { cache: 'reload' }); if (r.ok) await pagina.put(u, r); } catch (_) {}
    }));
    const lib = await caches.open(CACHE_LIBRERIE);
    await Promise.all(LIBRERIE.map(async (u) => {
      try {
        if (await lib.match(u)) return;
        // i font si chiedono in modalità CORS (come fa il browser), il resto come "no-cors"
        const r = await fetch(/\.woff2$/.test(u) ? u : new Request(u, { mode: 'no-cors' }));
        if (r.ok || r.type === 'opaque') await lib.put(u, r);
      } catch (_) {}
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const nomi = await caches.keys();
    await Promise.all(nomi
      .filter(n => (n.startsWith('noibebe-') || n.startsWith('noi-e-bebe-')) && n !== CACHE_PAGINA && n !== CACHE_LIBRERIE)
      .map(n => caches.delete(n)));   // solo vecchie copie in memoria del telefono, nessun dato
    await self.clients.claim();
  })());
});

function conTempoMassimo(promessa, ms) {
  return new Promise((ok, ko) => {
    const t = setTimeout(() => ko(new Error('timeout')), ms);
    promessa.then(r => { clearTimeout(t); ok(r); }, e => { clearTimeout(t); ko(e); });
  });
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Supabase (dati, accesso, foto, tempo reale): mai in memoria, sempre rete.
  if (/\.supabase\.(co|in)$/.test(url.hostname)) return;

  // Pagina: prima la rete (max 6 s), poi la copia salvata.
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      const pagina = await caches.open(CACHE_PAGINA);
      try {
        const r = await conTempoMassimo(fetch(req), 6000);
        if (r && r.ok) pagina.put('./index.html', r.clone());
        return r;
      } catch (_) {
        return (await pagina.match('./index.html')) || (await pagina.match('./')) ||
          new Response('<h1>Noi &amp; Bebè</h1><p>Sei offline e la pagina non è ancora stata salvata. Aprila una volta con internet.</p>',
            { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
      }
    })());
    return;
  }

  // Librerie esterne: prima la copia salvata, poi la rete (e la salvo).
  if (HOST_LIBRERIE.includes(url.hostname)) {
    event.respondWith((async () => {
      const lib = await caches.open(CACHE_LIBRERIE);
      const salvata = await lib.match(req, { ignoreVary: true }) || await lib.match(req.url, { ignoreVary: true });
      if (salvata) return salvata;
      const r = await fetch(req);
      if (r && (r.ok || r.type === 'opaque')) lib.put(req, r.clone());
      return r;
    })());
    return;
  }

  // Altri file del sito (manifest, icone): copia salvata subito, aggiornata in sottofondo.
  if (url.origin === self.location.origin) {
    event.respondWith((async () => {
      const pagina = await caches.open(CACHE_PAGINA);
      const salvata = await pagina.match(req);
      const dallaRete = fetch(req).then(r => { if (r && r.ok) pagina.put(req, r.clone()); return r; }).catch(() => null);
      return salvata || (await dallaRete) || new Response('', { status: 504 });
    })());
  }
});

// v3.1 — Notifica push (Web Push dalla funzione nb-invia-push). Il contenuto arriva come JSON: {titolo, testo, tag, url}
self.addEventListener('push', (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch (_) { d = { testo: event.data ? event.data.text() : '' }; }
  event.waitUntil(self.registration.showNotification(d.titolo || 'Noi & Bebè', {
    body: d.testo || '',
    tag: d.tag || 'noibebe',
    icon: './icon-192.png',
    badge: './icon-192.png',
    data: { url: d.url || './' }
  }));
});

// Tocco su una notifica (promemoria, bigliettino, push): porta davanti l'app o la apre.
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || './';
  e.waitUntil((async () => {
    const elenco = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of elenco) { if ('focus' in client) return client.focus(); }
    if (self.clients.openWindow) return self.clients.openWindow(url);
  })());
});
