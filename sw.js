/*
 * STUDY OS – service worker: rende l'app disponibile offline quando è servita via http/https
 * (per esempio installata sulla schermata Home dell'iPad). Non tocca i dati personali,
 * che restano in localStorage. Cambiare VERSION a ogni aggiornamento dei file.
 * Su GitHub Pages l'indirizzo di base (…github.io) è condiviso con le altre app dell'utente (LifeOS):
 * per questo all'attivazione si cancellano solo le cache "studyos-", mai quelle delle altre app.
 */
const VERSION = 'studyos-v1.4.0';
const FILES = [
  './', './index.html', './manifest.webmanifest', './assets/app.css', './assets/icon.svg', './assets/icon-180.png', './assets/icon-512.png',
  './js/core/util.js', './js/data/plan-data.js', './js/core/store.js', './js/core/engine.js', './js/core/review.js', './js/core/stats.js', './js/core/sim.js', './js/core/report.js', './js/core/claude.js',
  './js/ui/ui.js', './js/ui/charts.js', './js/ui/forms.js', './js/ui/claude-ui.js',
  './js/views/dashboard.js', './js/views/day.js', './js/views/calendar.js', './js/views/review.js', './js/views/sim.js','./js/views/stats.js', './js/views/subjects.js',
  './js/views/advisor.js', './js/views/plan.js', './js/views/method.js', './js/views/data.js', './js/views/guide.js', './js/app.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('studyos-') && k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// Rete prima (così gli aggiornamenti arrivano subito), copia in cache se offline.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request).then((res) => {
      const copy = res.clone();
      caches.open(VERSION).then((c) => c.put(e.request, copy));
      return res;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match('./index.html')))
  );
});
