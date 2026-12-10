/* 레이어 합성기 서비스워커
 * - 앱 파일을 저장해 두었다가 인터넷이 없어도 열리게 함
 * - 아래 CORE 파일만 처리, 접속 시에는 네트워크 우선(느리거나 오프라인이면 저장본)
 * - 캐시 이름은 'layercomp-'로 시작: 같은 도메인의 다른 앱 캐시를 건드리지 않음
 */
const VER = 'layercomp-v1';
const CORE = ['./', './index.html', './manifest.webmanifest', './icon-180.png', './icon-192.png', './icon-512.png', './icon-maskable-512.png'];
const URLS = CORE.map(u => new URL(u, self.location).href);

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(VER);
    await Promise.all(CORE.map(async u => {
      try { const r = await fetch(u, { cache: 'reload' }); if (r.ok) await c.put(u, r); } catch (_) {}
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== VER && k.startsWith('layercomp-')) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  const req = e.request;
  const url = req.url.split(/[?#]/)[0];
  if (req.method !== 'GET' || !URLS.includes(url)) return;
  e.respondWith((async () => {
    const c = await caches.open(VER);
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 4000);
    try {
      const r = await fetch(req.url, { cache: 'no-cache', signal: ctl.signal });
      if (r.ok) e.waitUntil(c.put(url, r.clone()).catch(() => {}));
      return r;
    } catch (err) {
      return (await c.match(url)) || Response.error();
    } finally {
      clearTimeout(t);
    }
  })());
});
