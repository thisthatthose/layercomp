/* 레이어 합성기 서비스워커
 * - 앱 파일을 저장해 두었다가 인터넷이 없어도 열리게 함
 * - 아래 CORE 파일만 처리, 접속 시에는 네트워크 우선(느리거나 오프라인이면 저장본)
 * - 캐시 이름은 'layercomp-'로 시작: 같은 도메인의 다른 앱 캐시를 건드리지 않음
 * - 앱 버전은 index.html의 <meta name="app-version">에서 관리합니다.
 *   이 파일은 서비스워커 동작을 바꿀 때만 VER 숫자를 올리면 됩니다.
 */
const VER = 'layercomp-v2';
const CORE = ['./', './index.html', './manifest.webmanifest', './icon-180.png', './icon-192.png', './icon-512.png', './icon-maskable-512.png'];
const URLS = CORE.map(u => new URL(u, self.location).href);
const NET_TIMEOUT = 6000;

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
  // 앱 시작 주소('./')와 index.html은 같은 파일로 저장해 둠
  const key = url === URLS[0] ? URLS[1] : url;
  e.respondWith((async () => {
    const c = await caches.open(VER);
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), NET_TIMEOUT);
    try {
      // 업데이트 확인 요청(?check=)은 브라우저 캐시를 완전히 건너뜀
      const r = await fetch(req.url, { cache: req.url.includes('check=') ? 'no-store' : 'no-cache', signal: ctl.signal });
      if (r.ok) e.waitUntil(c.put(key, r.clone()).catch(() => {}));
      return r;
    } catch (err) {
      return (await c.match(key)) || (await c.match(url)) || Response.error();
    } finally {
      clearTimeout(t);
    }
  })());
});
