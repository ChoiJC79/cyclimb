import * as maplibregl from './vendor/maplibre-gl.mjs';
import * as core from './core.js';
import * as store from './store.js';
import { icon } from './icons.js';
import { COURSE_VER } from './courses.js';
import * as sound from './sound.js';
const { SPORTS, analyze, km, duration, pace, date, clock } = core;

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
/** 끼워 넣는 값은 모두 이스케이프한다. 이미 만든 HTML은 raw()로 감싼다. */
const raw = s => ({ raw: s });
const html = (s, ...v) => s.reduce((o, x, i) => o + x + (i < v.length ? v[i]?.raw ?? esc(v[i]) : ''), '');
const stat = (label, value, unit = '') => html`<div class="stat"><small>${label}</small><b>${value}</b><i>${unit}</i></div>`;
const setting = (k, v) => { try { if (v === undefined) return localStorage[k]; localStorage[k] = v; } catch { /* 저장이 막힌 브라우저 */ } };
const fail = e => { console.error(e); sheet(html`<h2>문제가 생겼습니다</h2><p>${e?.message ?? e}</p>`); };
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const iOS = /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

function sheet(body, close = '닫기') {
  const d = $('sheet');
  d.innerHTML = body + html`<div class="row"><button data-close>${close}</button></div>`;
  d.querySelector('[data-close]').onclick = () => d.close();
  if (!d.open) d.showModal();
  d.scrollTop = 0;
  return d;
}

// ── 기록

const rec = { a: null, state: 'idle', pts: [], seg: 0, stats: null, here: null, watch: null, lock: null, lost: 0, hiddenAt: 0, lastFix: 0, spokenKm: 0, off: 0, sunWarned: false, error: '', writeError: '' };
let sport = SPORTS[setting('sport')] ? setting('sport') : 'hike', guide = null, map, follow = true;

function watch() {
  if (rec.watch !== null) navigator.geolocation.clearWatch(rec.watch);
  if (!navigator.geolocation) { rec.error = 'none'; return notice(); }
  rec.watch = navigator.geolocation.watchPosition(onFix, e => { rec.error = e.code === 1 ? 'denied' : 'lost'; notice(); }, { enableHighAccuracy: true, maximumAge: 0, timeout: 30000 });
}
function unwatch() { if (rec.watch !== null) navigator.geolocation.clearWatch(rec.watch); rec.watch = null; }

async function awake() {
  if (rec.lock || document.hidden || !navigator.wakeLock) return;
  try {
    rec.lock = await navigator.wakeLock.request('screen');
    rec.lock.addEventListener('release', () => { rec.lock = null; });
  } catch { rec.lock = null; }
}

function onFix(pos) {
  const c = pos.coords, now = Date.now();
  rec.error = ''; rec.lastFix = now;
  rec.here = { lat: c.latitude, lon: c.longitude, ele: c.altitude, acc: c.accuracy, spd: c.speed ?? -1,
    t: Math.abs(now - pos.timestamp) < 864e5 ? Math.min(pos.timestamp, now) : now }; // 기준이 다른 시각을 주는 브라우저가 있다.
  drawHere();
  if (rec.state === 'recording' && rec.here.t >= rec.a.start - 1000) keep({ ...rec.here });
  notice();
}

function keep(p) {
  const last = rec.pts.at(-1);
  if (last) {
    if (p.t <= last.t) return;
    // 화면이 꺼져 있던 동안의 경로는 알 수 없으므로 직선으로 채우지 않고 구간을 나눈다.
    const silent = p.t - Math.max(last.t, rec.resumed); // 일시정지한 시간은 빼고 센다.
    if (rec.gap && silent > 30000) { rec.seg++; rec.lost += silent; rec.a.lost = rec.lost; store.put(rec.a).catch(() => {}); }
    else if (p.t - last.t < 10000 && core.haversine(last.lat, last.lon, p.lat, p.lon) < 3) return;
  }
  rec.gap = false;
  p.seg = rec.seg;
  rec.pts.push(p);
  store.addPoint(rec.a.id, p).then(() => { rec.writeError = ''; }, e => {
    if (!rec.writeError) say('unsaved');
    rec.writeError = e?.message || '저장 공간이 부족할 수 있습니다.';
    notice();
  });
  if (guide && p.acc < 30) {
    rec.off = core.offRoute(p.lat, p.lon, guide.points) > 60 ? rec.off + 1 : 0;
    if (rec.off === 4) say('off');
  }
}

async function start() {
  if (rec.state !== 'idle') return;
  const now = Date.now(), a = { id: crypto.randomUUID(), sport, name: core.defaultName(sport, now), start: now, end: null, lost: 0 };
  say(sport);
  navigator.storage?.persist?.().catch(() => {});
  try { await store.put(a); } catch (e) { return fail(new Error(`이 브라우저에서는 저장할 수 없습니다. 개인정보 보호 모드인지 확인하세요. (${e?.message})`)); }
  begin(a, []);
}

function begin(a, pts) {
  Object.assign(rec, { a, pts, state: 'recording', seg: pts.length ? pts.at(-1).seg + 1 : 0, lost: a.lost ?? 0, gap: false, resumed: 0, off: 0, sunWarned: false, writeError: '', stats: analyze(pts, a.sport), lastFix: Date.now() });
  rec.spokenKm = Math.floor(rec.stats.distance / 1000);
  follow = true;
  watch(); awake(); paint();
}

function pause() {
  if (rec.state === 'recording') rec.state = 'paused';
  else { rec.state = 'recording'; rec.seg++; rec.resumed = Date.now(); }
  paint();
}

async function stop() {
  const { a, pts } = rec;
  Object.assign(rec, { a: null, state: 'idle', pts: [], stats: null, gap: false });
  rec.lock?.release().catch(() => {});
  undim(); paint();
  await finish(a, pts);
}

async function finish(a, pts) {
  const an = analyze(pts, a.sport), before = await activities();
  if (!(an.distance > 0)) {
    await store.remove(a.id);
    return sheet('<h2>저장하지 않았습니다</h2><p>이동한 거리가 없습니다.</p>');
  }
  // 마지막 점까지 다시 저장해, 도중에 쓰기에 실패한 점이 있어도 남긴다.
  const saved = await store.points(a.id);
  const have = new Set(saved.map(p => p.t));
  Object.assign(a, { start: an.points[0].t, end: an.points.at(-1).t, summary: core.summarize(an) });
  await store.add(a, pts.filter(p => !have.has(p.t)));
  await tab('list');
  await open(a.id);
  const won = newMedals(before, await activities());
  if (won.length) medal(won);
}

/** 음성 안내 간격(km). 0이면 모든 음성을 끈다. */
const gap = () => +(setting('gap') ?? (setting('voice') === 'off' ? 0 : 1));
const say = (...keys) => { if (gap() && keys.length) sound.speak(keys).catch(console.error); };
function drawGap() {
  for (const e of document.querySelectorAll('[data-gaps]')) e.innerHTML = html`<span>음성 안내</span><div class="seg" role="group" aria-label="음성 안내 간격">${raw([0, 1, 3, 5].map(n => html`<button data-gap="${n}" aria-pressed="${n === gap()}">${n ? `${n}km` : '끔'}</button>`).join(''))}</div>`;
}
document.addEventListener('click', e => {
  const n = e.target.closest('[data-gap]')?.dataset.gap;
  if (n === undefined) return;
  setting('gap', n); drawGap(); say(`e${n}`);
});

let lastStats = 0;
function tick() {
  if (rec.state === 'idle') return;
  const now = Date.now();
  // ponytail: 매번 처음부터 계산한다. 하루를 넘는 기록에서 느리면 증분 계산으로 바꾼다.
  if (now - lastStats > 3000 + rec.pts.length / 4) {
    lastStats = now;
    rec.stats = analyze(rec.pts, rec.a.sport);
    if ($('dim').hidden) drawTrack();
    const n = Math.floor(rec.stats.distance / 1000);
    if (core.crossed(rec.spokenKm, n, gap())) say(...core.kmWords(n, rec.stats.moving));
    rec.spokenKm = Math.max(rec.spokenKm, n);
  }
  const sun = rec.a.sport === 'hike' && !rec.sunWarned && rec.here && core.sunTimes(rec.here.lat, rec.here.lon, now);
  if (sun && now > sun.set - 72e5 && now < sun.set) { rec.sunWarned = sun.set; say('sun', ...core.timeWords(Math.max(1, Math.round((sun.set - now) / 6e4))), 'left'); }
  awake(); live(); notice();
}
setInterval(tick, 1000);

document.addEventListener('visibilitychange', () => {
  if (document.hidden) { if (rec.state !== 'recording') return unwatch(); rec.gap = true; return; }
  // 돌아왔을 때 위치 받기가 멈춰 있는 일이 있어 다시 시작한다.
  if (rec.state !== 'idle' || !$('view-record').hidden) watch();
  if (rec.state !== 'idle') { rec.gap = true; rec.lastFix = Date.now(); awake(); tick(); }
});
addEventListener('beforeunload', e => { if (rec.state !== 'idle') e.preventDefault(); });

