// 계산만 하는 코드. 화면이나 저장소를 쓰지 않으므로 Node에서 그대로 검사한다(web-test/core.test.mjs).
import { COURSES, COURSE_VER } from './courses.js';
// 점: { t(ms), lat, lon, ele|null, acc, spd, seg }. seg가 다르면 거리를 더하지 않는다.

export const SPORTS = {
  hike: { title: '등산', max: 8, rest: 0.25, avg: 3 },
  ride: { title: '자전거', max: 30, rest: 0.8, avg: 14 },
  run: { title: '달리기', max: 12, rest: 0.25, avg: 6.5 },
  walk: { title: '걷기', max: 8, rest: 0.25, avg: 3 },
};
const R = Math.PI / 180;

export function haversine(aLat, aLon, bLat, bLon) {
  const h = Math.sin((bLat - aLat) * R / 2) ** 2 + Math.cos(aLat * R) * Math.cos(bLat * R) * Math.sin((bLon - aLon) * R / 2) ** 2;
  return 2 * 6371008.8 * Math.asin(Math.min(1, Math.sqrt(h)));
}

function clean(raw, sport) {
  const out = [];
  let rejected = 0, breaks = 0, lastSeg = 0;
  for (const p of raw) {
    if (!(p.acc >= 0 && p.acc <= 50)) continue;
    const last = out.at(-1);
    if (last) {
      const dt = (p.t - last.t) / 1000;
      if (dt <= 0) continue;
      if (p.seg === lastSeg && haversine(last.lat, last.lon, p.lat, p.lon) / dt > SPORTS[sport].max) {
        // 처음 잡힌 점이 틀렸을 때 나머지를 모두 버리지 않도록, 연속 6번째에는 새 구간으로 받아들인다.
        if (++rejected <= 5) continue;
        breaks++;
      }
    }
    rejected = 0;
    lastSeg = p.seg;
    out.push({ ...p, seg: p.seg + breaks });
  }
  return out;
}

function smooth(points) {
  let known = points.find(p => p.ele != null)?.ele ?? 0;
  const v = points.map(p => (known = p.ele ?? known));
  return v.map((_, i) => {
    const w = v.slice(Math.max(0, i - 2), i + 3).sort((a, b) => a - b);
    return w[w.length >> 1];
  });
}

/** 원본은 바꾸지 않는다. 계산법을 고치면 옛 기록도 다시 계산된다. */
export function analyze(raw, sport) {
  const points = clean(raw, sport), n = points.length, ele = smooth(points);
  const cum = new Array(n).fill(0), moved = new Array(n).fill(0), climbed = new Array(n).fill(0);
  let total = 0, moving = 0, gain = 0, loss = 0, max = 0, anchor = 0;
  for (let i = 1; i < n; i++) {
    const a = points[anchor], b = points[i];
    if (a.seg !== b.seg) anchor = i;
    else {
      // 서 있을 때 GPS가 흔들려 거리가 늘지 않도록 5m 이상 움직였을 때만 더한다.
      const d = haversine(a.lat, a.lon, b.lat, b.lon), dt = (b.t - a.t) / 1000;
      if (d >= 5) {
        total += d;
        if (dt > 0 && d / dt >= SPORTS[sport].rest) moving += dt;
        anchor = i;
      }
    }
    cum[i] = total; moved[i] = moving;
  }
  for (let i = 0, ref = ele[0]; i < n; i++) {
    const d = ele[i] - ref;
    if (d >= 5) { gain += d; ref = ele[i]; } else if (d <= -5) { loss -= d; ref = ele[i]; }
    climbed[i] = gain;
  }
  // 최고 속도는 10초 이상 구간의 평균으로 본다.
  for (let i = 0, j = 0; i < n; i++) {
    while (j < i && points[i].t - points[j + 1].t >= 10000) j++;
    const dt = (points[i].t - points[j].t) / 1000;
    if (dt >= 10 && dt < 30 && points[i].seg === points[j].seg) max = Math.max(max, (cum[i] - cum[j]) / dt);
  }
  const splits = [];
  for (let i = 0, start = 0, km = 1; i < n; i++) {
    if (cum[i] >= km * 1000 || (i === n - 1 && cum[i] - cum[start] > 50)) {
      splits.push({ meters: cum[i] - cum[start], seconds: moved[i] - moved[start], gain: climbed[i] - climbed[start] });
      start = i; km = Math.floor(cum[i] / 1000) + 1;
    }
  }
  return {
    points, cum, ele, splits, moving, gain, loss, max, distance: total,
    elapsed: n ? (points[n - 1].t - points[0].t) / 1000 : 0,
    avg: moving > 0 ? total / moving : 0, top: n ? ele.reduce((a, b) => Math.max(a, b)) : 0,
  };
}

