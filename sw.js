// 출장 앱 — 화면 파일 캐시. 버전을 올리면 새로고침 때 새 파일로 바뀜
const VERSION = 'han-trip-1.5.7';
const SHELL = ['./', './index.html', './app.css', './app.js', './config.js', './flight.js', './qr.js', './manifest.json', './icon.svg', './icon-180.png', './icon-192.png', './icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'no-cache' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;      // 구글 API는 캐시하지 않음
  // 화면 파일: 저장본을 바로 보여 주고, 뒤에서 새 파일 확인
  e.respondWith(caches.open(VERSION).then(async c => {
    const hit = await c.match(e.request, { ignoreSearch: true });
    // GitHub 저장본(10분)을 건너뛰고 항상 새로 확인 → 올리면 바로 반영
    const net = fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; }).catch(() => hit);
    return hit || net;
  }));
});
