// Copia del sito tenuta dal browser, per aprirlo anche senza rete. La compila prepara-web.mjs.
const NOME = 'scontrillo-2666a0a64156', GUSCIO = ["./","index.html","manifest.webmanifest","icona.svg","icona-180.png","icona-512.png","assets/bricolage-grotesque-latin-800-normal-J50vIsBe.woff2","assets/definitions-SkoswUOv.js","assets/dist-UGjXbkFl.js","assets/figtree-latin-400-normal-g7Dtegnw.woff2","assets/figtree-latin-600-normal-Cv_xCTDl.woff2","assets/figtree-latin-700-normal-th6qEP7c.woff2","assets/index-B2zv7CcR.js","assets/index-NJiRtLzt.css","assets/reader-CjdE1hmh.js","assets/rolldown-runtime-DUjHZjTj.js","assets/src-DWDuPnTx.js","assets/web-CiVaMKdc.js","assets/web-CvkpI5wn.js","assets/web-D6uRbWjB.js","assets/web-Dy2Zv4g-.js","assets/web-fpJjs9Ri.js"];
self.addEventListener('install', e => e.waitUntil(caches.open(NOME).then(c => c.addAll(GUSCIO))));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(L => Promise.all(L.filter(n => n.startsWith('scontrillo-') && n !== NOME).map(n => caches.delete(n)))).then(() => clients.claim())));
const conTempo = (r, ms) => new Promise((si, no) => { const t = setTimeout(() => no(new Error('lento')), ms); fetch(r).then(x => { clearTimeout(t); si(x); }, no); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url), base = new URL('./', self.location).pathname;
  if (e.request.method !== 'GET' || u.origin !== self.location.origin || !u.pathname.startsWith(base)) return;
  const f = u.pathname.slice(base.length);
  // Le offerte le tiene già l'app: qui passano sempre dalla rete.
  if (f === 'promo.json' || f === 'sw.js') return;
  // L'elenco dei negozi: prima la rete; in negozio senza rete vale l'ultima copia.
  if (f === 'negozi.json') { e.respondWith(fetch(e.request).then(r => { if (r.ok) { const d = r.clone(); caches.open(NOME).then(c => c.put(e.request, d)).catch(() => {}); } return r; }).catch(async () => await caches.match(e.request) ?? Response.error())); return; }
  // Le pagine: prima la rete, così il sito è sempre l'ultimo. Se manca o è lenta, la copia.
  if (e.request.mode === 'navigate') { e.respondWith(conTempo(e.request, 4000).catch(async () => await caches.match(f || './', { ignoreSearch: true }) ?? (f === '' || f === 'index.html' ? caches.match('./') : fetch(e.request)))); return; }
  // Il resto ha un nome che cambia a ogni versione, quindi la copia è sempre giusta.
  if (/^(assets|ocr)\//.test(f) || GUSCIO.includes(f)) e.respondWith(caches.match(e.request).then(c => c ?? fetch(e.request).then(r => { if (r.ok) { const d = r.clone(); caches.open(NOME).then(c => c.put(e.request, d)).catch(() => {}); } return r; })));
});