/** 누적 거리 m인 곳의 위치. */
export function at(an, m) {
  const { points: p, cum, ele } = an;
  let lo = 0, hi = p.length - 1;
  while (lo < hi) { const k = (lo + hi) >> 1; if (cum[k] < m) lo = k + 1; else hi = k; }
  const b = Math.max(1, lo), a = b - 1, span = cum[b] - cum[a];
  const f = span > 0 ? Math.min(1, Math.max(0, (m - cum[a]) / span)) : 1, mix = (x, y) => x + (y - x) * f;
  return { lat: mix(p[a].lat, p[b].lat), lon: mix(p[a].lon, p[b].lon), ele: mix(ele[a], ele[b]), t: mix(p[a].t, p[b].t) };
}

export function summarize(an) {
  const f = an.points[0];
  // 목록에 그릴 고도 모양 48점.
  const prof = Array.from({ length: 48 }, (_, i) => Math.round(at(an, an.distance * i / 47).ele));
  return { distance: an.distance, moving: an.moving, elapsed: an.elapsed, gain: an.gain, top: an.top, max: an.max, lat: f.lat, lon: f.lon, prof, hits: courseHits(an.points), ver: COURSE_VER };
}

export function defaultName(sport, ms) {
  const h = new Date(ms).getHours();
  return `${h < 5 ? '새벽' : h < 11 ? '아침' : h < 17 ? '낮' : h < 21 ? '저녁' : '밤'} ${SPORTS[sport].title}`;
}

// ── 안전

/** 국가지점번호. 국내 좌표계 EPSG:5179(GRS80, 중부 127.5도) 기준. 국외면 null. */
export function pointNumber(lat, lon) {
  const a = 6378137, f = 1 / 298.257222101, k0 = 0.9996, e2 = f * (2 - f), ep2 = e2 / (1 - e2);
  const arc = p => a * ((1 - e2 / 4 - 3 * e2 ** 2 / 64 - 5 * e2 ** 3 / 256) * p - (3 * e2 / 8 + 3 * e2 ** 2 / 32 + 45 * e2 ** 3 / 1024) * Math.sin(2 * p)
    + (15 * e2 ** 2 / 256 + 45 * e2 ** 3 / 1024) * Math.sin(4 * p) - 35 * e2 ** 3 / 3072 * Math.sin(6 * p));
  const p = lat * R, n = a / Math.sqrt(1 - e2 * Math.sin(p) ** 2), t = Math.tan(p) ** 2, c = ep2 * Math.cos(p) ** 2, q = (lon - 127.5) * R * Math.cos(p);
  const x = 1e6 + k0 * n * (q + (1 - t + c) * q ** 3 / 6 + (5 - 18 * t + t * t + 72 * c - 58 * ep2) * q ** 5 / 120);
  const y = 2e6 + k0 * (arc(p) - arc(38 * R) + n * Math.tan(p) * (q * q / 2 + (5 - t + 9 * c + 4 * c * c) * q ** 4 / 24 + (61 - 58 * t + t * t + 600 * c - 330 * ep2) * q ** 6 / 720));
  const L = '가나다라마바사아', col = L[Math.floor((x - 7e5) / 1e5)], row = L[Math.floor((y - 13e5) / 1e5)];
  if (!col || !row) return null;
  const four = v => String(Math.floor((v % 1e5) / 10)).padStart(4, '0');
  return `${col}${row} ${four(x)} ${four(y)}`;
}