// ── 기록 화면

function paint() {
  const on = rec.state !== 'idle';
  $('idle').hidden = on; $('live').hidden = !on; $('tabs').hidden = on;
  $('b-pause').innerHTML = rec.state === 'paused' ? `${icon('play')}다시 시작` : `${icon('pause')}일시정지`;
  $('b-start').innerHTML = `${icon('play')}${SPORTS[sport].title} 시작`;
  $('sports').innerHTML = Object.entries(SPORTS).map(([k, s]) => html`<button data-sport="${k}" aria-pressed="${k === sport}">${raw(icon(k))}${s.title}</button>`).join('');
  lastStats = 0;
  live(); notice(); drawTrack(); setTimeout(() => map?.resize());
}

function live() {
  if (rec.state === 'idle') return;
  const s = rec.stats, sp = rec.a.sport, [v, unit] = pace(Math.max(0, rec.here?.spd ?? 0), sp), total = duration((Date.now() - rec.a.start) / 1000);
  $('stats').innerHTML = html`<div class="hero">${km(s.distance)}<i>km</i></div><div class="grid">${raw(stat('전체 시간', total) + stat('이동 시간', duration(s.moving)) + stat('현재 속도', v, unit)
    + stat('고도', rec.here?.ele == null ? '-' : Math.round(rec.here.ele), 'm') + stat('누적 상승', Math.round(s.gain), 'm') + stat('시작', clock(rec.a.start)))}</div>`;
  if (!$('dim').hidden) $('dim-stats').innerHTML = html`<div><b>${km(s.distance)}</b><small>km</small></div><div><b>${total}</b><small>${rec.state === 'paused' ? '일시정지 중' : '전체 시간'}</small></div>${raw(warnings().filter(w => w[1]).map(w => html`<div class="bad">${w[0]}</div>`).join(''))}`;
}

function warnings() {
  const w = [];
  if (rec.error === 'none') w.push(['이 브라우저는 위치를 지원하지 않습니다.', true]);
  if (rec.error === 'denied') w.push(['위치 권한이 꺼져 있습니다.', true, 'denied']);
  if (rec.state === 'idle') return w;
  if (rec.writeError) w.push([`저장하지 못하고 있습니다. ${rec.writeError}`, true]);
  const silent = Date.now() - rec.lastFix;
  if (rec.state === 'recording' && rec.error !== 'denied' && silent > 45000) w.push([`${Math.round(silent / 1000)}초 동안 위치를 받지 못했습니다. 하늘이 보이는 곳인지 확인하세요.`, true]);
  if (rec.off >= 4) w.push(['경로에서 벗어났습니다.', true]);
  if (rec.lost > 0) w.push([`화면이 꺼지거나 다른 앱을 쓰는 동안 ${duration(rec.lost / 1000)}이 기록되지 않았습니다.`]);
  if (!rec.lock && !document.hidden) w.push(['화면이 저절로 꺼질 수 있습니다. 설정 > 디스플레이 및 밝기 > 자동 잠금을 「안 함」으로 바꾸고 저전력 모드를 끄세요.']);
  if (rec.sunWarned && Date.now() < rec.sunWarned) w.push([`해가 ${clock(rec.sunWarned)}에 집니다.`]);
  return w;
}

let shown = '';
function notice() {
  let s = warnings().map(([t, bad, help]) => html`<div class="note ${bad ? 'bad' : ''}"><span>${t}</span> ${raw(help ? '<button data-help="denied">켜는 방법</button>' : '')}</div>`).join('');
  if (rec.state === 'idle' && iOS && !standalone) s += '<div class="note"><span>먼저 홈 화면에 추가하세요. 사파리에서 한 기록은 홈 화면 앱으로 옮겨지지 않습니다.</span> <button data-help="install">추가하는 방법</button></div>';
  if (rec.state === 'idle' && guide) s += html`<div class="note"><span>「${guide.name}」 경로를 따라갑니다.</span> <button data-help="unguide">그만 따라가기</button></div>`;
  if (s !== shown) $('notice').innerHTML = shown = s;
}

const HELP = {
  install: `<h2>홈 화면에 추가</h2><p>1. 사파리에서 이 페이지를 엽니다.</p><p>2. 공유 단추를 누릅니다. 보이지 않으면 주소창 옆 「…」을 먼저 누릅니다.</p><p>3. 「홈 화면에 추가」를 누르고 「웹 앱으로 열기」를 켠 채 추가합니다.</p><p>4. 홈 화면의 사이클라임 아이콘으로 엽니다.</p>`,
  denied: `<h2>위치 권한 켜기</h2><p>1. 아이폰 설정 > 개인정보 보호 및 보안 > 위치 서비스를 켭니다.</p><p>2. 같은 화면의 「Safari 웹 사이트」에서 「앱을 사용하는 동안」과 「정확한 위치」를 켭니다.</p><p>3. 앱을 완전히 닫았다가 다시 열고 위치를 허용합니다.</p><p class="sub">그래도 안 되면 홈 화면에서 앱을 다시 추가하기 전에 활동 화면에서 백업부터 하세요. 앱을 지우면 기록도 사라집니다.</p>`,
};

function safety() {
  const h = rec.here, num = h && core.pointNumber(h.lat, h.lon), sun = h && core.sunTimes(h.lat, h.lon, Date.now());
  sheet(h ? html`<h2>구조 요청 때 알려 줄 위치</h2>${raw(num ? html`<div class="plate">국가지점번호<b>${num}</b></div>` : '')}
    <div class="sub">위도, 경도</div><div class="num">${h.lat.toFixed(5)}, ${h.lon.toFixed(5)}</div>
    <p class="sub">오차 약 ${Math.round(h.acc)}m · ${clock(h.t)}에 측정</p><a class="call" href="tel:119">${raw(icon('phone'))}119에 전화하기</a>
    ${raw(sun ? html`<p>일출 ${clock(sun.rise)} · 일몰 ${clock(sun.set)}</p><p class="sub">산에서는 능선에 가려 일몰보다 일찍 어두워집니다.</p>` : '')}`
    : `<h2>위치를 찾는 중입니다</h2><p>하늘이 보이는 곳으로 이동해 주세요.</p><a class="call" href="tel:119">${icon('phone')}119에 전화하기</a>`);
}

function dim() { $('dim').hidden = false; $('map').hidden = true; live(); }
function undim() { if ($('dim').hidden) return; $('dim').hidden = true; $('map').hidden = false; map?.resize(); drawTrack(); }

// ── 음악

function musicMenu() {
  const d = sheet(html`<h2>음악과 음성 안내</h2><div class="gap" data-gaps></div><div id="songs"></div><p id="s-out" role="status"></p>
    <div class="menu"><button data-m="add">${raw(icon('plus'))}폰에 있는 음악 파일 넣기</button></div>
    <p class="sub">애플뮤직, 멜론 같은 앱의 음악은 그 앱에서 재생한 뒤 돌아오세요. 음성 안내는 음악을 멈추지 않고 겹쳐 나옵니다. 넣은 곡은 이 폰에만 저장하고 백업 파일에는 들어가지 않습니다.</p>`);
  drawGap(); drawMusic();
  d.querySelector('[data-m=add]').onclick = () => $('f-music').click();
}
$('f-music').onchange = async e => {
  const fs = [...e.target.files]; e.target.value = '';
  if (!fs.length) return;
  const say = t => { if ($('s-out')) $('s-out').textContent = t; };
  say(`${fs.length}곡을 저장하는 중입니다.`);
  navigator.storage?.persist?.().catch(() => {});
  const bad = await sound.addSongs(fs);
  say(bad.length ? `저장하지 못한 파일: ${bad.join(', ')}. 저장 공간을 확인하세요.` : `${fs.length}곡을 넣었습니다.`);
};
function drawMusic() {
  const p = sound.player, s = p.song, box = $('songs');
  $('b-music').classList.toggle('on', p.playing);
  $('now').innerHTML = html`<button class="t" data-p="menu" aria-label="음악과 음성 안내 열기">${raw(icon('music'))}<b>${s?.name ?? '음악과 음성 안내'}</b></button>` + (s ? html`<button data-p="toggle" aria-label="${p.playing ? '음악 멈춤' : '음악 재생'}">${raw(icon(p.playing ? 'pause' : 'play'))}</button><button data-p="next" aria-label="다음 곡">${raw(icon('fwd'))}</button>` : '');
  if (!box) return;
  box.innerHTML = s ? html`<div class="deck"><b>${s.name}</b><div><button data-p="prev" aria-label="이전 곡">${raw(icon('prev'))}</button><button class="go" data-p="toggle" aria-label="${p.playing ? '음악 멈춤' : '음악 재생'}">${raw(icon(p.playing ? 'pause' : 'play'))}</button><button data-p="next" aria-label="다음 곡">${raw(icon('fwd'))}</button></div></div>
    <label class="set">섞어 듣기<input type="checkbox" id="s-shuffle" ${raw(p.shuffle ? 'checked' : '')}></label>
    <ul class="songs">${raw(p.songs.map(x => html`<li><button data-song="${x.id}" aria-current="${x.id === p.id}">${x.name}</button><button data-del="${x.id}" aria-label="${x.name} 빼기">${raw(icon('close'))}</button></li>`).join(''))}</ul>` : '';
  if (s) $('s-shuffle').onchange = e => { setting('shuffle', e.target.checked ? 'on' : 'off'); sound.setShuffle(e.target.checked); };
  if (p.error) $('s-out').textContent = p.error;
}
sound.player.onchange = drawMusic;
document.addEventListener('click', e => {
  const b = e.target.closest('[data-p],[data-song],[data-del]')?.dataset;
  if (!b) return;
  if (b.p === 'menu') musicMenu();
  else if (b.p === 'toggle') sound.player.playing ? sound.pause() : sound.play();
  else if (b.p) sound.skip(b.p === 'next' ? 1 : -1);
  else if (b.song) sound.play(b.song);
  else sound.removeSong(b.del).catch(fail);
});

