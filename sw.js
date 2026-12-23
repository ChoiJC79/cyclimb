// 통신이 없어도 앱이 열리고, 한 번 본 지도는 다시 보이게 한다.
// SHELL은 web-test/release.mjs가 파일 내용으로 만든다. 바뀌면 모든 파일을 한꺼번에 새로 받으므로 옛 파일과 섞이지 않는다.
const SHELL = 'shell-e7194d748d', MAP = 'map-1', EARTH = 'earth-2';
const FILES = ['./', 'style.css', 'app.js', 'core.js', 'courses.js', 'store.js', 'video.js', 'icons.js', 'sound.js', 'voice.js', 'voice.bin', 'medal.js', 'medal-art.js', 'medal-course-art.js', 'manifest.webmanifest', 'icon-180.png', 'icon-512.png',
  'vendor/maplibre-gl.mjs', 'vendor/maplibre-gl-worker.mjs', 'vendor/maplibre-gl.css', 'vendor/flyover.js', 'vendor/three.js', 'vendor/wanted-display.woff2', 'vendor/wanted-text.woff2',
  'medals/all4.webp', 'medals/aug15.webp', 'medals/b100.webp', 'medals/b150.webp', 'medals/b200.webp', 'medals/b30.webp', 'medals/b300.webp',
  'medals/b50.webp', 'medals/big3.webp', 'medals/bn50.webp', 'medals/bu1000.webp', 'medals/bu2000.webp', 'medals/c-anmok.webp',
  'medals/c-ansan.webp', 'medals/c-ara.webp', 'medals/c-bada.webp', 'medals/c-baegun.webp', 'medals/c-bangtae.webp', 'medals/c-bomun.webp',
  'medals/c-bongjeong.webp', 'medals/c-bukhan.webp', 'medals/c-cheongcho.webp', 'medals/c-chiak.webp', 'medals/c-daecheong.webp',
  'medals/c-daedeok.webp', 'medals/c-daegwan.webp', 'medals/c-deogyu.webp', 'medals/c-dobong.webp', 'medals/c-donghae.webp', 'medals/c-dulle3.webp',
  'medals/c-dutasan.webp', 'medals/c-ganwol.webp', 'medals/c-gatbawi.webp', 'medals/c-gaya.webp', 'medals/c-geum.webp', 'medals/c-geumjeong.webp',
  'medals/c-gombae.webp', 'medals/c-gongryong.webp', 'medals/c-gugok.webp', 'medals/c-gwanak.webp', 'medals/c-gwaneum.webp', 'medals/c-gyejok.webp',
  'medals/c-gyeongpo.webp', 'medals/c-gyeryong.webp', 'medals/c-halla.webp', 'medals/c-hambaek.webp', 'medals/c-hangang.webp', 'medals/c-hantan.webp',
  'medals/c-hanyang.webp', 'medals/c-heart.webp', 'medals/c-heullim.webp', 'medals/c-hwacheon.webp', 'medals/c-igidae.webp', 'medals/c-ilsan.webp',
  'medals/c-inwang.webp', 'medals/c-isabu.webp', 'medals/c-jajak.webp', 'medals/c-jeju.webp', 'medals/c-jiri.webp', 'medals/c-mani.webp',
  'medals/c-mindung.webp', 'medals/c-misi.webp', 'medals/c-mudeung.webp', 'medals/c-mukho.webp', 'medals/c-namhan.webp', 'medals/c-namsan.webp',
  'medals/c-nogodan.webp', 'medals/c-noin.webp', 'medals/c-obong.webp', 'medals/c-ocheon.webp', 'medals/c-odae.webp', 'medals/c-olle1.webp',
  'medals/c-olle19.webp', 'medals/c-olle7.webp', 'medals/c-palbong.webp', 'medals/c-samak.webp', 'medals/c-seokchon.webp', 'medals/c-seomjin.webp',
  'medals/c-seongin.webp', 'medals/c-seonja.webp', 'medals/c-seonjae.webp', 'medals/c-sobaek.webp', 'medals/c-sogeum.webp', 'medals/c-songni.webp',
  'medals/c-soyang.webp', 'medals/c-taebaek.webp', 'medals/c-towang.webp', 'medals/c-uiam.webp', 'medals/c-ulsan.webp', 'medals/c-untan.webp',
  'medals/c-wolchul.webp', 'medals/c-yeongnang.webp', 'medals/c-yeongsan.webp', 'medals/c-yeongsil.webp', 'medals/c-yeouido.webp',
  'medals/c-yetgil.webp', 'medals/c1.webp', 'medals/c10.webp', 'medals/c25.webp', 'medals/c5.webp', 'medals/c50.webp', 'medals/call.webp',
  'medals/d100.webp', 'medals/d1000.webp', 'medals/d200.webp', 'medals/d2000.webp', 'medals/d400.webp', 'medals/d40075.webp', 'medals/d50.webp',
  'medals/d5000.webp', 'medals/d633.webp', 'medals/day3.webp', 'medals/day30.webp', 'medals/day7.webp', 'medals/first.webp', 'medals/g1000.webp',
  'medals/g1500.webp', 'medals/g500.webp', 'medals/gw10.webp', 'medals/gw25.webp', 'medals/gwall.webp', 'medals/h10.webp', 'medals/h20.webp',
  'medals/h30.webp', 'medals/hn10.webp', 'medals/hn100.webp', 'medals/hn50.webp', 'medals/leap.webp', 'medals/m100.webp', 'medals/m200.webp',
  'medals/m300.webp', 'medals/mar1.webp', 'medals/months12.webp', 'medals/moon.webp', 'medals/n10.webp', 'medals/n100.webp', 'medals/n200.webp',
  'medals/n25.webp', 'medals/n365.webp', 'medals/n50.webp', 'medals/newyear.webp', 'medals/night.webp', 'medals/oct9.webp', 'medals/r10.webp',
  'medals/r15.webp', 'medals/r21.webp', 'medals/r3.webp', 'medals/r30.webp', 'medals/r42.webp', 'medals/r5.webp', 'medals/rn50.webp',
  'medals/s104.webp', 'medals/s12.webp', 'medals/s26.webp', 'medals/s4.webp', 'medals/s52.webp', 'medals/seasons.webp', 'medals/sunrise.webp',
  'medals/sunset.webp', 'medals/t1000.webp', 'medals/t1500.webp', 'medals/t1900.webp', 'medals/t500.webp', 'medals/u100000.webp',
  'medals/u1947.webp', 'medals/u20000.webp', 'medals/u2744.webp', 'medals/u4808.webp', 'medals/u5895.webp', 'medals/u8849.webp', 'medals/w10.webp',
  'medals/w20.webp', 'medals/w30.webp', 'medals/w5.webp', 'medals/week7.webp', 'medals/wn50.webp', 'medals/xmas.webp', 'medals/y1000.webp',];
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