/** 일출·일몰(ms). 오차는 몇 분이다. */
export function sunTimes(lat, lon, ms) {
  const days = Math.floor((ms / 1000 + lon * 240) / 86400), n = days - 10957 + 0.5 - lon / 360;
  const m = (357.5291 + 0.98560028 * n) % 360, c = 1.9148 * Math.sin(m * R) + 0.02 * Math.sin(2 * m * R) + 0.0003 * Math.sin(3 * m * R);
  const l = (m + c + 282.9372) % 360;
  const noon = 10957 * 86400 + 43200 + (n - 0.5 + 0.0053 * Math.sin(m * R) - 0.0069 * Math.sin(2 * l * R)) * 86400;
  const dec = Math.asin(Math.sin(l * R) * Math.sin(23.44 * R));
  const cosH = (Math.sin(-0.833 * R) - Math.sin(lat * R) * Math.sin(dec)) / (Math.cos(lat * R) * Math.cos(dec));
  if (Math.abs(cosH) > 1) return null;
  const half = Math.acos(cosH) / R / 360 * 86400;
  return { rise: (noon - half) * 1000, set: (noon + half) * 1000 };
}

/** 따라가는 경로에서 떨어진 거리(m). */
export function offRoute(lat, lon, route) {
  const ky = 111320, kx = ky * Math.cos(lat * R), pts = route.map(p => [(p.lon - lon) * kx, (p.lat - lat) * ky]);
  let best = pts.length ? Math.hypot(...pts[0]) : Infinity;
  for (let i = 1; i < pts.length; i++) {
    const [px, py] = pts[i - 1], dx = pts[i][0] - px, dy = pts[i][1] - py, len = dx * dx + dy * dy;
    const t = len > 0 ? Math.min(1, Math.max(0, -(px * dx + py * dy) / len)) : 0;
    best = Math.min(best, Math.hypot(px + t * dx, py + t * dy));
  }
  return best;
}

// ── 추천 코스

/** 부호화한 경로를 점으로 푼다. */
export function decode(s) {
  const out = [];
  for (let i = 0, v = [0, 0]; i < s.length;) {
    for (const k of [0, 1]) { let r = 0, n = 0, b; do { b = s.charCodeAt(i++) - 63; r |= (b & 31) << n; n += 5; } while (b >= 32); v[k] += r & 1 ? ~(r >> 1) : r >> 1; }
    out.push({ lat: v[0] / 1e5, lon: v[1] / 1e5 });
  }
  return out;
}
/** 경로를 같은 간격으로 나눈 n개의 지점. */
export function spread(pts, n) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + haversine(pts[i - 1].lat, pts[i - 1].lon, pts[i].lat, pts[i].lon));
  return Array.from({ length: n }, (_, k) => {
    const d = cum.at(-1) * k / (n - 1); let i = 1; while (i < cum.length - 1 && cum[i] < d) i++;
    const f = (d - cum[i - 1]) / (cum[i] - cum[i - 1] || 1), a = pts[i - 1], b = pts[i];
    return { lat: a.lat + (b.lat - a.lat) * f, lon: a.lon + (b.lon - a.lon) * f };
  });
}
/** 코스에 예상 시간, 어려움, 확인 지점을 더한 목록. 처음 쓸 때 한 번 만든다. */
let ready;
export const courses = () => ready ??= COURSES.map(c => {
  const pts = decode(c.line), a = pts[0], b = pts.at(-1), [speed, climb] = { hike: [4, 500], walk: [4, 500], run: [8, 800], ride: [16, 600] }[c.sport];
  const hours = c.m / 1000 / speed + c.up / climb;
  return { ...c, pts, hours, level: Math.min(3, (hours < 1.5 ? 0 : hours < 3.3 ? 1 : hours < 6 ? 2 : 3) + (c.rock ?? 0)), loop: haversine(a.lat, a.lon, b.lat, b.lon) < 300, marks: spread(pts, Math.min(100, Math.max(20, Math.round(c.m / 150)))) };
});
export const LEVELS = ['쉬움', '보통', '힘듦', '아주 힘듦'];