// ── 지도

let stylePromise;
/** 한국어 이름을 쓰고 등산로와 봉우리를 눈에 띄게 한 OpenFreeMap 지도. */
function mapStyle() {
  return stylePromise ??= fetch('https://tiles.openfreemap.org/styles/liberty').then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(s => {
    const name = ['coalesce', ['get', 'name:ko'], ['get', 'name']];
    for (const l of s.layers) if (l.layout?.['text-field'] && JSON.stringify(l.layout['text-field']).includes('name')) l.layout['text-field'] = name;
    const font = s.layers.find(l => l.layout?.['text-font'])?.layout['text-font'];
    const src = Object.keys(s.sources).find(k => s.sources[k].type === 'vector');
    s.layers.push(
      { id: 'cy-path', type: 'line', source: src, 'source-layer': 'transportation', minzoom: 12, filter: ['==', ['get', 'class'], 'path'], paint: { 'line-color': '#a8481a', 'line-width': 1.6, 'line-dasharray': [3, 1.5] } },
      { id: 'cy-peak', type: 'symbol', source: src, 'source-layer': 'mountain_peak', minzoom: 10, layout: { 'text-field': ['concat', '▲ ', name, ['case', ['has', 'ele'], ['concat', '\n', ['to-string', ['get', 'ele']], 'm'], '']], 'text-font': font, 'text-size': 13 }, paint: { 'text-color': '#5b2b0e', 'text-halo-color': '#fff', 'text-halo-width': 1.5 } });
    return s;
  }).catch(() => { stylePromise = null; return { version: 8, sources: {}, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#dfe6df' } }] }; });
}

const line = pts => ({ type: 'Feature', properties: {}, geometry: { type: 'MultiLineString', coordinates: segments(pts) } });
function segments(pts) {
  const step = Math.max(1, Math.floor(pts.length / 3000)), out = [];
  pts.forEach((p, i) => {
    const fresh = !i || p.seg !== pts[i - 1].seg;
    if (fresh) out.push([]);
    if (fresh || i % step === 0 || i === pts.length - 1) out.at(-1).push([p.lon, p.lat]);
  });
  return out.filter(s => s.length > 1);
}
function addLine(m, id, color, width) {
  m.addSource(id, { type: 'geojson', data: line([]) });
  m.addLayer({ id: `${id}-case`, type: 'line', source: id, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#fff', 'line-width': width + 3 } });
  m.addLayer({ id, type: 'line', source: id, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': color, 'line-width': width } });
}

/** 출처는 5초 보여 준 뒤 ⓘ 단추로 접는다. */
const foldCredit = id => setTimeout(() => document.querySelector(`#${id} .maplibregl-ctrl-attrib`)?.classList.remove('maplibregl-compact-show'), 5000);
let marker, mapReady = false;
async function initMap() {
  map = new maplibregl.Map({ container: 'map', style: await mapStyle(), center: [127.0, 37.55], zoom: 10, attributionControl: { compact: true }, dragRotate: false, pitchWithRotate: false });
  map.touchZoomRotate.disableRotation();
  map.on('dragstart', () => { follow = false; });
  map.on('load', () => { addLine(map, 'guide', '#1f6fd6', 5); addLine(map, 'track', '#f2571d', 6); mapReady = true; drawTrack(); drawHere();
    foldCredit('map'); });
  const el = document.createElement('div');
  el.style.cssText = 'width:24px;height:24px;border-radius:50%;background:#1f6fd6;border:4px solid #fff;box-shadow:0 1px 6px #0007,0 0 0 9px #1f6fd62e';
  marker = new maplibregl.Marker({ element: el });
}
function drawHere() {
  if (!rec.here || !marker || !$('dim').hidden) return;
  marker.setLngLat([rec.here.lon, rec.here.lat]).addTo(map);
  if (follow) map.easeTo({ center: [rec.here.lon, rec.here.lat], zoom: Math.max(map.getZoom(), 15), padding: { bottom: rec.state === 'idle' ? 240 : 340 }, duration: 600 });
}
function drawTrack() {
  if (!mapReady) return;
  map.getSource('track').setData(line(rec.pts));
  map.getSource('guide').setData(line(guide?.points ?? []));
}

function mapMenu() {
  const d = sheet(`<h2>지도</h2><div class="menu"><button data-a="save">${icon('save')}지금 보이는 지역 저장</button><button data-a="guide">${icon('path')}따라갈 GPX 고르기</button></div><p class="sub">산에 가기 전에 와이파이에서 산 전체가 보이게 맞추고 저장하세요. 통신이 없어도 지도가 보입니다.</p><p id="m-out" role="status"></p>`);
  d.querySelector('[data-a=guide]').onclick = () => { d.close(); $('f-guide').click(); };
  d.querySelector('[data-a=save]').onclick = async ({ currentTarget: b }) => {
    b.disabled = true;
    const say = t => { $('m-out') && ($('m-out').textContent = t); };
    try { say(await saveArea(say)); } catch (x) { say(`저장하지 못했습니다. ${x.message}`); }
    b.disabled = false;
  };
}

/** 보이는 지역이나 코스 둘레의 지도 조각을 미리 받는다. 보관은 sw.js가 한다. */
async function saveArea(say, course) {
  if (!navigator.serviceWorker?.controller) throw new Error('앱을 한 번 닫았다가 다시 열어 주세요.');
  const src = Object.values((await mapStyle()).sources).find(s => s.type === 'vector');
  if (!src) throw new Error('지도 서버에 연결하지 못했습니다. 통신을 확인하고 다시 눌러 주세요.');
  const tpl = src.tiles?.[0] ?? (await (await fetch(src.url)).json()).tiles[0], tiles = new Set();
  const x = (lon, z) => Math.floor((lon + 180) / 360 * 2 ** z), y = (lat, z) => Math.floor((1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * 2 ** z);
  const add = (w, s, e, n) => { for (let z = 6; z <= 14; z++) for (let i = x(w, z); i <= x(e, z); i++) for (let j = y(n, z); j <= y(s, z); j++) tiles.add(`${z}/${i}/${j}`); };
  if (course) for (const p of core.spread(course.pts, Math.ceil(course.m / 400) + 1)) add(p.lon - 0.008, p.lat - 0.006, p.lon + 0.008, p.lat + 0.006);
  else { const b = map.getBounds(); add(b.getWest(), b.getSouth(), b.getEast(), b.getNorth()); }
  if (tiles.size > (course ? 1500 : 500)) throw new Error('지역이 너무 넓습니다. 산 하나가 보일 만큼 확대해 주세요.');
  const urls = [...tiles].map(t => { const [z, i, j] = t.split('/'); return tpl.replace('{z}', z).replace('{x}', i).replace('{y}', j); }), all = urls.length;
  let n = 0, bad = 0;
  const work = async () => { for (let u; (u = urls.pop());) { await fetch(u).then(r => { if (!r.ok && r.status !== 204) bad++; return r.arrayBuffer(); }).catch(() => bad++); say(`${all}개 중 ${++n}개 받는 중`); } };
  await Promise.all([work(), work(), work(), work()]);
  if (bad) throw new Error(`${bad}개를 받지 못했습니다. 다시 눌러 주세요.`);
  return `저장했습니다. 지도 조각 ${n}개입니다.`;
}

// ── 추천 코스

const filter = { sport: '', area: '' };
const AREAS = ['서울·경기', '강원', '충청', '전라', '경상', '제주'];
const hours = h => { const m = h < 1 ? Math.max(10, Math.round(h * 6) * 10) : Math.round(h * 2) * 30; return m < 60 ? `${m}분` : `${Math.floor(m / 60)}시간${m % 60 ? ' 30분' : ''}`; };
const shortKm = m => (m / 1000).toFixed(m < 1e5 ? 1 : 0);
const away = c => rec.here && core.haversine(rec.here.lat, rec.here.lon, c.pts[0].lat, c.pts[0].lon);
/** 코스 고도로 그린 능선. 하늘은 등산 해돋이, 달리기 해넘이, 나머지는 낮이다. */
function courseRidge(c, H) {
  const p = c.pts[0], s = core.sunTimes(p.lat, p.lon, Date.now());
  return ridge({ start: { hike: s.rise, run: s.set, walk: s.rise + 13e6, ride: s.set - 13e6 }[c.sport] + core.courses().indexOf(c), summary: { prof: c.prof, lat: p.lat, lon: p.lon } }, H);
}

async function renderCourses() {
  closeDetail();
  const all = await activities(), got = Object.fromEntries(core.badges(all).map(b => [b.id, b])), v = $('view-course');
  const list = core.courses().filter(c => (!filter.sport || c.sport === filter.sport) && (!filter.area || c.area === filter.area));
  if (rec.here) list.sort((a, b) => away(a) - away(b));
  const done = core.courses().filter(c => got[`c-${c.id}`].earned).length;
  const card = c => { const b = got[`c-${c.id}`]; return html`<button class="item course" data-id="${c.id}">${raw(courseRidge(c, 104))}<span class="tag">${raw(icon(c.sport))}</span><img src="medals/c-${c.id}.webp" alt="" loading="lazy"><span class="in"><b>${c.name}</b><small>${c.from}${c.loop ? '에서 한 바퀴' : `에서 ${c.to}까지`}</small><span class="nums"><span>${shortKm(c.m)}km</span><span>상승 ${c.up}m</span><span>${hours(c.hours)}</span></span><small>${core.LEVELS[c.level]}${rec.here ? `, 출발점까지 ${shortKm(away(c))}km` : ''}${b.earned ? `, ${date(b.earned)} 완주` : ''}</small>${raw(!b.earned && b.progress > 0 ? html`<progress value="${b.progress}" aria-label="진행 정도"></progress>` : '')}</span></button>`; };
  v.innerHTML = html`<div class="head"><h1>추천 코스</h1><span class="sub">완주 ${done}/${core.courses().length}</span></div>
    <div class="chips" role="group" aria-label="종목">${raw(html`<button data-sport="" aria-pressed="${!filter.sport}">전체</button>` + Object.entries(SPORTS).map(([k, s]) => html`<button data-sport="${k}" aria-pressed="${filter.sport === k}">${s.title}</button>`).join(''))}</div>
    <div class="chips" role="group" aria-label="지역">${raw(['', ...AREAS].map(a => html`<button data-area="${a}" aria-pressed="${filter.area === a}">${a || '모든 지역'}</button>`).join(''))}</div>
    <p class="sub">${list.length}개${rec.here ? ', 내 위치에서 가까운 순' : ''}</p>${raw(list.map(card).join('') || '<p class="empty">이 지역에는 아직 이 종목의 코스가 없습니다. 다른 지역을 골라 보세요.</p>')}`;
}
let courseTop = 0;
$('view-course').addEventListener('click', e => {
  const b = e.target.closest('button'), v = $('view-course');
  if (b?.dataset.sport !== undefined) { filter.sport = b.dataset.sport; renderCourses().catch(fail); }
  else if (b?.dataset.area !== undefined) { filter.area = b.dataset.area; const x = b.parentNode.scrollLeft; renderCourses().then(() => { v.querySelectorAll('.chips')[1].scrollLeft = x; }, fail); }
  else if (b?.dataset.id) { courseTop = v.scrollTop; openCourse(b.dataset.id).catch(fail); }
});

async function openCourse(id) {
  closeDetail();
  const c = core.courses().find(x => x.id === id), all = await activities(), b = core.badges(all).find(x => x.id === `c-${id}`), v = $('view-course'), here = away(c), me = current = {};
  const p = c.pts[0], pct = Math.floor(b.progress * 100);
  v.innerHTML = html`<div class="top">${raw(courseRidge(c, 210))}<button class="round" data-b="back" aria-label="코스 목록으로">${raw(icon('back'))}</button></div>
    <h1>${c.name}</h1><p class="sub" style="margin-top:0">${c.area} ${SPORTS[c.sport].title}, ${c.from}${c.loop ? '에서 한 바퀴' : `에서 ${c.to}까지`}</p>
    <p>${c.text}</p>${raw(c.warn ? html`<p class="note">${c.warn}</p>` : '')}
    <div class="box" id="c-map"></div>
    <div class="row"><button class="primary" data-b="follow">${raw(icon('path'))}따라가기</button><button data-b="save">${raw(icon('save'))}지도 저장</button></div><p id="c-out" class="sub" role="status">${b.progress > 0 ? '초록 선은 이미 지나간 구간입니다.' : ''}</p>
    <h2>코스 정보</h2><div class="white"><div class="hero" style="font-size:64px;margin-bottom:16px">${shortKm(c.m)}<i>km</i></div><div class="grid">${raw(stat('누적 상승', c.up, 'm') + stat('예상 시간', hours(c.hours)) + stat('어려움', core.LEVELS[c.level]) + stat('최저 고도', c.lo, 'm') + stat('최고 고도', c.top, 'm') + (here ? stat('출발점까지', shortKm(here), 'km') : ''))}</div>
    <p class="sub">${c.loop || c.sport === 'ride' ? '' : '거리와 시간은 편도입니다. 돌아오는 길은 따로 잡으세요. '}예상 시간은 거리와 상승으로 계산했고 쉬는 시간은 빠져 있습니다. 어려움은 예상 시간으로 정하고, 바윗길은 한 단계 올렸습니다.</p></div>
    <a class="set white" href="https://maps.apple.com/?daddr=${p.lat.toFixed(5)},${p.lon.toFixed(5)}" target="_blank" rel="noopener">출발점까지 길 찾기${raw(icon('next'))}</a>
    <h2>고도</h2><div class="white">${raw(chart(c.prof, c.lo, c.top))}<p class="sub">지형 자료로 계산한 값이라 뾰족한 정상은 실제 높이보다 낮게 나옵니다.</p></div>
    <h2>완주 메달</h2><button class="soon" data-b="medal"><img class="${b.earned ? '' : 'dim'}" src="medals/${b.id}.webp" alt=""><span><b>${b.earned ? `${date(b.earned)} 완주` : pct ? `${pct}% 지났습니다` : '아직 가지 않은 길입니다'}</b><span class="sub">${b.earned ? '메달을 눌러 자세히 보세요.' : '코스의 90%를 지나면 받습니다. 여러 날에 나누어 가도 되고 방향은 상관없습니다.'}</span>${raw(b.earned ? '' : html`<progress value="${b.progress}" aria-label="진행 정도"></progress>`)}</span></button>
    <p class="sub">길은 OpenStreetMap 기여자의 자료이고 실제와 다를 수 있습니다. 공사, 산불조심기간, 날씨로 막힌 곳이 있는지 출발 전에 확인하세요.${c.sport === 'hike' ? ' 국립공원 통제와 예약은 국립공원공단 누리집에 나옵니다.' : ''}</p>`;
  v.scrollTop = 0;
  const on = (k, f) => { v.querySelector(`[data-b=${k}]`).onclick = f; };
  on('back', () => renderCourses().then(() => { v.scrollTop = courseTop; }, fail));
  on('medal', () => medal([b]).catch(fail));
  on('save', async ({ currentTarget: x }) => {
    x.disabled = true;
    const say = t => { if (current === me) $('c-out').textContent = t; };
    try { say(await saveArea(say, c)); } catch (e) { say(`저장하지 못했습니다. ${e.message}`); }
    x.disabled = false;
  });
  on('follow', () => (async () => {
    await setGuide({ name: c.name, points: c.pts });
    sport = c.sport; setting('sport', sport); paint();
    follow = false;
    await tab('record');
    const box = new maplibregl.LngLatBounds(); c.pts.forEach(q => box.extend([q.lon, q.lat]));
    map?.resize(); map?.fitBounds(box, { padding: { top: 90, left: 40, right: 40, bottom: 330 }, duration: 0 });
  })().catch(fail));
  const style = await mapStyle();
  if (current !== me) return;
  const box = new maplibregl.LngLatBounds(), seen = new Set(); c.pts.forEach(q => box.extend([q.lon, q.lat])); all.forEach(a => core.walked(c, a, seen));
  const m = me.map = new maplibregl.Map({ container: 'c-map', style, bounds: box, fitBoundsOptions: { padding: 36 }, attributionControl: { compact: true }, dragRotate: false });
  m.on('load', () => {
    addLine(m, 'guide', '#f2571d', 5); m.getSource('guide').setData(line(c.pts));
    // 이미 지나간 구간은 초록으로 덧그린다.
    addLine(m, 'done', '#129a6e', 5); m.getSource('done').setData(line(c.marks.map((q, i) => ({ ...q, i })).filter(q => seen.has(q.i)).reduce((o, q) => { o.push({ ...q, seg: o.length && o.at(-1).i === q.i - 1 ? o.at(-1).seg : q.i }); return o; }, [])));
    const dot = document.createElement('div'); dot.className = 'startdot'; dot.textContent = '출발';
    new maplibregl.Marker({ element: dot, anchor: 'bottom' }).setLngLat([p.lon, p.lat]).addTo(m);
    foldCredit('c-map');
  });
}

// ── 활동

let current = null;
function closeDetail() { current?.map?.remove(); current?.fly?.destroy(); current?.abort?.abort(); current = null; }

/** 출발 시각의 하늘. */
const SKIES = {
  dawn: ['#46518f', '#ffb48a', ['#d9a3a8', '#94809f', '#4f5c86', '#263f63']], day: ['#4fa9da', '#dff1f3', ['#a5c8cd', '#6ba39f', '#25705c', '#0f3d33']],
  dusk: ['#2b3a72', '#ff7d45', ['#b8687a', '#724a70', '#40345c', '#20203f']], night: ['#081530', '#2f4b74', ['#304c70', '#223c60', '#162a4a', '#0a1931']],
};
/** 그 기록의 실제 고도로 산 능선을 그린다. 뒤쪽 산은 같은 고도를 옮기고 부드럽게 한 것이다. */
function ridge(a, H) {
  const W = 375, p = a.summary.prof ?? [0, 0], n = p.length, t = a.start, sun = core.sunTimes(a.summary.lat, a.summary.lon, t), id = `r${t}${H}`;
  const when = !sun ? 'day' : Math.abs(t - sun.rise) < 45e5 ? 'dawn' : Math.abs(t - sun.set) < 45e5 ? 'dusk' : t > sun.rise && t < sun.set ? 'day' : 'night', [top, low, tone] = SKIES[when];
  const layer = (blur, shift, floor, base, tall) => {
    const mirror = i => { const k = ((i % (2 * n - 2)) + 2 * n - 2) % (2 * n - 2); return k < n ? k : 2 * n - 2 - k; };
    const q = p.map((_, i) => { let sum = 0; for (let k = -blur; k <= blur; k++) sum += p[mirror(i + shift + k)]; return sum / (2 * blur + 1); });
    const lo = Math.min(...q), span = Math.max(floor, Math.max(...q) - lo);
    return q.map((v, i) => `${(W * i / (n - 1)).toFixed(1)} ${(H * (base - tall * (v - lo) / span)).toFixed(1)}`).join('L');
  };
  const lines = [layer(4, 31, 12, 0.62, 0.34), layer(3, 17, 12, 0.74, 0.34), layer(1, 7, 20, 0.86, 0.36), layer(0, 0, 60, 0.92, 0.5)];
  const f = sun ? Math.min(0.94, Math.max(0.06, (t - sun.rise) / (sun.set - sun.rise))) : 0.7, x = W * (when === 'night' ? 0.78 : f), y = H * (when === 'day' ? 0.44 - 0.26 * Math.sin(f * Math.PI) : when === 'night' ? 0.24 : 0.42);
  const stars = when !== 'night' ? '' : Array.from({ length: 26 }, (_, i) => `<circle cx="${(i * 97 + t / 6e4) % W}" cy="${(i * 53 % 100) / 100 * H * 0.55}" r="${i % 3 ? 0.7 : 1.2}" fill="#fff"/>`).join('');
  return `<svg class="ridge" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><linearGradient id="${id}" x2="0" y2="1"><stop stop-color="${top}"/><stop offset=".8" stop-color="${low}"/></linearGradient><path fill="url(#${id})" d="M0 0H${W}V${H}H0Z"/>${stars}<circle cx="${x}" cy="${y}" r="${H * 0.2}" fill="#fff" opacity=".16"/><circle cx="${x}" cy="${y}" r="${H * 0.11}" fill="${when === 'night' ? '#f4f0dc' : when === 'day' ? '#fff8dc' : '#ffe2a8'}"/>${lines.map((d, i) => `<path fill="${tone[i]}" d="M0 ${H}L${d}L${W} ${H}Z"/>`).join('')}<path d="M${lines[3]}" fill="none" stroke="#ff7a3d" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>`;
}

/** 끝난 기록. 요약에 새로 생긴 항목이 없는 예전 기록은 처음 한 번만 다시 계산해 둔다. */
async function activities() {
  const all = (await store.list()).filter(a => a.end);
  for (const a of all) if (a.summary.ver !== COURSE_VER) { a.summary = core.summarize(analyze(await store.points(a.id), a.sport)); await store.put(a); }
  return all;
}

async function renderList() {
  closeDetail();
  const all = await activities(), months = {};
  for (const a of all) (months[`m${core.monthKey(a.start)}`] ??= []).push(a);
  const card = a => html`<button class="item" data-id="${a.id}">${raw(ridge(a, 118))}<span class="tag">${raw(icon(a.sport))}</span><span class="in"><b>${a.name}</b><small>${date(a.start)} ${clock(a.start)} ${SPORTS[a.sport].title}</small><span class="nums"><span>${km(a.summary.distance)}km</span><span>${duration(a.summary.moving)}</span><span>상승 ${Math.round(a.summary.gain)}m</span></span></span></button>`;
  $('view-list').innerHTML = html`<div class="head"><h1>활동</h1><button data-a="more">${raw(icon('import'))}가져오기·백업</button></div>${raw(all.length ? Object.values(months).map(m => html`<div class="month"><h2>${new Date(m[0].start).getFullYear()}년 ${new Date(m[0].start).getMonth() + 1}월</h2><span class="sub">${m.length}회 ${km(m.reduce((t, a) => t + a.summary.distance, 0))}km</span></div>${raw(m.map(card).join(''))}`).join('')
    : '<div class="empty"><img class="off" src="medals/first.webp" alt=""><h2>첫 기록을 만들어 보세요</h2><p>기록 화면에서 시작하거나 예전 운동의 GPX 파일을 가져오면 됩니다.</p></div>')}`;
}
$('view-list').addEventListener('click', e => {
  const id = e.target.closest('[data-id]')?.dataset.id;
  if (id) return open(id).catch(fail);
  if (e.target.closest('[data-a=more]')) {
    const d = sheet(`<h2>가져오기·백업</h2><div class="menu"><button data-a="gpx">${icon('import')}GPX 파일 가져오기</button><button data-a="backup">${icon('archive')}전체 기록 백업 파일 만들기</button><button data-a="restore">${icon('restore')}백업 파일에서 되살리기</button></div><p class="sub">기록은 이 폰에만 있습니다. 홈 화면에서 앱을 지우면 기록도 사라지므로 가끔 백업해 파일 앱에 저장하세요.</p><p id="m-out" role="status"></p>`);
    d.querySelector('[data-a=gpx]').onclick = () => { d.close(); $('f-gpx').click(); };
    d.querySelector('[data-a=restore]').onclick = () => { d.close(); $('f-backup').click(); };
    d.querySelector('[data-a=backup]').onclick = () => backup().catch(fail);
  }
});

async function open(id) {
  const a = (await store.list()).find(x => x.id === id);
  if (!a) return;
  closeDetail();
  const pts = await store.points(id), an = analyze(pts, a.sport), [avg, u1] = pace(an.avg, a.sport), [top, u2] = pace(an.max, a.sport), fast = Math.max(...an.splits.map(s => s.seconds > 0 ? s.meters / s.seconds : 0), 0.01), v = $('view-list');
  current = { a, an, pts };
  v.scrollTop = 0;
  v.innerHTML = html`<div class="top">${raw(ridge({ ...a, summary: core.summarize(an) }, 210))}<button class="round" data-b="back" aria-label="활동 목록으로">${raw(icon('back'))}</button><button class="round" data-b="edit" aria-label="편집">${raw(icon('edit'))}</button></div>
    <h1>${a.name}</h1><p class="sub" style="margin-top:0">${date(a.start)} ${clock(a.start)} ${SPORTS[a.sport].title}</p>
    <div class="box" id="d-map"></div>
    <div class="row"><button class="primary" data-b="video">${raw(icon('film'))}3D 영상</button><button data-b="gpx">${raw(icon('share'))}GPX 보내기</button></div>
    <h2>요약</h2><div class="white"><div class="hero" style="font-size:64px;margin-bottom:16px">${km(an.distance)}<i>km</i></div><div class="grid">${raw(stat('이동 시간', duration(an.moving)) + stat('전체 시간', duration(an.elapsed)) + stat('평균', avg, u1) + stat('최고', top, u2) + stat('최고 고도', Math.round(an.top), 'm') + stat('누적 상승', Math.round(an.gain), 'm') + stat('누적 하강', Math.round(an.loss), 'm') + stat('최저 고도', Math.round(an.ele.reduce((x, y) => Math.min(x, y))), 'm'))}</div></div>
    ${raw(a.lost ? html`<p class="note" style="margin-top:14px">화면이 꺼지거나 다른 앱을 쓰는 동안 ${duration(a.lost / 1000)}이 기록되지 않았습니다. 그동안의 거리는 빠져 있습니다.</p>` : '')}
    <h2>고도</h2><div class="white">${raw(chart(Array.from({ length: 201 }, (_, i) => core.at(an, an.distance * i / 200).ele), an.ele.reduce((a, b) => Math.min(a, b)), an.top))}</div>
    <h2>구간</h2><div class="white"><table>${raw(an.splits.map((s, i) => { const v = s.seconds > 0 ? s.meters / s.seconds : 0, [p, u] = pace(v, a.sport), f = v / fast; return html`<tr class="${f === 1 && an.splits.length > 1 ? 'fast' : ''}"><td>${s.meters >= 990 ? `${i + 1}km` : `${Math.round(s.meters)}m`}</td><td class="bar"><i style="width:${(f * 100).toFixed(0)}%"></i></td><td>${p}${u}</td><td>↑${Math.round(s.gain)}m</td></tr>`; }).join(''))}</table></div>`;
  v.querySelector('[data-b=back]').onclick = () => renderList().catch(fail);
  v.querySelector('[data-b=edit]').onclick = edit;
  v.querySelector('[data-b=video]').onclick = () => video().catch(fail);
  v.querySelector('[data-b=gpx]').onclick = () => share(new File([core.encodeGpx(a.name, a.sport, pts)], `${fileName(a.name)}.gpx`, { type: 'application/gpx+xml' })).catch(fail);
  const style = await mapStyle();
  if (current?.a !== a) return;
  const b = new maplibregl.LngLatBounds();
  an.points.forEach(p => b.extend([p.lon, p.lat]));
  const m = current.map = new maplibregl.Map({ container: 'd-map', style, bounds: b, fitBoundsOptions: { padding: 36, maxZoom: 16 }, attributionControl: { compact: true }, cooperativeGestures: false, dragRotate: false });
  m.on('load', () => { addLine(m, 'track', '#f2571d', 6); m.getSource('track').setData(line(an.points)); foldCredit('d-map'); });
}

function chart(v, lo, top) {
  const W = 600, H = 150, hi = Math.max(lo + 30, top), n = v.length - 1, P = v.map((e, i) => `${(W * i / n).toFixed(1)},${(H - 10 - (H - 40) * (e - lo) / (hi - lo)).toFixed(1)}`);
  return html`<svg class="chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="고도 ${Math.round(lo)}m에서 ${Math.round(top)}m"><polygon points="0,${H} ${P.join(' ')} ${W},${H}" fill="#8fb0b355"/><polyline points="${P.join(' ')}" fill="none" stroke="#f2571d" stroke-width="3" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg><p class="sub">최저 ${Math.round(lo)}m, 최고 ${Math.round(top)}m</p>`;
}

function edit() {
  const { a, an, pts } = current;
  const d = sheet(html`<h2>편집</h2><p><input type="text" id="e-name" aria-label="이름" value="${a.name}" maxlength="60"></p><p><select id="e-sport" aria-label="종목">${raw(Object.entries(SPORTS).map(([k, s]) => html`<option value="${k}" ${raw(k === a.sport ? 'selected' : '')}>${s.title}</option>`).join(''))}</select></p>
    <div class="menu"><button class="primary" data-b="save">저장</button><button data-b="follow">${raw(icon('path'))}이 경로 따라가기</button><button class="danger" data-b="del">${raw(icon('trash'))}삭제</button></div>`, '취소');
  d.querySelector('[data-b=save]').onclick = async () => {
    try {
      const s = $('e-sport').value, next = { ...a, name: $('e-name').value.trim() || a.name, sport: s, summary: core.summarize(s === a.sport ? an : analyze(pts, s)) };
      await store.put(next); d.close(); await open(a.id);
    } catch (e) { fail(e); }
  };
  d.querySelector('[data-b=follow]').onclick = () => setGuide({ name: a.name, points: an.points }).then(() => { d.close(); tab('record'); }, fail);
  d.querySelector('[data-b=del]').onclick = ({ currentTarget: b }) => {
    if (b.dataset.sure) return store.remove(a.id).then(() => { d.close(); return renderList(); }).catch(fail);
    b.dataset.sure = 1; b.textContent = '되돌릴 수 없습니다. 한 번 더 누르면 삭제합니다';
  };
}

const fileName = s => s.replace(/[\\/:*?"<>|]/g, '-').slice(0, 50) || 'cyclimb';
async function share(file) {
  if (navigator.canShare?.({ files: [file] })) return navigator.share({ files: [file] }).catch(e => { if (e.name !== 'AbortError') throw e; });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = file.name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

// ── 영상

const vopt = { shape: 'portrait', seconds: 30, photos: [], guessed: 0 };
async function video() {
  const { a, an } = current;
  if (an.distance < 200) return sheet('<h2>경로가 너무 짧습니다</h2><p>200m 이상 움직인 기록부터 영상을 만들 수 있습니다.</p>');
  const V = await import('./video.js'), v = $('view-list'), me = current;
  vopt.photos = []; vopt.guessed = 0;
  current.map?.remove(); current.map = null;
  v.scrollTop = 0;
  v.innerHTML = html`<div class="head" style="justify-content:flex-start"><button class="round" data-b="back" aria-label="기록으로">${raw(icon('back'))}</button><h1>3D 영상</h1></div>
    <div class="box" id="fly"></div><p id="v-out" class="sub" role="status"></p>
    <div class="row"><button data-b="play">미리 보기</button><button class="primary" data-b="make">영상 만들기</button></div><div id="v-done"></div>
    <h2>설정</h2><div class="seg" id="v-shape">${raw(Object.entries(V.SHAPES).map(([k, s]) => html`<button data-v="${k}">${s[0]}</button>`).join(''))}</div>
    <div class="seg" id="v-sec"><button data-v="20">20초</button><button data-v="30">30초</button><button data-v="60">60초</button></div>
    <button data-b="photo" class="full" style="background:#fff">${raw(icon('photo'))}운동 사진 넣기</button><p class="sub" id="v-photo">사진은 이 폰 안에서만 쓰입니다. 최대 8장입니다.</p>`;
  const q = b => v.querySelector(`[data-b=${b}]`), out = t => { if (current === me) $('v-out').textContent = t; };
  q('back').onclick = () => open(a.id).catch(fail);
  const build = async () => {
    current.fly?.destroy(); current.fly = null;
    $('v-done').innerHTML = '';
    for (const [id, val] of [['v-shape', vopt.shape], ['v-sec', String(vopt.seconds)]]) for (const b of $(id).children) b.setAttribute('aria-pressed', b.dataset.v === val);
    const [, w, h] = V.SHAPES[vopt.shape], box = $('fly');
    box.innerHTML = '<div></div>';
    const el = box.firstChild, width = Math.min(box.clientWidth, box.clientWidth * (h > w ? 0.72 : 1));
    el.style.cssText = `width:${width}px;aspect-ratio:${w}/${h}`;
    q('play').disabled = q('make').disabled = true;
    const { fly, ready } = V.createFlyover(el, an, a, vopt);
    me.fly = fly;
    fly.on('status', out);
    fly.on('state', s => { if (current === me) q('play').textContent = s === 'playing' ? '멈춤' : '미리 보기'; });
    await ready;
    if (me.fly !== fly || current !== me) return;
    q('play').disabled = q('make').disabled = false;
    out('');
  };
  const rebuild = () => build().catch(e => { if (current === me) { out(`만들 수 없습니다. ${e.message}`); console.error(e); } });
  $('v-shape').onclick = e => { const k = e.target.dataset.v; if (k && !me.abort) { vopt.shape = k; rebuild(); } };
  $('v-sec').onclick = e => { const k = e.target.dataset.v; if (k && !me.abort) { vopt.seconds = +k; rebuild(); } };
  q('photo').onclick = () => { if (!me.abort) $('f-photo').click(); };
  $('f-photo').onchange = async e => {
    const files = [...e.target.files]; e.target.value = '';
    if (!files.length || current !== me) return;
    try {
      Object.assign(vopt, await V.readPhotos(files, an));
      $('v-photo').textContent = `사진 ${vopt.photos.length}장을 넣습니다.${vopt.guessed ? ` ${vopt.guessed}장은 찍은 시각을 알 수 없어 경로에 고르게 나눴습니다.` : ''}`;
      rebuild();
    } catch (x) { fail(x); }
  };
  q('play').onclick = () => me.fly?.toggle();
  q('make').onclick = async () => {
    if (me.abort) return me.abort.abort();
    if (!window.VideoEncoder) return sheet('<h2>영상을 만들 수 없습니다</h2><p>이 브라우저는 영상 저장을 지원하지 않습니다. 아이폰은 iOS 16.4 이상이어야 합니다.</p>');
    me.abort = new AbortController();
    q('make').textContent = '취소'; q('play').disabled = true;
    const lock = await navigator.wakeLock?.request('screen').catch(() => null), t0 = Date.now();
    // 화면을 벗어나면 iOS가 그리기를 멈추므로, 끝난 뒤 이유를 알려 준다.
    let left = false;
    const onHide = () => { left ||= document.hidden; };
    document.addEventListener('visibilitychange', onHide);
    try {
      const r = await me.fly.exportVideo({ format: 'mp4', fps: 30, bitrate: 10e6, signal: me.abort.signal, onProgress: f => {
        const s = (Date.now() - t0) / 1000;
        out(`영상을 만드는 중 ${Math.round(f * 100)}%${f > 0.05 ? `, 약 ${duration(s / f - s)} 남음` : ''}. 이 화면을 켜 두세요.`);
      } });
      const file = new File([r.blob], `${fileName(a.name)}.mp4`, { type: 'video/mp4' });
      out(`${(file.size / 1e6).toFixed(0)}MB, ${duration((Date.now() - t0) / 1000)} 걸렸습니다.`);
      $('v-done').innerHTML = '<div class="row"><button class="primary big">사진에 저장·보내기</button></div>';
      $('v-done').querySelector('button').onclick = () => share(file).catch(fail);
      me.result = file;
    } catch (e) {
      if (e.name === 'AbortError') out('만들기를 멈췄습니다.');
      else { console.error(e); out(left ? '화면을 벗어나 영상을 끝내지 못했습니다. 다시 만들어 주세요.' : `영상을 만들지 못했습니다. ${e.message}`); }
    } finally {
      document.removeEventListener('visibilitychange', onHide);
      lock?.release().catch(() => {});
      me.abort = null;
      if (current === me && q('make')) { q('make').textContent = '영상 만들기'; q('play').disabled = false; }
    }
  };
  await rebuild();
}

// ── 가져오기와 백업

async function importGpx(files) {
  const before = await activities(), known = new Set(before.map(a => a.start));
  let ok = 0, dup = 0;
  const bad = [];
  for (const f of files) {
    try {
      const g = core.parseGpx(await f.text());
      if (!g.hasTime) throw new Error('시간 정보가 없습니다. 따라가기 경로로는 쓸 수 있습니다.');
      const s = g.sport ?? sport, an = analyze(g.points, s);
      if (!(an.distance > 0)) throw new Error('이동한 거리가 없습니다.');
      const start = an.points[0].t;
      if (known.has(start)) { dup++; continue; }
      await store.add({ id: crypto.randomUUID(), sport: s, name: (g.name || core.defaultName(s, start)).slice(0, 60), start, end: an.points.at(-1).t, summary: core.summarize(an) }, g.points);
      known.add(start); ok++;
    } catch (e) { bad.push(`${f.name}: ${e.message}`); }
  }
  await tab('list');
  const won = newMedals(before, await activities());
  const d = sheet(html`<h2>가져오기 결과</h2><p>${ok}개를 가져왔습니다.${dup ? ` ${dup}개는 이미 있습니다.` : ''}</p>${raw(bad.map(b => html`<p class="note bad">${b}</p>`).join(''))}${raw(won.length ? html`<div class="got">${raw(won.slice(0, 4).map(b => html`<img src="medals/${b.id}.webp" alt="">`).join(''))}</div><div class="menu"><button class="primary" data-a="won">새 메달 ${won.length}개 보기</button></div>` : '')}<p class="sub">종목이 다르면 기록을 열어 편집에서 바꾸세요.</p>`);
  if (won.length) d.querySelector('[data-a=won]').onclick = () => { d.close(); medal(won); };
}

async function setGuide(g) { guide = g; rec.off = 0; await store.set('guide', g); drawTrack(); notice(); }

async function backup() {
  const out = [];
  for (const a of (await store.list()).filter(a => a.end)) out.push({ ...a, points: (await store.points(a.id)).map(p => [p.t, p.lat, p.lon, p.ele, p.acc, p.spd, p.seg]) });
  const file = new File([JSON.stringify({ app: 'cyclimb', version: 1, activities: out })], `사이클라임-백업-${new Date().toISOString().slice(0, 10)}.json`, { type: 'application/json' });
  // 파일을 만드는 동안 단추를 누른 효력이 사라지므로, 한 번 더 누르게 한다.
  const d = sheet(html`<h2>백업 파일</h2><p>기록 ${out.length}개, ${(file.size / 1e6).toFixed(1)}MB입니다.</p><div class="menu"><button class="primary">파일 앱에 저장·보내기</button></div>`);
  d.querySelector('.primary').onclick = () => share(file).catch(fail);
}

async function restore(file) {
  const d = JSON.parse(await file.text());
  if (d?.app !== 'cyclimb' || !Array.isArray(d.activities)) throw new Error('사이클라임 백업 파일이 아닙니다.');
  const known = new Set((await store.list()).map(a => a.id));
  let n = 0;
  for (const { points, ...a } of d.activities) {
    if (known.has(a.id) || !SPORTS[a.sport] || !Array.isArray(points)) continue;
    const pts = points.map(([t, lat, lon, ele, acc, spd, seg]) => ({ t: +t, lat: +lat, lon: +lon, ele: ele == null ? null : +ele, acc: +acc, spd: +spd, seg: +seg })), an = analyze(pts, a.sport);
    if (!(an.distance > 0)) continue;
    await store.add({ id: String(a.id), sport: a.sport, name: String(a.name).slice(0, 60), start: an.points[0].t, end: an.points.at(-1).t, lost: +a.lost || 0, summary: core.summarize(an) }, pts);
    n++;
  }
  await renderList();
  sheet(html`<h2>되살리기 결과</h2><p>기록 ${n}개를 되살렸습니다. 이미 있는 기록은 그대로 두었습니다.</p>`);
}

const pick = (id, f) => { $(id).onchange = e => { const files = [...e.target.files]; e.target.value = ''; if (files.length) f(files).catch(fail); }; };
pick('f-gpx', importGpx);
pick('f-backup', ([f]) => restore(f));
pick('f-guide', async ([f]) => { const g = core.parseGpx(await f.text()); await setGuide({ name: g.name || f.name, points: g.points }); follow = false; const b = new maplibregl.LngLatBounds(); g.points.forEach(p => b.extend([p.lon, p.lat])); map?.fitBounds(b, { padding: 60 }); });

// ── 메달

const newMedals = (before, after) => { const had = new Set(core.badges(before).filter(b => b.earned).map(b => b.id)); return core.badges(after).filter(b => b.earned && !had.has(b.id)); };

/** 뒷면에 새길 것. 코스 메달에는 실제 경로를 넣는다. */
function back(b) {
  const when = b.earned ? date(b.earned) : '아직 받지 않음', c = b.id.startsWith('c-') && core.courses().find(x => `c-${x.id}` === b.id);
  if (!c) return { engraved: [[b.title, -14, 26], [when, 20, 19]] };
  const k = Math.cos(c.pts[0].lat * Math.PI / 180), xs = c.pts.map(p => p.lon * k), ys = c.pts.map(p => p.lat), lo = Math.min(...xs), hi = Math.max(...xs), dn = Math.min(...ys), up = Math.max(...ys), s = Math.min(104 / (hi - lo), 46 / (up - dn));
  return { engraved: [[c.label, -46, 22], [`${shortKm(c.m)}km`, 35, 16], [when, 52, 13]], route: c.pts.map((_, i) => [(xs[i] - (lo + hi) / 2) * s, ((dn + up) / 2 - ys[i]) * s - 5]) };
}

/** 메달을 전체 화면에서 3D로 보여 준다. 여러 개면 차례로 넘긴다. */
async function medal(list, i = 0) {
  const b = list[i], d = $('medal'), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  d.innerHTML = html`<button class="round" data-m="close" aria-label="닫기">${raw(icon('close'))}</button><canvas class="${b.earned ? '' : 'off'}" role="img" aria-label="${b.title} 메달"></canvas><h2>${b.title}</h2><p>${b.detail}</p>
    ${raw(b.earned ? html`<p>${date(b.earned)} 달성</p>` : html`<p>${Math.floor(b.progress * 100)}% 진행<progress value="${b.progress}" aria-label="진행 정도"></progress></p>`)}
    <div class="row"><button data-m="flip">뒤집기</button>${raw(b.earned ? '<button data-m="share">보내기</button>' : '')}${raw(i < list.length - 1 ? html`<button class="primary" data-m="next">다음 ${i + 1}/${list.length}</button>` : '')}</div>`;
  if (!d.open) d.showModal();
  const on = (k, f) => { const e = d.querySelector(`[data-m=${k}]`); if (e) e.onclick = f; }, canvas = d.querySelector('canvas');
  let m;
  const end = () => { m?.destroy(); m = null; };
  d.onclose = () => { if (d.open) return; end(); d.innerHTML = ''; }; // 닫자마자 다른 메달을 열면 닫힘 알림이 늦게 온다.
  on('close', () => d.close());
  on('next', () => { end(); medal(list, i + 1); });
  on('flip', () => m?.flip());
  on('share', () => m && canvas.toBlob(x => share(new File([x], `${fileName(b.title)}.png`, { type: 'image/png' })).catch(fail)));
  try {
    m = await (await import('./medal.js')).showMedal(canvas, b.id, { spin: !still, ...back(b) });
    if (!canvas.isConnected) end();
  } catch (e) { console.error(e); if (canvas.isConnected) canvas.outerHTML = html`<img class="flat ${b.earned ? '' : 'off'}" src="medals/${b.id}.webp" alt="${b.title} 메달">`; }
}

// ── 통계

async function renderStats() {
  const all = await activities(), now = new Date(), thisWeek = core.weekStart(Date.now());
  const total = from => { const s = all.filter(a => a.start >= from).map(a => a.summary), add = k => s.reduce((t, x) => t + x[k], 0); return { n: s.length, d: km(add('distance')), t: duration(add('moving')), g: Math.round(add('gain')) }; };
  const month = total(new Date(now.getFullYear(), now.getMonth(), 1).getTime()), year = total(new Date(now.getFullYear(), 0, 1).getTime());
  const weeks = Array.from({ length: 12 }, () => 0);
  for (const a of all) { const i = 11 - Math.round((thisWeek - core.weekStart(a.start)) / 6048e5); if (i >= 0 && i < 12) weeks[i] += a.summary.distance / 1000; }
  const most = Math.max(...weeks, 1), bs = core.badges(all), got = bs.filter(b => b.earned).length, soon = bs.filter(b => !b.earned && b.progress > 0).sort((a, b) => b.progress - a.progress)[0];
  const img = b => html`<img src="medals/${b.id}.webp" alt="" loading="lazy">`;
  $('view-stats').innerHTML = html`<div class="now"><h1>${now.getMonth() + 1}월에 움직인 거리</h1><div class="hero">${month.d}<i>km</i></div><div class="grid">${raw(stat('기록', month.n, '회') + stat('이동 시간', month.t) + stat('누적 상승', month.g, 'm'))}</div></div>
    <h2>최근 12주</h2><div class="white"><div class="bars" role="img" aria-label="주별 거리 ${weeks.map(w => w.toFixed(1)).join(', ')}km">${raw(weeks.map(w => `<i style="height:${w / most * 100}%"></i>`).join(''))}</div><p class="sub">이번 주 ${weeks[11].toFixed(1)}km, 가장 많은 주 ${Math.max(...weeks).toFixed(1)}km</p></div>
    <h2>${now.getFullYear()}년</h2><div class="white"><div class="grid">${raw(stat('거리', year.d, 'km') + stat('이동 시간', year.t) + stat('누적 상승', year.g, 'm'))}</div></div>
    <h2>메달 ${got}/${bs.length}</h2>${raw(soon ? html`<button class="soon" data-medal="${soon.id}">${raw(img(soon))}<span><span class="sub">곧 받을 메달</span><b>${soon.title}</b>${soon.detail}<progress value="${soon.progress}" aria-label="진행 정도"></progress></span></button>` : '')}
    ${raw([...new Set(bs.map(b => b.group))].map(g => { const m = bs.filter(b => b.group === g); return html`<details open><summary>${g}<span>${m.filter(b => b.earned).length}/${m.length}</span></summary><div class="medals">${raw(m.map(b => html`<button class="${b.earned ? '' : 'off'}" data-medal="${b.id}">${raw(img(b))}${b.title}${raw(b.earned ? html`<small>${date(b.earned)}</small>` : html`<small>${b.detail}</small>${raw(b.progress > 0 ? html`<progress value="${b.progress}" aria-label="진행 정도"></progress>` : '')}`)}</button>`).join(''))}</div></details>`; }).join(''))}
    <h2>설정</h2><div class="white"><div class="gap" data-gaps></div><p class="sub">「끔」을 고르면 경로 이탈과 일몰 안내도 나오지 않습니다. 아이폰이 무음 모드이면 안내가 들리지 않을 수 있습니다.</p></div>
    <p class="sub">지도: OpenFreeMap, OpenMapTiles, OpenStreetMap 기여자. 추천 코스: <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener" style="color:inherit">OpenStreetMap 기여자</a>(ODbL 1.0), 경로 계산 BRouter, 고도 Terrain Tiles. 위성사진: <a href="https://cloudless.eox.at" target="_blank" rel="noopener" style="color:inherit">EOxCloudless</a> by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2025), CC BY-NC-SA 4.0. 위성사진이 들어간 영상은 비상업 용도로만 쓸 수 있습니다. <a href="vendor/LICENSES.txt" style="color:inherit">쓰인 프로그램과 라이선스</a></p>`;
  drawGap();
  $('view-stats').onclick = e => { const id = e.target.closest('[data-medal]')?.dataset.medal; if (id) medal([bs.find(b => b.id === id)]).catch(fail); };
}

// ── 시작

async function tab(name) {
  for (const t of ['record', 'course', 'list', 'stats']) $(`view-${t}`).hidden = t !== name;
  for (const b of $('tabs').children) if (b.dataset.tab === name) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  if (name !== 'list') closeDetail();
  if (name === 'record') { watch(); setTimeout(() => map?.resize()); } else if (rec.state === 'idle') unwatch();
  if (name === 'course') await renderCourses();
  if (name === 'list') await renderList();
  if (name === 'stats') await renderStats();
}
$('tabs').onclick = e => { const t = e.target.closest('[data-tab]')?.dataset.tab; if (t) tab(t).then(() => { $(`view-${t}`).scrollTop = 0; }, fail); };
$('sports').onclick = e => { const s = e.target.closest('[data-sport]')?.dataset.sport; if (s) { sport = s; setting('sport', s); paint(); } };
$('notice').onclick = e => { const h = e.target.dataset.help; if (h === 'unguide') setGuide(null).catch(fail); else if (h) sheet(HELP[h]); };
$('b-start').onclick = () => start().catch(fail);
$('b-pause').onclick = pause;
$('b-stop').onclick = () => {
  const d = sheet('<h2>기록을 끝낼까요?</h2><div class="menu"><button class="stop">끝내고 저장</button></div>', '계속 기록');
  d.querySelector('.stop').onclick = () => { d.close(); stop().catch(fail); };
};
$('b-safety').onclick = safety;
$('b-map').onclick = mapMenu;
$('b-music').onclick = musicMenu;
$('b-locate').onclick = () => { follow = true; if (!rec.here) watch(); drawHere(); };
$('b-dim').onclick = dim;
// 아이폰은 화면이 꺼지면 웹페이지의 GPS를 끈다(WebKit GeolocationController). 그래서 무료 앱의 기록을 받아 쓴다.
$('b-off').onclick = () => {
  const d = sheet(`<h2>화면을 끄고 기록하기</h2><p>아이폰은 화면이 꺼지면 웹앱의 GPS를 끕니다. 무료 앱 OpenHikes로 기록하고 결과를 여기로 가져오세요.</p>
    <a class="btn" href="https://apps.apple.com/kr/app/openhikes/id6787467479" target="_blank" rel="noopener">1. OpenHikes 받기</a>
    <p>2. OpenHikes에서 기록을 시작하고 화면을 끕니다.</p><p>3. 끝나면 기록을 GPX로 내보내 「파일에 저장」합니다.</p>
    <p>4. 아래 단추로 그 파일을 고르면 통계, 배지, 3D 영상에 쓰입니다.</p><div class="menu"><button data-a="gpx">${icon('import')}GPX 파일 가져오기</button></div>`);
  d.querySelector('[data-a=gpx]').onclick = () => { d.close(); $('f-gpx').click(); };
};
let hold;
$('b-undim').onpointerdown = e => { e.currentTarget.classList.add('hold'); hold = setTimeout(undim, 1200); };
for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) $('b-undim').addEventListener(ev, e => { e.currentTarget.classList.remove('hold'); clearTimeout(hold); });
$('b-undim').oncontextmenu = e => e.preventDefault();

for (const [id, k, t] of [['b-safety', 'sos', '안전'], ['b-locate', 'locate', ''], ['b-map', 'map', ''], ['b-music', 'music', ''], ['b-dim', 'lock', '화면 잠금'], ['b-stop', 'stop', '끝내기']]) $(id).innerHTML = icon(k) + t;
for (const b of $('tabs').children) b.innerHTML = icon({ record: 'rec', course: 'path', list: 'list', stats: 'stats' }[b.dataset.tab]) + b.textContent;

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(console.error);
drawGap();
paint();
watch();
sound.loadSongs(setting('shuffle') === 'on').catch(console.error);
store.get('guide').then(g => { guide = g ?? null; drawTrack(); notice(); }, () => {});
initMap().catch(console.error);
// 갑자기 닫힌 기록이 있으면 버리지 않고 물어본다.
store.list().then(async all => {
  const a = all.find(x => !x.end);
  if (!a) return;
  const pts = await store.points(a.id);
  const d = sheet(html`<h2>끝나지 않은 기록이 있습니다</h2><p>${date(a.start)} ${clock(a.start)}에 시작한 ${SPORTS[a.sport].title} 기록입니다. 위치 ${pts.length}개가 남아 있습니다.</p><div class="menu"><button class="primary" data-b="go">이어서 기록</button><button data-b="end">여기까지 저장</button></div>`, '나중에');
  d.querySelector('[data-b=go]').onclick = () => { d.close(); begin(a, pts); };
  d.querySelector('[data-b=end]').onclick = () => { d.close(); finish(a, pts).catch(fail); };
}).catch(fail);
