// 통신이 없어도 앱이 열리고, 한 번 본 지도는 다시 보이게 한다.
// SHELL은 web-test/release.mjs가 파일 내용으로 만든다. 바뀌면 모든 파일을 한꺼번에 새로 받으므로 옛 파일과 섞이지 않는다.
const SHELL = 'shell-b208479fa7', MAP = 'map-1', EARTH = 'earth-2';
const FILES = ['./', 'style.css', 'app.js', 'core.js', 'store.js', 'video.js', 'icons.js', 'medal.js', 'medal-art.js', 'manifest.webmanifest', 'icon-180.png', 'icon-512.png',
  'vendor/maplibre-gl.mjs', 'vendor/maplibre-gl-worker.mjs', 'vendor/maplibre-gl.css', 'vendor/flyover.js', 'vendor/three.js', 'vendor/wanted-display.woff2', 'vendor/wanted-text.woff2',
  'medals/all4.webp', 'medals/b100.webp', 'medals/b200.webp', 'medals/b30.webp', 'medals/d100.webp', 'medals/d1000.webp', 'medals/d400.webp',
  'medals/d50.webp', 'medals/d633.webp', 'medals/first.webp', 'medals/g1000.webp', 'medals/g500.webp', 'medals/h10.webp', 'medals/h20.webp',
  'medals/m100.webp', 'medals/n10.webp', 'medals/n100.webp', 'medals/newyear.webp', 'medals/night.webp', 'medals/r10.webp', 'medals/r21.webp',
  'medals/r42.webp', 'medals/r5.webp', 'medals/s12.webp', 'medals/s26.webp', 'medals/s4.webp', 'medals/s52.webp', 'medals/seasons.webp',
  'medals/sunrise.webp', 'medals/sunset.webp', 'medals/t1000.webp', 'medals/t1500.webp', 'medals/t1900.webp', 'medals/u1947.webp', 'medals/u2744.webp',
  'medals/u8849.webp', 'medals/w10.webp'];
const LIMIT = { [MAP]: 6000, [EARTH]: 1500 };

self.addEventListener('install', e => e.waitUntil(caches.open(SHELL).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(ks => Promise.all(ks.filter(k => ![SHELL, MAP, EARTH].includes(k)).map(k => caches.delete(k)))).then(() => self.clients.claim())));

let puts = 0;
async function save(name, key, res) {
  if (!res.ok) return;
  const c = await caches.open(name);
  await c.put(key, res).catch(() => {});
  if (LIMIT[name] && ++puts % 200 === 0) {
    const ks = await c.keys();
    await Promise.all(ks.slice(0, Math.max(0, ks.length - LIMIT[name])).map(k => c.delete(k)));
  }
}

async function cached(e, name, key, refresh) {
  const hit = await (await caches.open(name)).match(key);
  const load = () => fetch(e.request).then(r => { e.waitUntil(save(name, key, r.clone())); return r; });
  if (!hit) return load();
  if (refresh) e.waitUntil(load().catch(() => {}));
  return hit;
}

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const u = new URL(e.request.url);
  if (u.origin === location.origin) {
    if (!u.href.startsWith(self.registration.scope)) return;
    e.respondWith(cached(e, SHELL, e.request.mode === 'navigate' ? self.registration.scope : u.href, false));
  } else if (u.host === 'tiles.openfreemap.org') {
    // 지도 주소에는 제작 날짜가 들어 있다. 날짜를 빼고 보관해야 지도가 갱신돼도 저장한 지역이 남는다.
    const tile = u.pathname.endsWith('.pbf') && u.pathname.startsWith('/planet/');
    e.respondWith(cached(e, MAP, tile ? u.origin + u.pathname.replace(/^\/planet\/[^/]+\//, '/planet/') : u.href, !u.pathname.match(/\.(pbf|png)$/)));
  } else if (u.host === 'tiles.maps.eox.at' || u.pathname.startsWith('/elevation-tiles-prod/')) {
    e.respondWith(cached(e, EARTH, u.href, false));
  }
});