/** 기록이 지나간 코스 지점. { 코스id: '0110…' } */
export function courseHits(points) {
  if (!points.length) return {};
  let n = -90, s = 90, e = -180, w = 180;
  for (const p of points) { n = Math.max(n, p.lat); s = Math.min(s, p.lat); e = Math.max(e, p.lon); w = Math.min(w, p.lon); }
  const out = {};
  for (const c of courses()) {
    const near = c.sport === 'ride' ? 150 : 80, m = 0.003;
    const hit = c.marks.map(q => {
      if (q.lat > n + m || q.lat < s - m || q.lon > e + m || q.lon < w - m) return '0';
      const ky = 111320, kx = ky * Math.cos(q.lat * R);
      let px = 0, py = 0, seg = null;
      for (const p of points) {
        const x = (p.lon - q.lon) * kx, y = (p.lat - q.lat) * ky, dx = x - px, dy = y - py, len = dx * dx + dy * dy;
        // 점과 점 사이의 선분까지 거리. 끊긴 구간은 점만 본다.
        const t = seg === p.seg && len > 0 && len < 25e4 ? Math.min(1, Math.max(0, -(px * dx + py * dy) / len)) : 1;
        const ax = seg === p.seg ? px + t * dx : x, ay = seg === p.seg ? py + t * dy : y;
        if (ax * ax + ay * ay <= near * near) return '1';
        px = x; py = y; seg = p.seg;
      }
      return '0';
    }).join('');
    if (hit.includes('1')) out[c.id] = hit;
  }
  return out;
}
/** 자전거 코스는 자전거로만, 나머지는 걷거나 달린 기록을 함께 센다. */
const fits = (c, sport) => (c.sport === 'ride') === (sport === 'ride');
/** 기록이 지나간 코스 지점 번호를 seen에 더한다. */
export const walked = (c, a, seen = new Set()) => { if (fits(c, a.sport)) [...a.summary?.hits?.[c.id] ?? ''].forEach((h, i) => { if (h === '1') seen.add(i); }); return seen; };
/** 코스 지점의 90%를 지나면 완주. 여러 날에 나누어 가도 된다. */
const FULL = 0.9;

// ── 배지: 저장하지 않고 기록에서 매번 다시 계산한다.

export function badges(all) {
  const list = all.filter(a => a.end && a.summary?.distance >= 100 && a.summary.moving > 0 && a.summary.distance / a.summary.moving <= SPORTS[a.sport].avg).sort((a, b) => a.start - b.start);
  /** f가 돌려주는 진행 정도(0~1)가 처음 1이 된 기록의 날짜를 준다. 기록을 시간순으로 한 번씩만 넘긴다. */
  const run = (id, group, title, detail, f) => {
    let progress = 0, earned = null;
    for (const a of list) { progress = Math.max(progress, f(a)); if (!earned && progress >= 1) earned = a.end; }
    return { id, group, title, detail, progress: Math.min(1, progress), earned };
  };
  const total = (id, group, title, detail, goal, f) => { let sum = 0; return run(id, group, title, detail, a => (sum += f(a)) / goal); };
  const best = (id, group, title, detail, goal, f) => run(id, group, title, detail, a => f(a) / goal);
  const kinds = (id, group, title, detail, n, f) => { const got = new Set(); return run(id, group, title, detail, a => { const k = f(a); if (k != null) got.add(k); return got.size / n; }); };
  /** key가 같은 간격(step)으로 끊기지 않고 n번 이어지면 받는다. */
  const row = (id, n, step, key, title, detail) => {
    let c = 0, last = null;
    return run(id, '꾸준함', title, detail, a => { const w = key(a.start); if (w !== last) { c = last !== null && Math.round((w - last) / step) === 1 ? c + 1 : 1; last = w; } return c / n; });
  };
  const streak = (id, weeks, title) => row(id, weeks, 6048e5, weekStart, title, `${weeks}주 동안 매주 운동`), days = (id, n, title) => row(id, n, 864e5, dayStart, title, `${n}일 동안 매일 운동`);
  /** 같은 달, 같은 해처럼 key가 같은 기록끼리 더한다. */
  const within = (id, title, detail, goal, key) => { const sum = {}; return run(id, '꾸준함', title, detail, a => { const k = key(a.start); return (sum[k] = (sum[k] ?? 0) + km(a)) / goal; }); };
  const on = (id, title, m, d) => best(id, '때와 계절', title, `${m}월 ${d}일에 운동`, 1, a => day(a).getMonth() === m - 1 && day(a).getDate() === d ? 1 : 0);
  const km = a => a.summary.distance / 1000, up = a => a.summary.gain, only = (s, f) => a => a.sport === s ? f(a) : 0;
  const sun = a => sunTimes(a.summary.lat, a.summary.lon, a.start), day = a => new Date(a.start), is = s => a => a.sport === s ? 1 : 0;
  const route = courses().map(c => {
    const seen = new Set();
    return run(`c-${c.id}`, `${SPORTS[c.sport].title} 코스`, c.name, `${km1(c.m)} 코스 완주`, a => walked(c, a, seen).size / c.marks.length / FULL);
  });
  const gangwon = courses().filter(c => c.area === '강원').map(c => c.id);
  /** 코스 메달을 n개 모으면 받는다. */
  const tally = (id, title, detail, ids, n = ids.length || +id.slice(1)) => {
    const got = route.filter(b => b.earned && (!ids.length || ids.includes(b.id.slice(2)))).map(b => b.earned).sort((a, b) => a - b);
    return { id, group: '코스 모으기', title, detail, progress: Math.min(1, got.length / n), earned: got[n - 1] ?? null };
  };
  return [
    total('first', '시작', '첫걸음', '첫 기록 완료', 1, () => 1), total('n10', '시작', '열 번째', '기록 10회', 10, () => 1), total('n25', '시작', '스물다섯 번째', '기록 25회', 25, () => 1), total('n50', '시작', '쉰 번째', '기록 50회', 50, () => 1), total('n100', '시작', '백 번째', '기록 100회', 100, () => 1),
    total('n200', '시작', '이백 번째', '기록 200회', 200, () => 1), total('n365', '시작', '삼백예순다섯', '기록 365회', 365, () => 1), kinds('all4', '시작', '네 가지 운동', '네 종목 모두 기록', 4, a => a.sport),
    total('d50', '누적 거리', '길 위에서', '누적 거리 50km', 50, km), total('d100', '누적 거리', '백 킬로', '누적 거리 100km', 100, km), total('d200', '누적 거리', '이백 킬로', '누적 거리 200km', 200, km), total('d400', '누적 거리', '경부 종주', '누적 거리 400km', 400, km),
    total('d633', '누적 거리', '국토종주', '누적 거리 633km', 633, km), total('d1000', '누적 거리', '천 킬로', '누적 거리 1,000km', 1000, km), total('d2000', '누적 거리', '이천 킬로', '누적 거리 2,000km', 2000, km), total('d5000', '누적 거리', '오천 킬로', '누적 거리 5,000km', 5000, km),
    total('d40075', '누적 거리', '지구 한 바퀴', '누적 거리 40,075km', 40075, km),
    total('u1947', '누적 상승', '한라산', '누적 상승 1,947m', 1947, up), total('u2744', '누적 상승', '백두산', '누적 상승 2,744m', 2744, up), total('u4808', '누적 상승', '몽블랑', '누적 상승 4,808m', 4808, up), total('u5895', '누적 상승', '킬리만자로', '누적 상승 5,895m', 5895, up),
    total('u8849', '누적 상승', '에베레스트', '누적 상승 8,849m', 8849, up), total('u20000', '누적 상승', '성층권', '누적 상승 20,000m', 20000, up), total('u100000', '누적 상승', '우주의 문턱', '누적 상승 100,000m', 1e5, up),
    total('hn10', '등산', '산행 열 번', '등산 10회', 10, is('hike')), total('hn50', '등산', '산행 쉰 번', '등산 50회', 50, is('hike')), total('hn100', '등산', '산행 백 번', '등산 100회', 100, is('hike')),
    best('h10', '등산', '10km 산행', '한 번 산행에 10km', 10, only('hike', km)), best('h20', '등산', '긴 능선', '한 번 산행에 20km', 20, only('hike', km)), best('h30', '등산', '종주', '한 번 산행에 30km', 30, only('hike', km)),
    best('g500', '등산', '오백 미터 오름', '한 번 산행에 500m 상승', 500, only('hike', up)), best('g1000', '등산', '천 미터 오름', '한 번 산행에 1,000m 상승', 1000, only('hike', up)), best('g1500', '등산', '천오백 미터 오름', '한 번 산행에 1,500m 상승', 1500, only('hike', up)),
    best('t500', '등산', '오백 고지', '등산으로 높이 500m 도달', 500, only('hike', a => a.summary.top)), best('t1000', '등산', '천 고지', '등산으로 높이 1,000m 도달', 1000, only('hike', a => a.summary.top)), best('t1500', '등산', '구름 위', '등산으로 높이 1,500m 도달', 1500, only('hike', a => a.summary.top)), best('t1900', '등산', '별 아래', '등산으로 높이 1,900m 도달', 1900, only('hike', a => a.summary.top)),
    best('r3', '달리기', '3km 달리기', '한 번에 3km', 3, only('run', km)), best('r5', '달리기', '5km 달리기', '한 번에 5km', 5, only('run', km)), best('r10', '달리기', '10km 달리기', '한 번에 10km', 10, only('run', km)), best('r15', '달리기', '15km 달리기', '한 번에 15km', 15, only('run', km)), best('r21', '달리기', '하프 마라톤', '한 번에 21.1km', 21.0975, only('run', km)),
    best('r30', '달리기', '30km 달리기', '한 번에 30km', 30, only('run', km)), best('r42', '달리기', '마라톤', '한 번에 42.195km', 42.195, only('run', km)), total('rn50', '달리기', '달리기 쉰 번', '달리기 50회', 50, is('run')),
    best('w5', '걷기', '5km 걷기', '한 번에 5km', 5, only('walk', km)), best('w10', '걷기', '10km 걷기', '한 번에 10km', 10, only('walk', km)), best('w20', '걷기', '20km 걷기', '한 번에 20km', 20, only('walk', km)), best('w30', '걷기', '30km 걷기', '한 번에 30km', 30, only('walk', km)), total('wn50', '걷기', '걷기 쉰 번', '걷기 50회', 50, is('walk')),
    best('b30', '자전거', '30km 라이딩', '한 번에 30km', 30, only('ride', km)), best('b50', '자전거', '50km 라이딩', '한 번에 50km', 50, only('ride', km)), best('b100', '자전거', '백 킬로 라이딩', '한 번에 100km', 100, only('ride', km)), best('b150', '자전거', '150km 라이딩', '한 번에 150km', 150, only('ride', km)),
    best('b200', '자전거', '이백 킬로 라이딩', '한 번에 200km', 200, only('ride', km)), best('b300', '자전거', '삼백 킬로 라이딩', '한 번에 300km', 300, only('ride', km)), best('bu1000', '자전거', '고갯길', '한 번 라이딩에 1,000m 상승', 1000, only('ride', up)), best('bu2000', '자전거', '산악왕', '한 번 라이딩에 2,000m 상승', 2000, only('ride', up)), total('bn50', '자전거', '라이딩 쉰 번', '자전거 50회', 50, is('ride')),
    best('sunrise', '때와 계절', '일출 산행', '해 뜨기 전에 시작한 등산', 1, only('hike', a => { const s = sun(a); return s && a.start < s.rise && a.end > s.rise ? 1 : 0; })),
    best('sunset', '때와 계절', '해넘이', '해가 지는 순간에 운동', 1, a => { const s = sun(a); return s && a.start < s.set && a.end > s.set ? 1 : 0; }),
    best('night', '때와 계절', '새벽 출발', '새벽 5시 전에 시작', 1, a => day(a).getHours() < 5 ? 1 : 0), best('moon', '때와 계절', '달빛 운동', '밤 9시 이후에 시작', 1, a => day(a).getHours() >= 21 ? 1 : 0),
    on('newyear', '새해 첫날', 1, 1), on('leap', '윤일', 2, 29), on('mar1', '삼일절', 3, 1), on('aug15', '광복절', 8, 15), on('oct9', '한글날', 10, 9), on('xmas', '성탄절', 12, 25),
    kinds('seasons', '때와 계절', '사계절 산행', '봄·여름·가을·겨울에 모두 등산', 4, a => a.sport === 'hike' ? Math.floor((day(a).getMonth() + 10) % 12 / 3) : null),
    kinds('week7', '때와 계절', '일주일의 모든 날', '모든 요일에 운동', 7, a => day(a).getDay()), kinds('months12', '때와 계절', '열두 달', '1월부터 12월까지 모두 운동', 12, a => day(a).getMonth()),
    days('day3', 3, '사흘 연속'), days('day7', 7, '이레 연속'), days('day30', 30, '서른 날 연속'),
    streak('s4', 4, '작은 돌탑'), streak('s12', 12, '세 돌탑'), streak('s26', 26, '반년의 나무'), streak('s52', 52, '한 해 개근'), streak('s104', 104, '두 해 개근'),
    within('m100', '한 달 100km', '한 달 동안 100km', 100, monthKey), within('m200', '한 달 200km', '한 달 동안 200km', 200, monthKey), within('m300', '한 달 300km', '한 달 동안 300km', 300, monthKey), within('y1000', '한 해 1,000km', '한 해 동안 1,000km', 1000, t => new Date(t).getFullYear()),
    tally('c1', '첫 코스', '추천 코스 1개 완주', []), tally('c5', '다섯 코스', '추천 코스 5개 완주', []), tally('c10', '열 코스', '추천 코스 10개 완주', []), tally('c25', '스물다섯 코스', '추천 코스 25개 완주', []), tally('c50', '쉰 코스', '추천 코스 50개 완주', []), tally('call', '모든 코스', `추천 코스 ${route.length}개 완주`, courses().map(c => c.id)),
    tally('gw10', '강원 열 코스', '강원도 코스 10개 완주', gangwon, 10), tally('gw25', '강원 스물다섯 코스', '강원도 코스 25개 완주', gangwon, 25), tally('gwall', '강원 완주', `강원도 코스 ${gangwon.length}개 완주`, gangwon),
    tally('big3', '세 큰 산', '한라산, 지리산, 설악산 정상 코스 완주', ['halla', 'jiri', 'daecheong']),
    ...route,
  ];
}

/** 음성 안내 간격(km)을 넘었는가. */
export const crossed = (from, to, gap) => gap > 0 && Math.floor(to / gap) > Math.floor(from / gap);
/** 시간을 음성 조각 이름으로. 음성은 499km, 24시간까지 있다. */
export const timeWords = min => { const h = Math.floor(min / 60), m = min % 60; return h > 24 ? [] : [...(h ? [`h${h}`] : []), ...(m ? [`m${m}`] : [])]; };
export const kmWords = (n, sec) => { const t = timeWords(Math.floor(sec / 60)); const c = n - n % 100;
  return [...(n < 1 || n > 499 ? [] : [...(c && n > c ? [`c${c}`] : []), `k${n > c ? n - c : n}`, 0.15]), ...(t.length ? ['time', ...t] : [])]; };

const km1 = m => `${(m / 1000).toFixed(m < 1e5 ? 1 : 0)}km`;
const dayStart = ms => { const d = new Date(ms); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
/** 월요일 0시(현지 시각). */
export function weekStart(ms) {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - (d.getDay() + 6) % 7).getTime();
}

// ── GPX

const TYPES = [[/hik|등산|mountain/i, 'hike'], [/rid|bik|cycl|자전거/i, 'ride'], [/run|달리기/i, 'run'], [/walk|걷기/i, 'walk']];

/** 시각이 빠진 점은 앞뒤 시각을 거리에 비례해 나눈다. 앞뒤 어느 쪽이든 시각이 없으면 버린다. */
export function fillTimes(points) {
  const out = [];
  let wait = [];
  for (const p of points) {
    if (!p.t) { if (out.length) wait.push(p); continue; }
    if (wait.length) {
      const a = out.at(-1), chain = [a, ...wait, p], d = [0];
      for (let i = 1; i < chain.length; i++) d.push(d[i - 1] + haversine(chain[i - 1].lat, chain[i - 1].lon, chain[i].lat, chain[i].lon));
      wait.forEach((q, i) => out.push({ ...q, t: Math.round(a.t + (p.t - a.t) * (d.at(-1) ? d[i + 1] / d.at(-1) : (i + 1) / d.length)) }));
      wait = [];
    }
    out.push(p);
  }
  return out;
}

/** 브라우저의 DOMParser를 넘겨받는다. */
export function parseGpx(text, Parser = globalThis.DOMParser) {
  const doc = new Parser().parseFromString(text, 'application/xml');
  const els = (root, tag) => [...root.getElementsByTagName(tag)], first = (root, tag) => els(root, tag)[0]?.textContent.trim();
  const points = [];
  let segs = els(doc, 'trkseg');
  if (!segs.length) segs = els(doc, 'rte');
  segs.forEach((s, seg) => {
    for (const p of [...els(s, 'trkpt'), ...els(s, 'rtept')]) {
      const lat = parseFloat(p.getAttribute('lat')), lon = parseFloat(p.getAttribute('lon')), t = Date.parse(first(p, 'time') ?? ''), ele = parseFloat(first(p, 'ele'));
      if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) continue;
      points.push({ t: t || 0, lat, lon, ele: Number.isNaN(ele) ? null : ele, acc: 5, spd: -1, seg });
    }
  });
  if (points.length < 2) throw new Error('경로가 들어 있는 GPX 파일이 아닙니다.');
  const timed = fillTimes(points), hasTime = timed.length > 1;
  const trk = els(doc, 'trk')[0] ?? els(doc, 'rte')[0], type = trk && first(trk, 'type');
  return { name: trk && first(trk, 'name'), sport: TYPES.find(([re]) => re.test(type ?? ''))?.[1], points: hasTime ? timed : points, hasTime };
}

export function encodeGpx(name, sport, points) {
  const safe = name.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  let s = `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Cyclimb" xmlns="http://www.topografix.com/GPX/1/1">\n<trk><name>${safe}</name><type>${sport}</type><trkseg>\n`;
  points.forEach((p, i) => {
    if (i && p.seg !== points[i - 1].seg) s += '</trkseg><trkseg>\n';
    s += `<trkpt lat="${p.lat}" lon="${p.lon}">${p.ele == null ? '' : `<ele>${p.ele.toFixed(1)}</ele>`}<time>${new Date(p.t).toISOString()}</time></trkpt>\n`;
  });
  return s + '</trkseg></trk></gpx>\n';
}

// ── 표시 형식

const two = n => String(n).padStart(2, '0');
export const km = m => (m / 1000).toFixed(m < 1e5 ? 2 : 0);
export function duration(s) {
  s = Math.max(0, Math.round(s));
  return s >= 3600 ? `${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}` : `${Math.floor(s / 60)}:${two(s % 60)}`;
}
/** 달리기·걷기는 1km당 시간, 나머지는 시속. */
export function pace(mps, sport) {
  if (sport !== 'run' && sport !== 'walk') return [(mps * 3.6).toFixed(1), 'km/h'];
  if (!(mps > 0.2)) return ['-', '/km'];
  const s = Math.round(1000 / mps);
  return [`${Math.floor(s / 60)}'${two(s % 60)}"`, '/km'];
}
export const monthKey = ms => { const d = new Date(ms); return d.getFullYear() * 12 + d.getMonth(); };
export const date = ms => { const d = new Date(ms); return `${d.getFullYear()}. ${d.getMonth() + 1}. ${d.getDate()}.`; };
export const clock = ms => { const d = new Date(ms); return `${two(d.getHours())}:${two(d.getMinutes())}`; };
