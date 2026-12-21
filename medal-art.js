// 메달 그림. 좌표는 가운데가 0,0이고 앞면 반지름이 약 100이다.
// p.en 법랑(색), p.me 금속 면, p.ln 금속 선, p.eng 법랑 아래의 새김, p.tx 글자, p.ic 아이콘.
import { ICONS } from './icons.js';

export const T = Math.PI * 2, D = Math.PI / 180;
// ── 테두리 모양: 가운데에서 각도 a(위쪽 0, 시계 방향)까지의 거리
const poly = (planes, p = 16) => a => {
  let s = 0;
  for (const [deg, d] of planes) s += Math.max(0, Math.cos(a - deg * D) / d) ** p;
  return s ** (-1 / p);
};
const ngon = (n, d, p, off = 0) => poly(Array.from({ length: n }, (_, i) => [off + 360 * i / n, d]), p);
export const SHAPES = {
  circle: () => 104,
  hex: ngon(6, 98, 22, 30),
  hexUp: ngon(6, 98, 22, 0),
  oct: ngon(8, 101, 34, 22.5),
  square: ngon(4, 92, 7, 0),
  diamond: ngon(4, 80, 10, 45),
  shield: poly([[0, 94], [90, 86], [270, 86], [128, 87], [232, 87], [180, 104]], 16),
  peak: poly([[52, 74], [308, 74], [180, 88], [118, 96], [242, 96]], 18),
  penta: ngon(5, 90, 16, 180),
  scallop: a => 101 + 4.5 * Math.cos(a * 12),
  gear: a => 101 + 4 * Math.tanh(3 * Math.cos(a * 20)),
  burst: a => 97 + 9 * (1 - Math.abs(((a / T * 16) % 1 + 1) % 1 * 2 - 1)),
  petal: a => 92 + 13 * Math.abs(Math.cos(a * 2)) ** 0.7,
};

export function outline(shape, inset = 0) {
  const r = SHAPES[shape], q = new Path2D();
  for (let i = 0; i <= 720; i++) { const a = i / 720 * T, d = r(a) - inset; q.lineTo(Math.sin(a) * d, -Math.cos(a) * d); }
  q.closePath();
  return q;
}

// ── 그림 도구
export const P = s => new Path2D(s);
export const circle = (x, y, r) => { const q = new Path2D(); q.arc(x, y, r, 0, T); return q; };
/** [x, y, x, y, ...]를 지나 아래까지 채운 땅. */
export const land = (...v) => { const q = new Path2D(); q.moveTo(v[0], 130); for (let i = 0; i < v.length; i += 2) q.lineTo(v[i], v[i + 1]); q.lineTo(v.at(-2), 130); q.closePath(); return q; };
export const pg = (...v) => { const q = new Path2D(); for (let i = 0; i < v.length; i += 2) q.lineTo(v[i], v[i + 1]); q.closePath(); return q; };
export const star = (x, y, r, n = 5, k = 0.45) => { const q = new Path2D(); for (let i = 0; i < n * 2; i++) { const a = i * Math.PI / n, d = i % 2 ? r * k : r; q.lineTo(x + Math.sin(a) * d, y - Math.cos(a) * d); } q.closePath(); return q; };
export const sky = (p, top, bottom, kind = 'rays', x = 0, y = 0) => { p.en(circle(0, 0, 140), [top, bottom], { edge: 0, lv: 0.25 }); p.eng(kind, x, y); };
export const stars = (p, list) => list.forEach(([x, y, r]) => p.me(star(x, y, r, 4, 0.3), 0.7));
export const stone = (p, x, y, w, h, c) => { const q = new Path2D(); q.ellipse(x, y, w, h, 0, 0, T); p.en(q, [c, '#4c5b60'], { lv: 0.55, y0: y - h, y1: y + h }); };
export const number = (p, s, y, size, o) => p.tx(s, 0, y, size, o);
export const C = { navy: '#0f2f66', night: '#0a1838', blue: '#1767c2', sky: '#5cbcf0', ice: '#d8f1ff', teal: '#0b8c86', pine: '#0b5b43', leaf: '#3f9c45', lime: '#9ccb3b', sun: '#ffc21f', amber: '#ff9414', orange: '#f4551a', red: '#d11f3a', wine: '#7d123c', pink: '#ff8fb0', violet: '#5b34a8', plum: '#33206e', white: '#f6fbff', cream: '#ffeec4', coal: '#12181c', stone: '#a9b8bb', brown: '#8a4b22' };

/** 빛을 받는 면과 그늘진 면으로 나눈 산. 눈 덮인 봉우리는 snow에 비율을 준다. */
export function mt(p, x, top, w, base, [a, b], { snow = 0, lv = 0.5, edge = 2.4 } = {}) {
  const h = base - top, k = [[x, top], [x + w * 0.1, top + h * 0.22], [x - w * 0.05, top + h * 0.45], [x + w * 0.16, top + h * 0.72], [x + w * 0.06, base]].flat();
  p.en(pg(x - w, base, x - w * 0.62, top + h * 0.7, x - w * 0.4, top + h * 0.36, ...k), a, { lv, edge, y0: top, y1: base });
  p.en(pg(...k, x + w, base, x + w * 0.66, top + h * 0.62, x + w * 0.36, top + h * 0.4), b, { lv: lv - 0.05, edge, y0: top, y1: base });
  if (snow) {
    const d = h * snow;
    p.en(pg(x, top, x - w * snow * 1.02, top + d, x - w * snow * 0.7, top + d * 0.82, x - w * snow * 0.5, top + d * 1.2, x - w * snow * 0.2, top + d * 0.85, x + w * 0.04, top + d * 1.25, x + w * 0.1, top + h * 0.22), '#ffffff', { lv: lv + 0.15, edge: 1.4 });
    p.en(pg(x, top, x + w * 0.1, top + h * 0.22, x + w * 0.04, top + d * 1.25, x + w * snow * 0.45, top + d * 0.9, x + w * snow * 0.7, top + d * 1.15, x + w * snow * 0.95, top + d), '#b9d8f2', { lv: lv + 0.12, edge: 1.4 });
  }
}
/** 아래쪽 띠와 큰 숫자. */
export function band(p, s, y = 66, size = 34, c = '#0b1719') { p.en(pg(-130, y - size * 0.66, 130, y - size * 0.66, 130, 130, -130, 130), [c, '#050b0d'], { lv: 0.45, edge: 4, y0: y - size, y1: 104 }); p.tx(s, 0, y + 2, size); }

export const rr = (x, y, w, h, r) => { const q = new Path2D(); q.roundRect(x, y, w, h, r); return q; };
export const oval = (x, y, w, h, a = 0) => { const q = new Path2D(); q.ellipse(x, y, w, h, a, 0, T); return q; };
/** 그림을 옮기고 돌리고 키운다. */
export const put = (s, x, y, k = 1, deg = 0, ky = k) => { const q = new Path2D(); q.addPath(typeof s === 'string' ? P(s) : s, new DOMMatrix().translate(x, y).rotate(deg).scale(k, ky)); return q; };
export const disc = (p, x, y, r, c = [C.cream, C.sun], lv = 0.45) => p.en(circle(x, y, r), c, { lv, edge: 3.6, y0: y - r, y1: y + r });
export const tree = (p, x, base, h, c = ['#2f8f5b', C.pine], lv = 0.6) => { p.en(rr(x - h * 0.05, base - h * 0.2, h * 0.1, h * 0.2, 1), C.brown, { lv, edge: 0 }); for (const [t, b, w] of [[0.42, 0.14, 0.32], [0.7, 0.4, 0.26], [1, 0.64, 0.19]]) p.en(pg(x, base - h * t, x + h * w, base - h * b, x - h * w, base - h * b), c, { lv: lv + 0.04, edge: 1.3, y0: base - h, y1: base }); };
export const cloud = (p, x, y, k = 1, c = [C.white, '#cfe6f2'], lv = 0.6) => p.en(put('M-34 12 C-46 12 -46 -4 -33 -5 C-32 -19 -12 -22 -6 -12 C2 -24 24 -20 23 -6 C38 -8 42 12 28 12Z', x, y, k), c, { lv, edge: 2, y0: y - 18 * k, y1: y + 12 * k });
export const water = (p, y, c = ['#4fc0ee', C.blue], lv = 0.4) => { const q = land(-130, y, 130, y); p.en(q, c, { lv, edge: 2.6, y0: y, y1: 100 }); p.eng('waves', 0, 0, q); };
export const petals = (p, x, y, r, c = [C.white, C.pink], mid = C.sun) => { for (let i = 0; i < 5; i++) { const a = i * T / 5; p.en(oval(x + Math.sin(a) * r * 0.55, y - Math.cos(a) * r * 0.55, r * 0.36, r * 0.5, a), c, { lv: 0.75, edge: r > 9 ? 1.4 : 0.7, y0: y - r, y1: y + r }); } p.en(circle(x, y, r * 0.24), mid, { lv: 0.95, edge: r > 9 ? 1.2 : 0.6 }); };
/** 깃발. */
export const flag = (p, x, y, h = 30, c = [C.orange, C.red]) => { p.ln(P(`M${x} ${y} L${x} ${y - h}`), 3, 1); p.en(pg(x + 1, y - h, x + h * 0.85, y - h * 0.7, x + 1, y - h * 0.42), c, { lv: 0.95, edge: 1.8, y0: y - h, y1: y - h * 0.4 }); };
/** 가운데 원판과 큰 숫자. */
const coin = (p, s, size, c, r = 62, eng = 'rings') => { p.en(circle(0, 0, r), c, { lv: 0.45, edge: 5, y0: -r, y1: r }); p.eng(eng, 0, 0, circle(0, 0, r - 2)); p.tx(s, 0, 4, size); };
/** 둘레에 n개를 돌려 놓는다. */
const around = (n, r, f) => { for (let i = 0; i < n; i++) { const a = i * T / n; f(Math.sin(a) * r, -Math.cos(a) * r, i, a); } };
/** 날짜 메달의 달력 글자. */
const pageOf = (p, y, s, c) => { p.en(rr(-50, y - 23, 100, 46, 11), [C.white, '#d8e4e8'], { lv: 0.75, edge: 4, y0: y - 23, y1: y + 23 }); p.tx(s, 0, y + 2, 33, { color: c }); };

export const ART = {
  first: ['circle', 'bronze', p => {
    sky(p, C.amber, '#ffe08a', 'rays', 0, 6); p.en(circle(0, 4, 40), [C.white, C.cream], { lv: 0.4 }); mt(p, -52, 4, 62, 62, [C.teal, C.pine], { lv: 0.42 }); mt(p, 58, -4, 62, 62, [C.teal, C.pine], { lv: 0.42 });
    p.en(land(-130, 50, -40, 42, 40, 48, 130, 38), [C.lime, C.leaf], { lv: 0.5, y0: 40, y1: 100 });
    // 등산화 발자국
    [[-24, 20, -10], [22, -28, 10]].forEach(([x, y, r]) => { const m = new DOMMatrix().translate(x, y).rotate(r), put = s => { const q = new Path2D(); q.addPath(P(s), m); return q; };
      p.en(put('M0 -34 C15 -34 20 -20 17 -4 C15 5 13 10 13 14 L-13 14 C-13 10 -16 4 -18 -6 C-21 -22 -14 -34 0 -34Z'), C.coal, { lv: 0.75, edge: 3.4 }); p.en(put('M-13 20 L13 20 L12 34 C10 44 -10 44 -12 34Z'), C.coal, { lv: 0.75, edge: 3.4 });
      ['M-9 -22 L9 -22', 'M-12 -11 L12 -11', 'M-10 0 L10 0', 'M-7 29 L7 29'].forEach(d => p.ln(put(d), 4, 0.95)); });
  }],
  n10: ['scallop', 'silver', p => { sky(p, C.blue, C.navy, 'rings'); for (let i = 0; i < 20; i++) { const a = i * T / 20; p.me(circle(Math.sin(a) * 84, -Math.cos(a) * 84, i % 2 ? 3 : 5), 0.85); } p.en(circle(0, 0, 70), [C.red, C.wine], { lv: 0.45, edge: 5 }); p.eng('rays', 0, 0, circle(0, 0, 68)); number(p, '10', 3, 92); }],
  n100: ['burst', 'gold', p => { sky(p, C.violet, C.night, 'rays'); laurel(p, 80); p.en(circle(0, 0, 62), [C.violet, C.plum], { lv: 0.45, edge: 5 }); p.eng('rings', 0, 0, circle(0, 0, 60)); number(p, '100', 5, 60); p.me(star(0, -40, 11), 0.95); }],
  all4: ['petal', 'gold', p => {
    const c = [[[C.leaf, C.pine], 'hike', 40, -40], [[C.sky, C.blue], 'ride', 40, 40], [[C.amber, C.orange], 'run', -40, 40], [[C.pink, C.violet], 'walk', -40, -40]];
    c.forEach(([col, , x, y], i) => { const q = new Path2D(), a = i * Math.PI / 2 - Math.PI / 2; q.moveTo(0, 0); q.arc(0, 0, 130, a, a + Math.PI / 2); q.closePath(); p.en(q, col, { lv: 0.35, edge: 5, y0: y - 50, y1: y + 50 }); p.eng('rays', 0, 0, q); });
    c.forEach(([, ic, x, y]) => p.ic(ic, x, y, 62, { color: C.white, lv: 0.85 })); p.en(circle(0, 0, 15), C.sun, { lv: 0.8, edge: 4 });
  }],
  d50: ['circle', 'bronze', p => {
    sky(p, C.blue, C.ice, 'rays', 34, -40); p.en(circle(34, -42, 19), [C.cream, C.sun], { lv: 0.5, y0: -60, y1: -24 }); mt(p, -52, -44, 66, 14, [C.teal, C.pine], { lv: 0.4 }); mt(p, 22, -22, 60, 14, ['#2fae94', C.teal], { lv: 0.44 });
    p.en(land(-130, 8, 130, 8), [C.lime, C.leaf], { lv: 0.45, y0: 8, y1: 90 }); p.en(P('M-7 8 L7 8 C22 24 40 44 60 80 L-60 80 C-40 44 -22 24 -7 8Z'), [C.coal, '#2b363b'], { lv: 0.5, edge: 3 }); [[14, 4], [23, 7], [35, 11]].forEach(([y, h]) => p.en(pg(-h / 4, y, h / 4, y, h / 3, y + h, -h / 3, y + h), C.sun, { lv: 0.7, edge: 0.8 })); band(p, '50', 70, 42);
  }],
  d100: ['square', 'silver', p => {
    sky(p, C.sky, C.ice, 'rays', 0, -20); mt(p, -56, -30, 60, 50, [C.leaf, C.pine], { lv: 0.36 }); mt(p, 58, -38, 60, 50, [C.leaf, C.pine], { lv: 0.36 }); p.en(land(-130, 48, 130, 48), [C.lime, C.leaf], { lv: 0.42, y0: 48, y1: 100 });
    const q = new Path2D(); q.roundRect(-48, -74, 96, 140, [48, 48, 8, 8]); p.en(q, [C.white, '#c9d6da'], { lv: 0.62, edge: 5, y0: -74, y1: 66 }); p.en(P('M-48 -26 A48 48 0 0 1 48 -26 Z'), [C.orange, C.red], { lv: 0.72, edge: 4, y0: -74, y1: -26 }); p.me(star(0, -48, 14), 0.95); p.tx('100', 0, 16, 50, { color: C.navy });
  }],
  d400: ['shield', 'gold', p => {
    sky(p, C.navy, C.blue, 'rays', 0, -30); [[-74, 34], [-58, 52], [-42, 40], [42, 46], [58, 60], [74, 36]].forEach(([x, h]) => p.en(pg(x - 8, -8, x - 8, -8 - h, x + 8, -8 - h, x + 8, -8), [C.sky, C.navy], { lv: 0.42, edge: 2, y0: -60, y1: 0 }));
    p.en(land(-130, -10, 130, -10), [C.leaf, C.pine], { lv: 0.42, y0: -10, y1: 60 }); p.en(P('M-7 -10 L7 -10 C20 10 36 28 54 60 L-54 60 C-36 28 -20 10 -7 -10Z'), [C.coal, '#2b363b'], { lv: 0.5, edge: 3 }); [[-4, 5], [6, 8], [20, 12]].forEach(([y, h]) => p.en(pg(-h / 4, y, h / 4, y, h / 3, y + h, -h / 3, y + h), C.sun, { lv: 0.7, edge: 0.8 }));
    p.en(circle(0, -52, 24), [C.red, C.wine], { lv: 0.7, edge: 4, y0: -76, y1: -28 }); p.tx('1', 0, -50, 34); band(p, '400', 58, 40, C.wine);
  }],
  d633: ['oct', 'gold', p => {
    sky(p, C.sky, C.ice, 'rays', 0, -30); mt(p, -44, -62, 56, 2, [C.leaf, C.pine], { lv: 0.4 }); mt(p, 40, -50, 56, 2, ['#2fae94', C.teal], { lv: 0.4 }); p.en(land(-130, -4, 130, -4), [C.lime, C.leaf], { lv: 0.42, y0: -4, y1: 60 });
    p.en(P('M-2 -4 C-50 4 -44 16 0 22 C54 30 50 44 0 54 C-30 60 -40 68 -40 90 L50 90 C56 70 92 58 92 36 C92 14 40 12 22 6 C10 2 8 0 12 -4Z'), ['#7fd6ff', C.blue], { lv: 0.58, edge: 3.4, y0: -4, y1: 70 }); p.eng('waves', 0, 0); band(p, '633', 70, 40, C.navy);
  }],
  d1000: ['circle', 'black', p => {
    sky(p, C.night, C.plum, 'rays'); stars(p, [[-70, -50, 8], [70, -46, 6], [0, -86, 7], [-84, 6, 5], [84, 0, 5]]); const g = circle(0, -16, 56); p.en(g, ['#7fd6ff', C.navy], { lv: 0.5, edge: 5, y0: -72, y1: 44 });
    p.en(P('M-30 -58 C-12 -66 4 -62 8 -52 C2 -44 -8 -48 -10 -38 C-12 -28 -28 -30 -30 -18 C-32 -8 -20 -4 -18 8 C-18 20 -28 24 -36 14 C-50 0 -52 -36 -30 -58Z'), [C.lime, C.leaf], { lv: 0.66, edge: 2.4, y0: -60, y1: 20 }); p.en(P('M20 -46 C36 -44 48 -30 52 -14 C46 -6 38 -14 32 -10 C24 -4 34 6 26 14 C16 18 14 0 8 -6 C4 -18 16 -20 14 -30 C12 -38 14 -46 20 -46Z'), [C.lime, C.leaf], { lv: 0.66, edge: 2.4, y0: -46, y1: 20 });
    [16, 32].forEach(w => { const e = new Path2D(); e.ellipse(0, -16, w + 6, 56, 0, 0, T); p.ln(e, 1, 0.6); }); const o = new Path2D(); o.ellipse(0, -14, 86, 22, -0.32, 0.1, Math.PI + 0.1); p.ln(o, 6, 0.95); p.en(circle(80, -34, 9), [C.sun, C.orange], { lv: 0.95, y0: -44, y1: -24 }); band(p, '1000', 70, 40);
  }],
  u1947: ['peak', 'bronze', p => {
    sky(p, C.orange, C.sun, 'rays', 0, -8); p.en(land(-130, 40, -60, 16, -26, -26, 26, -26, 60, 14, 130, 40), [C.leaf, C.pine], { lv: 0.5, y0: -26, y1: 50 }); p.en(pg(26, -26, 10, -4, 24, 14, 6, 40, 130, 40, 60, 14), [C.pine, '#063527'], { lv: 0.45, edge: 1.6, y0: -26, y1: 40 });
    const q = new Path2D(); q.ellipse(0, -26, 28, 9, 0, 0, T); p.en(q, ['#9be4ff', C.blue], { lv: 0.75, edge: 3.4, y0: -35, y1: -17 }); [[-52, 28], [-66, 34], [-40, 33]].forEach(([x, y]) => p.en(circle(x, y, 4.5), C.orange, { lv: 0.8, edge: 1.4 })); band(p, '1947', 62, 40, C.navy);
  }],
  u2744: ['hexUp', 'silver', p => {
    sky(p, C.navy, C.sky, 'rays', 0, 0); mt(p, -56, -52, 46, 10, [C.white, '#9fb6c4'], { lv: 0.44 }); mt(p, 58, -56, 46, 10, [C.white, '#9fb6c4'], { lv: 0.44 }); mt(p, 0, -66, 46, 6, [C.white, '#9fb6c4'], { lv: 0.4 });
    const q = new Path2D(); q.ellipse(0, 12, 82, 24, 0, 0, T); p.en(q, ['#4cc3ff', C.navy], { lv: 0.35, edge: 5, y0: -12, y1: 36 }); p.eng('waves', 0, 0, q); band(p, '2744', 64, 42, C.navy);
  }],
  u8849: ['peak', 'gold', p => {
    sky(p, C.night, C.blue, 'rays', 0, -44); stars(p, [[-36, -30, 6], [42, -26, 7], [-62, 6, 5], [66, 4, 5]]); mt(p, -50, 4, 44, 48, ['#6fa8dd', C.navy], { lv: 0.38, snow: 0.35 }); mt(p, 52, 0, 44, 48, ['#6fa8dd', C.navy], { lv: 0.38, snow: 0.35 }); mt(p, 0, -46, 56, 48, ['#8cc4f2', '#1c4f97'], { lv: 0.52, snow: 0.5 });
    p.ln(P('M0 -46 L0 -76'), 3, 1); p.en(pg(1, -76, 26, -67, 1, -58), [C.orange, C.red], { lv: 0.95, edge: 2, y0: -76, y1: -58 }); band(p, '8849', 62, 40, C.night);
  }],
  h10: ['hex', 'bronze', p => {
    sky(p, C.sky, C.ice, 'rays', 0, 20); mt(p, -46, -30, 62, 40, ['#2fae94', C.teal], { lv: 0.36 }); mt(p, 48, -44, 62, 40, ['#2fae94', C.teal], { lv: 0.36 }); p.en(land(-130, 32, 130, 28), [C.lime, C.leaf], { lv: 0.44, y0: 28, y1: 100 }); p.en(P('M-30 110 C10 84 60 76 30 58 C6 46 -20 46 -6 32 L6 32 C2 42 60 44 66 62 C74 86 40 90 34 110Z'), C.cream, { lv: 0.56, edge: 2.6 });
    p.en(pg(-7, -76, 7, -76, 7, 58, -7, 58), ['#b9713c', '#6b3516'], { lv: 0.7, edge: 3 }); p.en(pg(-62, -62, 44, -62, 66, -38, 44, -14, -62, -14), ['#c98147', '#7a3d19'], { lv: 0.85, edge: 4.5, y0: -62, y1: -14 }); p.tx('10', -8, -36, 44);
  }],
  h20: ['hex', 'silver', p => {
    sky(p, '#ff9e6b', C.cream, 'rays', 24, -40); p.en(circle(24, -44, 18), [C.sun, C.orange], { lv: 0.4, y0: -62, y1: -26 });
    [['#bfe3e6', [-130, -18, -84, -40, -46, -20, -4, -46, 44, -18, 84, -36, 130, -18]], ['#7dc0c6', [-130, 2, -92, -20, -50, 4, -12, -20, 38, 6, 82, -16, 130, 4]], ['#379a9f', [-130, 24, -74, -2, -32, 24, 18, -2, 58, 24, 130, 8]], ['#14706d', [-130, 46, -84, 22, -36, 46, 10, 20, 64, 46, 130, 28]]].forEach(([c, v], i) => p.en(land(...v), [c, C.pine], { lv: 0.32 + i * 0.1, y0: -40 + i * 20, y1: 110 })); band(p, '20', 68, 44, C.pine);
  }],
  g500: ['penta', 'bronze', p => {
    sky(p, C.cream, C.amber, 'rings', 0, -6); [[88, C.sun], [70, C.lime], [52, C.leaf], [35, C.teal], [18, C.pine]].forEach(([r, c], i) => { const q = new Path2D(); for (let k = 0; k <= 80; k++) { const a = k / 80 * T, d = r * (1 + 0.1 * Math.sin(a * 3 + i * 0.6) + 0.05 * Math.cos(a * 5)); q.lineTo(Math.sin(a) * d, -Math.cos(a) * d - 16); } q.closePath(); p.en(q, c, { lv: 0.28 + i * 0.13, edge: 3 }); }); p.me(star(0, -17, 8, 3, 0.5), 1); band(p, '500', 66, 42);
  }],
  g1000: ['shield', 'silver', p => { sky(p, C.red, C.amber, 'rays', 0, 40); [[36, 0], [6, 1], [-24, 2]].forEach(([y, i]) => p.en(pg(-60 + i * 8, y + 16, 0, y - 26 + i * 4, 60 - i * 8, y + 16, 60 - i * 8, y - 6, 0, y - 50 + i * 4, -60 + i * 8, y - 6), [C.cream, C.sun], { lv: 0.6 + i * 0.1, edge: 4, y0: y - 46, y1: y + 16 })); band(p, '1000', 64, 38); }],
  t1000: ['circle', 'bronze', p => {
    sky(p, C.blue, C.ice, 'rays', 0, 10); mt(p, -58, -10, 60, 58, [C.leaf, C.pine], { lv: 0.36 }); mt(p, 62, -20, 60, 58, [C.leaf, C.pine], { lv: 0.36 }); p.en(land(-130, 58, -50, 50, 40, 56, 130, 48), [C.lime, C.leaf], { lv: 0.45, y0: 50, y1: 100 });
    const q = P('M-46 74 L-50 -34 C-48 -62 -20 -80 10 -76 C38 -72 52 -50 50 -24 L47 74Z'); p.en(q, ['#dbe5e8', '#64777e'], { lv: 0.7, edge: 5, y0: -78, y1: 74 }); p.eng('hatch', 0, 0, q); mt(p, 0, -58, 24, -22, [C.pine, '#063527'], { lv: 0.8, edge: 1.6 }); p.tx('1000', 0, 14, 36, { color: C.night }); p.ln(P('M-28 42 L28 42'), 4, 0.95);
  }],
  t1500: ['diamond', 'silver', p => {
    sky(p, C.violet, '#ffb09a', 'rays', 0, -30); p.en(circle(0, -36, 24), [C.cream, C.sun], { lv: 0.45, y0: -60, y1: -12 }); mt(p, -46, -10, 40, 40, [C.violet, C.plum], { lv: 0.44 }); mt(p, 46, -14, 40, 40, [C.violet, C.plum], { lv: 0.44 }); mt(p, 0, -34, 44, 40, ['#7f55d6', C.plum], { lv: 0.52, snow: 0.3 });
    const cl = (y, r, o) => { const q = new Path2D(); q.moveTo(-130, 130); q.lineTo(-130, y); for (let i = 0; i < 8; i++) q.arc(-119 + o + i * r * 1.6, y + (i % 2 ? 3 : -3), r, Math.PI, 0); q.lineTo(130, 130); q.closePath(); return q; }; p.en(cl(22, 19, 0), [C.white, '#ffc3d0'], { lv: 0.62, edge: 2.6, y0: 4, y1: 60 }); p.en(cl(40, 23, -14), [C.white, C.ice], { lv: 0.78, edge: 3, y0: 18, y1: 80 }); p.tx('1500', 0, 47, 34, { color: C.plum });
  }],
  t1900: ['burst', 'black', p => { sky(p, C.night, C.violet, 'rays', 0, -40); stars(p, [[-48, -48, 10], [-14, -72, 7], [48, -50, 11], [-74, -14, 6], [74, -12, 6], [24, -80, 5], [-28, -30, 5]]); mt(p, -48, 2, 48, 52, ['#5c8fe0', C.navy], { lv: 0.4, snow: 0.3 }); mt(p, 52, -4, 48, 52, ['#5c8fe0', C.navy], { lv: 0.4, snow: 0.3 }); mt(p, 0, -34, 54, 52, ['#8cc4f2', C.blue], { lv: 0.54, snow: 0.42 }); band(p, '1900', 70, 40, C.plum); }],
  r5: ['circle', 'bronze', p => { sky(p, C.lime, C.teal, 'speed'); p.en(pg(-130, 34, 130, 14, 130, 130, -130, 130), [C.orange, C.red], { lv: 0.4, edge: 3 }); [[46, 26], [60, 40]].forEach(([a, b]) => p.ln(P(`M-130 ${a} L130 ${b - 0}`), 2, 0.6)); p.ic('run', 0, -20, 124, { color: C.white, lv: 0.8 }); band(p, '5', 72, 44); }],
  r10: ['hex', 'silver', p => { sky(p, C.amber, C.red, 'speed'); [[-46, 54], [-26, 40], [-6, 50]].forEach(([y, w]) => p.en(pg(-110, y, -110 + w, y, -114 + w, y + 7, -110, y + 7), C.white, { lv: 0.7, edge: 1.6 })); p.ic('shoe', 12, -20, 142, { color: C.white, lv: 0.85 }); band(p, '10', 66, 46, C.wine); }],
  r21: ['scallop', 'gold', p => { sky(p, C.navy, C.blue, 'rays'); laurel(p, 80); p.en(circle(0, 0, 60), ['#59b8ff', C.navy], { lv: 0.45, edge: 5, y0: -60, y1: 60 }); p.eng('rings', 0, 0, circle(0, 0, 58)); p.tx('21.1', 0, 4, 54); }],
  r42: ['burst', 'gold', p => { sky(p, C.red, C.wine, 'rays'); laurel(p, 82); p.en(circle(0, 0, 64), [C.coal, C.wine], { lv: 0.45, edge: 6, y0: -64, y1: 64 }); p.eng('rays', 0, 0, circle(0, 0, 62)); p.tx('42.2', 0, 6, 54); [-20, 0, 20].forEach((x, i) => p.me(star(x, i % 2 ? -42 : -36, i % 2 ? 9 : 7), 0.95)); }],
  b30: ['gear', 'bronze', p => { sky(p, C.sky, C.ice, 'speed'); mt(p, -50, -40, 60, 24, ['#2fae94', C.teal], { lv: 0.36 }); mt(p, 44, -54, 64, 24, ['#2fae94', C.teal], { lv: 0.36 }); p.en(land(-130, 22, 130, 22), [C.lime, C.leaf], { lv: 0.42, y0: 22, y1: 90 }); p.ic('bike', 0, -8, 146, { color: C.red, lv: 0.88 }); band(p, '30', 70, 44); }],
  b100: ['gear', 'silver', p => { sky(p, C.sky, C.navy, 'rings'); wheel(p, [C.cream, C.sun]); p.tx('100', 0, 3, 42, { color: C.navy }); }],
  b200: ['gear', 'gold', p => { sky(p, C.violet, C.night, 'rays'); wheel(p, [C.orange, C.wine]); p.tx('200', 0, 3, 42); }],
  w10: ['square', 'bronze', p => { sky(p, C.pink, C.cream, 'waves'); p.en(P('M-60 110 C-10 60 -70 20 0 -10 C40 -30 20 -60 40 -110 L90 -110 C70 -50 90 -20 50 10 C10 40 60 70 40 110Z'), [C.white, C.cream], { lv: 0.42, edge: 3 }); p.ic('steps', 0, -22, 116, { color: C.violet, lv: 0.85 }); band(p, '10', 62, 46, C.plum); }],
  sunrise: ['circle', 'gold', p => {
    sky(p, C.violet, '#ff8a5c', 'rays', 0, 16); for (let i = 0; i < 17; i++) { const a = (i - 8) * 0.19, w = 0.05, r = i % 2 ? 78 : 94; p.en(pg(Math.sin(a - w) * 46, 20 - Math.cos(a - w) * 46, Math.sin(a) * r, 20 - Math.cos(a) * r, Math.sin(a + w) * 46, 20 - Math.cos(a + w) * 46), [C.cream, C.sun], { lv: 0.5, edge: 1.8, y0: -80, y1: 0 }); }
    p.en(circle(0, 20, 42), [C.cream, C.amber], { lv: 0.6, edge: 5, y0: -22, y1: 40 }); mt(p, -60, 8, 66, 100, [C.red, C.wine], { lv: 0.6 }); mt(p, 62, 14, 66, 100, [C.red, C.wine], { lv: 0.6 }); mt(p, 0, 36, 78, 116, [C.violet, C.plum], { lv: 0.72 });
  }],
  sunset: ['circle', 'bronze', p => {
    sky(p, C.navy, C.orange, 'rays', 0, 10); p.en(circle(0, 6, 46), [C.sun, C.red], { lv: 0.5, edge: 4.5, y0: -40, y1: 20 }); const sea = land(-130, 12, 130, 12); p.en(sea, [C.blue, C.night], { lv: 0.5, y0: 12, y1: 100, edge: 3.5 }); p.eng('waves', 0, 0, sea); [[24, 40], [37, 30], [50, 38], [63, 22], [76, 12]].forEach(([y, w]) => { const q = new Path2D(); q.roundRect(-w, y - 3, w * 2, 6, 3); p.en(q, [C.sun, C.orange], { lv: 0.75, edge: 1.6 }); });
    p.en(P('M-26 -52 q9 -9 18 0 q9 -9 18 0 q-9 -3 -18 5 q-9 -8 -18 -5Z'), C.white, { lv: 0.8, edge: 1.4 }); p.en(P('M30 -68 q7 -7 14 0 q7 -7 14 0 q-7 -2 -14 4 q-7 -6 -14 -4Z'), C.white, { lv: 0.8, edge: 1.4 });
  }],
  night: ['oct', 'black', p => {
    sky(p, C.night, C.blue, 'rings', 34, -36); stars(p, [[-62, -52, 9], [-24, -72, 6], [-72, -6, 6], [-6, -36, 7], [80, 10, 6], [-38, -22, 5]]); p.en(P('M34 -74 A42 42 0 1 0 78 -18 A34 34 0 1 1 34 -74Z'), [C.cream, C.sun], { lv: 0.75, edge: 4, y0: -76, y1: 0 }); mt(p, -46, 0, 64, 72, [C.teal, '#07424a'], { lv: 0.46 }); mt(p, 50, 10, 64, 72, [C.teal, '#07424a'], { lv: 0.46 });
    p.en(land(-130, 62, 130, 58), [C.pine, C.coal], { lv: 0.55, y0: 58, y1: 100 }); p.en(pg(-34, 66, -4, 26, 26, 66), [C.orange, C.red], { lv: 0.75, edge: 4 }); p.en(pg(-12, 66, -3, 40, 8, 66), C.cream, { lv: 0.85, edge: 2 });
  }],
  newyear: ['scallop', 'gold', p => { sky(p, C.red, C.wine, 'rays'); for (let i = 0; i < 12; i++) { const a = i * T / 12; p.en(star(Math.sin(a) * 84, -Math.cos(a) * 84, 9, 5), C.sun, { lv: 0.7, edge: 1.4 }); } p.en(circle(0, 0, 68), [C.orange, C.red], { lv: 0.45, edge: 5, y0: -68, y1: 68 }); p.eng('waves', 0, 0, circle(0, 0, 66)); p.tx('1.1', 0, 5, 84); }],
  seasons: ['petal', 'silver', p => {
    [[[C.sky, C.leaf], 'sun', 42, -42, C.sun], [[C.amber, C.red], 'leaf', 42, 42, C.wine], [[C.sky, C.navy], 'snow', -42, 42, C.white], [[C.pink, '#d9487a'], 'flower', -42, -42, C.white]].forEach(([col, ic, x, y, ico], i) => { const q = new Path2D(), a = i * Math.PI / 2 - Math.PI / 2; q.moveTo(0, 0); q.arc(0, 0, 130, a, a + Math.PI / 2); q.closePath(); p.en(q, col, { lv: 0.35, edge: 5, y0: y - 50, y1: y + 50 }); p.eng('rings', x, y, q); p.ic(ic, x, y, 70, { color: ico, lv: 0.85 }); });
    p.en(circle(0, 0, 24), C.white, { lv: 0.6, edge: 5 }); mt(p, 0, -14, 17, 12, [C.leaf, C.pine], { lv: 0.8, edge: 1.4 });
  }],
  m100: ['hexUp', 'gold', p => { sky(p, C.teal, C.pine, 'rays'); const q = new Path2D(); q.roundRect(-66, -62, 132, 126, 18); p.en(q, [C.white, '#d5e2e5'], { lv: 0.55, edge: 6 }); p.en(P('M-66 -26 L-66 -44 Q-66 -62 -48 -62 L48 -62 Q66 -62 66 -44 L66 -26Z'), [C.orange, C.red], { lv: 0.65, edge: 4, y0: -62, y1: -26 }); [-32, 32].forEach(x => { const r = new Path2D(); r.roundRect(x - 6, -78, 12, 32, 6); p.me(r, 0.95); }); p.tx('100', 0, 22, 62, { color: C.navy }); }],
  s4: ['circle', 'bronze', p => { sky(p, C.sky, C.cream, 'rays', 0, 30); mt(p, -56, -10, 62, 60, ['#2fae94', C.teal], { lv: 0.34 }); mt(p, 60, -24, 62, 60, ['#2fae94', C.teal], { lv: 0.34 }); p.en(land(-130, 64, 0, 56, 130, 64), [C.lime, C.leaf], { lv: 0.4, y0: 56, y1: 100 }); [[56, 50, 19], [22, 39, 17], [-9, 29, 15], [-36, 19, 13]].forEach(([y, w, h], i) => stone(p, i % 2 ? 4 : -3, y, w, h, ['#c3d2d6', '#eadbc0', '#b7cdd6', '#f6ead8'][i])); }],
  s12: ['hexUp', 'silver', p => { sky(p, C.violet, '#ffa3b5', 'rays', 0, 40); p.en(circle(0, -34, 40), [C.cream, C.pink], { lv: 0.36, y0: -74, y1: 0 }); p.en(land(-130, 66, 0, 58, 130, 66), [C.violet, C.plum], { lv: 0.4, y0: 58, y1: 100 }); [[-60, 0.62], [60, 0.62], [0, 1]].forEach(([x, k]) => [[56, 36, 15], [30, 28, 13], [6, 21, 12], [-15, 14, 10]].forEach(([y, w, h], i) => stone(p, x + (i % 2 ? 2 : -2), 66 - (66 - y) * k, w * k, h * k, ['#c3d2d6', '#eadbc0', '#b7cdd6', '#fff1dc'][i]))); }],
  s26: ['shield', 'gold', p => { sky(p, C.sky, C.cream, 'rays', 0, -20); p.en(land(-130, 62, 130, 62), [C.lime, C.leaf], { lv: 0.4, y0: 60, y1: 100 }); p.en(P('M-12 76 L-8 10 L8 10 L12 76Z'), ['#a8663a', '#5e2d12'], { lv: 0.6, edge: 3 }); [[0, -42, 36], [-36, -16, 30], [36, -16, 30], [0, 4, 34]].forEach(([x, y, r], i) => p.en(circle(x, y, r), [C.lime, C.pine], { lv: 0.46 + i * 0.09, edge: 3, y0: y - r, y1: y + r })); [[-12, -48], [20, -34], [-42, -16], [42, -10], [2, 4], [-16, 16], [22, 14]].forEach(([x, y]) => p.en(circle(x, y, 7), [C.orange, C.red], { lv: 0.98, edge: 2, y0: y - 7, y1: y + 7 })); }],
  s52: ['burst', 'black', p => { sky(p, C.coal, C.night, 'rays'); for (let i = 0; i < 52; i++) { const a = i * T / 52, v = (r, d) => [Math.sin(a + d) * r, -Math.cos(a + d) * r]; p.en(pg(...v(66, -0.045), ...v(88, -0.045), ...v(88, 0.045), ...v(66, 0.045)), `hsl(${i * 360 / 52} 90% 55%)`, { lv: 0.6, edge: 1.4 }); } p.en(circle(0, 0, 60), [C.navy, C.night], { lv: 0.45, edge: 6 }); p.eng('rings', 0, 0, circle(0, 0, 58)); p.tx('52', 0, 4, 76); }],
  // ── 시작
  n25: ['hex', 'bronze', p => { sky(p, C.lime, C.pine, 'rays'); around(5, 74, (x, y) => p.me(star(x, y, 12), 0.95)); coin(p, '25', 66, [C.leaf, '#063527'], 56); }],
  n50: ['oct', 'silver', p => { sky(p, C.sky, C.teal, 'waves'); around(10, 82, (x, y, i, a) => p.en(put('M0 -13 L8 0 L0 13 L-8 0Z', x, y, 1, a * 180 / Math.PI), [C.white, C.ice], { lv: 0.8, edge: 2, y0: y - 12, y1: y + 12 })); coin(p, '50', 78, [C.teal, '#04403f'], 64, 'rays'); }],
  n200: ['gear', 'gold', p => { sky(p, C.orange, C.wine, 'rays'); laurel(p, 82); coin(p, '200', 56, [C.amber, C.red]); [-16, 0, 16].forEach((x, i) => p.me(star(x, i === 1 ? -40 : -36, 7), 0.95)); }],
  n365: ['burst', 'black', p => { sky(p, C.plum, C.night, 'rings'); around(12, 80, (x, y, i) => p.en(circle(x, y, 10), `hsl(${i * 30 + 200} 85% 60%)`, { lv: 0.75, edge: 2.4 })); coin(p, '365', 58, ['#6a45d0', C.night], 60, 'rays'); }],
  // ── 누적 거리
  d200: ['square', 'gold', p => { sky(p, C.violet, '#ff9e6b', 'rays', 0, 20); disc(p, 0, 8, 30); mt(p, -58, -22, 56, 40, [C.violet, C.plum], { lv: 0.42 }); mt(p, 58, -28, 56, 40, [C.violet, C.plum], { lv: 0.42 }); p.en(land(-130, 34, 130, 34), ['#7f55d6', C.plum], { lv: 0.44, y0: 34, y1: 90 }); p.en(P('M-5 34 L5 34 C14 48 24 62 36 92 L-36 92 C-24 62 -14 48 -5 34Z'), C.coal, { lv: 0.5, edge: 2.6 }); band(p, '200', 66, 44, C.plum); }],
  d2000: ['hexUp', 'gold', p => { sky(p, C.teal, C.navy, 'waves'); const q = P('M-96 40 C-60 -10 -30 70 0 10 C24 -40 50 40 96 -26'); p.ln(q, 26, 0.6); p.c.save(); p.c.strokeStyle = C.coal; p.c.lineWidth = 20; p.c.stroke(q); p.c.restore(); [-70, -34, 4, 40, 74].forEach((x, i) => p.en(circle(x, [22, 28, 4, -4, -8][i], 5), C.sun, { lv: 0.9, edge: 1.4 })); disc(p, 34, -50, 20); band(p, '2000', 66, 42, C.navy); }],
  d5000: ['circle', 'gold', p => { sky(p, C.navy, C.night, 'rings'); around(16, 78, (x, y, i, a) => p.me(put(i % 4 ? 'M-2 -8 L2 -8 L2 8 L-2 8Z' : 'M-4 -14 L4 -14 L4 10 L-4 10Z', x, y, 1, a * 180 / Math.PI), 0.9)); p.en(pg(0, -62, 15, 0, 0, 14, -15, 0), [C.orange, C.red], { lv: 0.85, edge: 3, y0: -62, y1: 14 }); p.en(pg(0, 62, 15, 0, 0, 14, -15, 0), [C.white, C.ice], { lv: 0.7, edge: 3 }); disc(p, 0, 0, 10, [C.sun, C.amber], 0.95); band(p, '5000', 66, 38, C.navy); }],
  d40075: ['burst', 'black', p => { sky(p, C.night, '#123a6b', 'rays'); stars(p, [[-72, -52, 8], [70, -56, 7], [-84, 20, 5], [86, 10, 6]]); const g = circle(0, -4, 60); p.en(g, ['#8fe0ff', C.blue], { lv: 0.5, edge: 6, y0: -64, y1: 56 }); p.en(P('M-20 -52 C4 -62 34 -50 40 -34 C30 -20 40 -8 22 -6 C10 8 -4 -6 -10 -16 C-30 -14 -40 -34 -20 -52Z'), [C.lime, C.leaf], { lv: 0.68, edge: 2.4, y0: -60, y1: 0 }); p.en(P('M16 14 C34 6 48 14 42 28 C34 42 18 40 14 28Z'), [C.lime, C.leaf], { lv: 0.68, edge: 2.4, y0: 10, y1: 40 }); p.en(P('M-48 8 C-34 2 -24 14 -28 26 C-34 36 -48 28 -48 8Z'), [C.lime, C.leaf], { lv: 0.68, edge: 2.4, y0: 2, y1: 34 }); p.ln(oval(0, -4, 88, 24, -0.4), 5, 0.9); p.ic('shoe', 66, -40, 34, { color: C.sun, lv: 0.98 }); band(p, '40075', 64, 32, C.night); }],
  // ── 누적 상승
  u4808: ['peak', 'silver', p => { sky(p, '#2b6fd0', C.ice, 'rays', 0, -30); mt(p, -52, -2, 44, 48, ['#7fb0d8', '#3e6c9c'], { lv: 0.36, snow: 0.6 }); mt(p, 50, -10, 48, 48, ['#7fb0d8', '#3e6c9c'], { lv: 0.36, snow: 0.6 }); p.en(P('M-52 48 C-40 0 -30 -34 0 -46 C24 -46 40 -10 54 48Z'), ['#ffffff', '#a9cbe6'], { lv: 0.55, edge: 3, y0: -46, y1: 48 }); p.ln(P('M-6 -40 C-2 -16 -14 0 -4 20 M14 -36 C22 -12 14 6 26 28'), 2.4, 0.75); band(p, '4808', 62, 40, C.blue); }],
  u5895: ['shield', 'gold', p => { sky(p, C.orange, '#ffd98a', 'rays', 34, -28); disc(p, 38, -40, 20, [C.cream, C.sun]); p.en(land(-130, 34, -60, 6, -26, -30, 26, -30, 60, 6, 130, 34), ['#7a5a8c', C.plum], { lv: 0.45, y0: -30, y1: 40 }); p.en(pg(-26, -30, 26, -30, 36, -16, 24, -8, 14, -16, 4, -4, -8, -14, -20, -4, -36, -16), C.white, { lv: 0.62, edge: 1.8 }); p.en(land(-130, 34, 130, 34), [C.amber, C.brown], { lv: 0.46, y0: 34, y1: 80 }); p.en(rr(-52, 6, 6, 36, 2), '#4a2a14', { lv: 0.7, edge: 1.4 }); p.en(oval(-50, 2, 30, 10), ['#5f8f3a', '#2c4d1c'], { lv: 0.75, edge: 2.2, y0: -8, y1: 12 }); band(p, '5895', 58, 36, C.wine); }],
  u20000: ['circle', 'black', p => { sky(p, C.night, '#2f8fe0', 'rays', 0, 110); stars(p, [[-50, -62, 8], [30, -74, 6], [64, -40, 7], [-76, -18, 5]]); p.ln(P('M-120 34 Q0 -20 120 34'), 5, 0.8); p.en(P('M-120 40 Q0 -12 120 40 L120 130 L-120 130Z'), ['#8fe0ff', C.blue], { lv: 0.45, edge: 3, y0: 0, y1: 80 }); p.en(P('M0 -58 C24 -58 34 -40 30 -22 C27 -8 12 2 8 10 L-8 10 C-12 2 -27 -8 -30 -22 C-34 -40 -24 -58 0 -58Z'), [C.white, '#ffb4a0'], { lv: 0.7, edge: 3.4, y0: -58, y1: 10 }); p.ln(P('M0 -58 L0 10 M-14 -54 C-22 -30 -10 -6 -4 10 M14 -54 C22 -30 10 -6 4 10'), 2, 0.8); p.en(rr(-7, 16, 14, 12, 3), [C.sun, C.brown], { lv: 0.9, edge: 2 }); band(p, '20000', 70, 34, C.navy); }],
  u100000: ['burst', 'black', p => { sky(p, '#05060f', C.plum, 'rays', 0, 100); stars(p, [[-60, -54, 9], [54, -64, 8], [76, -14, 6], [-80, 2, 6], [-22, -80, 5]]); p.en(P('M-130 60 Q0 6 130 60 L130 130 L-130 130Z'), ['#6fd0ff', C.navy], { lv: 0.42, edge: 4, y0: 20, y1: 90 }); p.en(P('M0 -78 C18 -60 20 -30 16 6 L-16 6 C-20 -30 -18 -60 0 -78Z'), [C.white, '#bcd0dc'], { lv: 0.72, edge: 3.6, y0: -78, y1: 6 }); p.en(P('M-16 -18 L-32 10 L-15 6Z'), C.red, { lv: 0.75, edge: 2.4 }); p.en(P('M16 -18 L32 10 L15 6Z'), C.red, { lv: 0.75, edge: 2.4 }); disc(p, 0, -36, 9, ['#9be4ff', C.blue], 0.92); p.en(P('M-11 9 L11 9 C10 24 4 30 0 42 C-4 30 -10 24 -11 9Z'), [C.sun, C.orange], { lv: 0.85, edge: 2, y0: 8, y1: 40 }); band(p, '100km', 64, 30, C.night); }],
  // ── 등산
  hn10: ['hex', 'bronze', p => { sky(p, C.sky, C.lime, 'rays', 0, 40); mt(p, -44, -20, 58, 60, ['#2fae94', C.teal], { lv: 0.36 }); mt(p, 44, -28, 58, 60, ['#2fae94', C.teal], { lv: 0.36 }); p.en(land(-130, 44, 130, 44), [C.lime, C.leaf], { lv: 0.42, y0: 44, y1: 100 }); p.ic('hike', 0, -10, 122, { color: C.white, lv: 0.85 }); band(p, '10', 68, 44, C.pine); }],
  hn50: ['hex', 'silver', p => { sky(p, C.amber, C.cream, 'rays', 0, -20); disc(p, 0, -30, 34, [C.cream, C.orange]); [[-50, 0.34], [50, 0.34], [0, 0.5]].forEach(([x, l]) => mt(p, x, x ? -14 : -40, 54, 44, x ? [C.orange, C.wine] : [C.red, C.wine], { lv: l })); flag(p, 0, -38, 30, [C.sun, C.amber]); band(p, '50', 64, 48, C.wine); }],
  hn100: ['peak', 'gold', p => { sky(p, C.night, '#e0607a', 'rays', 0, 10); stars(p, [[-34, -36, 6], [36, -40, 7]]); [[-62, 6, 40], [62, 6, 40], [-30, -18, 44], [30, -14, 44], [0, -46, 48]].forEach(([x, t, w], i) => mt(p, x, t, w, 50, i < 2 ? ['#d9607e', C.wine] : i < 4 ? ['#9a3f80', C.plum] : ['#7f55d6', C.plum], { lv: 0.34 + i * 0.06, snow: i === 4 ? 0.32 : 0 })); band(p, '100', 62, 44, C.plum); }],
  h30: ['shield', 'gold', p => { sky(p, C.navy, '#ffb09a', 'rays', 0, 0); disc(p, -38, -30, 18); [['#c98aa8', [-130, -10, -80, -30, -40, -6, 0, -34, 44, -8, 86, -30, 130, -6]], ['#8a5fa8', [-130, 10, -90, -8, -44, 16, 4, -10, 52, 14, 96, -4, 130, 14]], ['#4f3f88', [-130, 32, -70, 8, -20, 34, 34, 8, 76, 30, 130, 20]]].forEach(([c, v], i) => p.en(land(...v), [c, C.plum], { lv: 0.34 + i * 0.1, y0: -30 + i * 18, y1: 100 })); const q = P('M-84 34 C-50 10 -26 44 6 18 C36 -4 54 34 84 14'); p.c.save(); p.c.setLineDash([7, 6]); p.ln(q, 3.4, 0.98); p.c.restore(); band(p, '30', 60, 44, C.plum); }],
  g1500: ['shield', 'gold', p => { sky(p, C.violet, C.pink, 'rays', 0, 40); [[40, 0], [14, 1], [-12, 2], [-38, 3]].forEach(([y, i]) => p.en(pg(-62 + i * 8, y + 12, 0, y - 24 + i * 3, 62 - i * 8, y + 12, 62 - i * 8, y - 6, 0, y - 42 + i * 3, -62 + i * 8, y - 6), [C.white, '#ffd0dc'], { lv: 0.55 + i * 0.1, edge: 3.6, y0: y - 40, y1: y + 12 })); band(p, '1500', 66, 34, C.plum); }],
  t500: ['circle', 'bronze', p => { sky(p, '#4fc0ee', C.ice, 'rays', 0, 0); cloud(p, -46, -46, 0.8); cloud(p, 50, -58, 0.6); mt(p, 0, -44, 84, 58, [C.lime, C.leaf], { lv: 0.42 }); tree(p, -46, 60, 42); tree(p, 46, 62, 48); tree(p, -22, 64, 34); flag(p, 0, -42, 28); band(p, '500', 70, 42, C.pine); }],
  // ── 달리기
  r3: ['circle', 'bronze', p => { sky(p, C.sun, C.amber, 'speed'); p.en(oval(0, 30, 120, 40), [C.orange, C.red], { lv: 0.4, edge: 4, y0: -10, y1: 70 }); p.ln(oval(0, 30, 100, 28), 2.4, 0.7); p.ic('shoe', 0, -22, 122, { color: C.white, lv: 0.85 }); band(p, '3', 70, 46, C.wine); }],
  r15: ['hex', 'silver', p => { sky(p, C.sky, C.violet, 'speed'); for (let i = 0; i < 4; i++) p.en(pg(-130, 2 + i * 17, 130, -20 + i * 17, 130, -9 + i * 17, -130, 13 + i * 17), i % 2 ? C.violet : '#ff7ea6', { lv: 0.42, edge: 2 }); p.ic('run', 4, -16, 130, { color: C.white, lv: 0.86 }); band(p, '15', 66, 46, C.plum); }],
  r30: ['burst', 'gold', p => { sky(p, C.teal, C.night, 'speed'); p.en(P('M-20 -84 L36 -84 L8 -22 L46 -22 L-30 72 L-8 4 L-44 4Z'), [C.sun, C.orange], { lv: 0.6, edge: 5, y0: -84, y1: 72 }); p.tx('30', 0, 6, 80); }],
  rn50: ['scallop', 'gold', p => { sky(p, C.pink, C.red, 'rings'); around(12, 82, (x, y) => p.me(circle(x, y, 5), 0.9)); p.en(circle(0, 0, 70), [C.orange, C.wine], { lv: 0.42, edge: 5, y0: -70, y1: 70 }); p.eng('speed', 0, 0, circle(0, 0, 68)); p.ic('run', 0, -18, 84, { color: C.white, lv: 0.88 }); p.tx('50', 0, 40, 40); }],
  // ── 걷기
  w5: ['square', 'bronze', p => { sky(p, C.sky, C.cream, 'rays', 40, -50); disc(p, 46, -48, 18); p.en(land(-130, 20, -40, 4, 50, 18, 130, 6), [C.lime, C.leaf], { lv: 0.4, y0: 4, y1: 90 }); p.en(P('M-14 100 C10 70 -50 50 -10 30 C20 16 20 14 14 10 L24 10 C34 22 60 30 30 48 C10 62 50 76 34 100Z'), C.cream, { lv: 0.52, edge: 2.6 }); tree(p, -58, 34, 52); tree(p, 60, 40, 44); petals(p, -28, 52, 8); petals(p, 54, 58, 7); band(p, '5', 68, 44, C.pine); }],
  w20: ['square', 'silver', p => { sky(p, '#ffb0c0', C.violet, 'rays', 0, 20); mt(p, 0, -50, 90, 46, ['#b98ae0', C.violet], { lv: 0.36 }); p.en(land(-130, 34, 130, 34), ['#8a5fd0', C.plum], { lv: 0.4, y0: 34, y1: 90 }); p.ic('walk', 0, -8, 128, { color: C.white, lv: 0.86 }); band(p, '20', 66, 46, C.plum); }],
  w30: ['square', 'gold', p => { sky(p, C.teal, C.night, 'rings', 0, -20); [[-52, 44, -24], [-30, 8, 18], [-2, -22, -16], [30, -52, 20]].forEach(([x, y, a], i) => { p.en(put('M0 -20 C10 -20 13 -10 10 0 C8 6 8 8 8 10 L-8 10 C-8 6 -10 2 -11 -4 C-13 -14 -9 -20 0 -20Z', x, y, 0.95, a + 28), [C.cream, C.sun], { lv: 0.7, edge: 2.4, y0: y - 20, y1: y + 10 }); p.en(put('M-8 14 L8 14 L7 22 C6 28 -6 28 -7 22Z', x, y, 0.95, a + 28), [C.sun, C.amber], { lv: 0.7, edge: 2.4, y0: y + 12, y1: y + 28 }); }); p.tx('30', 34, 22, 56); }],
  wn50: ['petal', 'gold', p => { sky(p, C.lime, C.teal, 'rays'); around(8, 76, (x, y, i) => petals(p, x, y, 14, i % 2 ? [C.white, C.pink] : [C.cream, C.sun], i % 2 ? C.sun : C.orange)); p.en(circle(0, 0, 56), [C.leaf, C.pine], { lv: 0.45, edge: 5, y0: -56, y1: 56 }); p.eng('rings', 0, 0, circle(0, 0, 54)); p.ic('steps', 0, -16, 58, { color: C.white, lv: 0.9 }); p.tx('50', 0, 30, 36); }],
  // ── 자전거
  b50: ['gear', 'bronze', p => { sky(p, C.lime, C.teal, 'rays'); wheel(p, [C.leaf, C.pine]); p.tx('50', 0, 3, 54); }],
  b150: ['gear', 'silver', p => { sky(p, C.amber, C.red, 'speed'); mt(p, -40, -44, 70, 30, [C.orange, C.wine], { lv: 0.36 }); mt(p, 50, -30, 60, 30, [C.orange, C.wine], { lv: 0.36 }); p.en(land(-130, 28, 130, 28), [C.coal, '#2b363b'], { lv: 0.42, y0: 28, y1: 80 }); p.ic('ride', 0, -10, 138, { color: C.white, lv: 0.88 }); band(p, '150', 70, 42, C.wine); }],
  b300: ['gear', 'black', p => { sky(p, '#ff5f7a', C.night, 'rays'); wheel(p, ['#ff5f7a', C.plum]); p.tx('300', 0, 3, 42); around(6, 62, (x, y) => p.me(star(x, y, 7), 0.98)); }],
  bu1000: ['gear', 'silver', p => { sky(p, C.sky, C.ice, 'rays', 0, -40); p.en(land(-130, 60, -84, 50, 0, -70, 84, 50, 130, 60), [C.leaf, C.pine], { lv: 0.4, y0: -70, y1: 60 }); const q = P('M-80 46 L58 40 L-44 18 L36 2 L-24 -16 L18 -32 L0 -54'); p.ln(q, 15, 0.62); p.c.save(); p.c.strokeStyle = '#263238'; p.c.lineWidth = 10; p.c.stroke(q); p.c.restore(); flag(p, 0, -54, 26); band(p, '1000', 70, 36, C.pine); }],
  bu2000: ['gear', 'gold', p => { sky(p, C.white, '#ffd9d9', 'speed'); around(14, 78, (x, y) => p.en(circle(x, y, 9), C.red, { lv: 0.6, edge: 2 })); [[-32, -44], [32, -44]].forEach(([x, y]) => p.en(circle(x, y, 9), C.red, { lv: 0.6, edge: 2 })); mt(p, 0, -58, 62, 26, [C.red, C.wine], { lv: 0.5, snow: 0.34 }); band(p, '2000', 56, 42, C.wine); }],
  bn50: ['gear', 'gold', p => { sky(p, C.navy, C.blue, 'rays'); laurel(p, 80); p.en(circle(0, 0, 64), ['#59b8ff', C.navy], { lv: 0.45, edge: 5, y0: -64, y1: 64 }); p.eng('speed', 0, 0, circle(0, 0, 62)); p.ic('bike', 0, -14, 88, { color: C.sun, lv: 0.9 }); p.tx('50', 0, 36, 38); }],
  // ── 때와 계절
  moon: ['circle', 'silver', p => { sky(p, C.night, '#31549a', 'rings', 0, -20); disc(p, 0, -24, 48, [C.white, '#e8d9a0'], 0.5); [[-16, -38, 9], [16, -14, 7], [-4, -4, 5], [20, -42, 5]].forEach(([x, y, r]) => p.en(circle(x, y, r), '#d8c88c', { lv: 0.42, edge: 1 })); stars(p, [[-72, -44, 7], [74, -36, 8], [-64, 6, 5]]); p.en(land(-130, 44, 130, 44), ['#16305c', C.night], { lv: 0.5, y0: 44, y1: 100 }); [[-80, 26, 20], [-56, 44, 16], [-34, 30, 18], [34, 38, 16], [54, 22, 18], [78, 40, 20]].forEach(([x, h, w]) => { p.en(rr(x - w / 2, 50 - h, w, h + 30, 2), ['#24457c', C.night], { lv: 0.58, edge: 1.8 }); for (let k = 0; k < 2; k++) p.en(rr(x - 4, 56 - h + k * 11, 8, 5, 1), C.sun, { lv: 0.75, edge: 0 }); }); p.ic('run', 0, 52, 62, { color: C.sun, lv: 0.95 }); }],
  leap: ['diamond', 'black', p => { sky(p, C.sun, C.teal, 'rays', 0, -14); p.en(P('M-3 -10 C2 20 -6 50 -14 80 L-4 80 C4 50 8 20 5 -10Z'), C.leaf, { lv: 0.5, edge: 2 }); [45, 135, 225, 315].forEach(d => p.en(put('M0 0 C-10 -12 -30 -20 -28 -36 C-26 -50 -6 -52 0 -38 C6 -52 26 -50 28 -36 C30 -20 10 -12 0 0Z', 0, -14, 0.94, d), [C.lime, '#1f8a4c'], { lv: 0.6, edge: 3.4, y0: -64, y1: 36 })); p.tx('2.29', 0, 48, 34); }],
  mar1: ['circle', 'silver', p => { sky(p, '#e8f4fb', C.ice, 'rays'); p.en(land(-130, 30, 130, 30), [C.white, '#cfdde2'], { lv: 0.36, y0: 30, y1: 100 }); p.en(circle(0, -22, 44), [C.blue, C.navy], { lv: 0.6, edge: 3.4, y0: -40, y1: 22 }); /* 국기의 태극: 빨강이 위, 왼쪽에서 부풀고 33.7도 기울어 있다. */ p.en(put('M44 0 A44 44 0 0 0 -44 0 A22 22 0 0 0 0 0 A22 22 0 0 1 44 0Z', 0, -22, 1, 33.69), [C.red, '#c01832'], { lv: 0.6, edge: 3.4, y0: -66, y1: 0 }); [[-78, -48], [78, -48], [-82, 6], [82, 6]].forEach(([x, y]) => petals(p, x, y, 13, [C.white, '#ffc4d4'])); pageOf(p, 52, '3.1', C.navy); }],
  aug15: ['circle', 'gold', p => { sky(p, C.sky, C.cream, 'rays', 0, -16); around(8, 74, (x, y, i) => petals(p, x * 1.04, y * 1.04, i % 2 ? 11 : 15, [C.white, '#f59ac0'], C.red)); p.en(put('M0 6 C-14 -20 -44 -34 -64 -28 C-52 -22 -52 -12 -44 -6 C-36 4 -22 8 -12 12 L-22 26 L0 18 L26 14 L14 6 C30 -2 40 -18 44 -40 C26 -36 10 -18 0 6Z', 4, -14, 0.95), C.white, { lv: 0.72, edge: 3 }); pageOf(p, 46, '8.15', C.red); }],
  oct9: ['square', 'gold', p => { sky(p, C.wine, '#3c0b1e', 'waves'); p.en(rr(-64, -70, 128, 100, 6), [C.cream, '#e6cf98'], { lv: 0.5, edge: 4, y0: -70, y1: 30 }); p.ln(P('M-32 -66 L-32 26 M0 -66 L0 26 M32 -66 L32 26'), 1.2, 0.6); ['ㄱ', 'ㄴ', 'ㅁ', 'ㅅ', 'ㅇ', 'ㅏ', 'ㅗ', 'ㅣ'].forEach((s, i) => p.tx(s, -48 + (i % 4) * 32, i < 4 ? -44 : 0, 27, { color: C.coal })); pageOf(p, 58, '10.9', C.wine); }],
  xmas: ['hexUp', 'gold', p => { sky(p, C.navy, '#2e6f8f', 'rings', 0, -60); [[-60, -40], [58, -48], [-74, 6], [72, 10], [-40, -66], [36, -74]].forEach(([x, y], i) => p.en(circle(x, y, i % 2 ? 3 : 4.5), C.white, { lv: 0.85, edge: 0 })); p.en(land(-130, 46, 0, 38, 130, 46), [C.white, '#bcd8ea'], { lv: 0.45, y0: 38, y1: 100 }); tree(p, 0, 54, 122, ['#2f9f5b', '#0a4a32'], 0.62); [[-14, 20, C.red], [16, 26, C.sun], [0, 0, C.sky], [-12, -14, C.sun], [12, -18, C.red], [0, -36, C.pink]].forEach(([x, y, c]) => p.en(circle(x, y, 5.5), c, { lv: 0.98, edge: 1.6 })); p.me(star(0, -70, 14), 1); pageOf(p, 66, '12.25', C.red); }],
  week7: ['circle', 'silver', p => { sky(p, C.teal, C.navy, 'rays'); ['월', '화', '수', '목', '금', '토', '일'].forEach((s, i) => { const a = i * T / 7, x = Math.sin(a) * 65, y = -Math.cos(a) * 65; p.en(circle(x, y, 23), [[C.sun, C.amber], [C.orange, C.red], [C.sky, C.blue], [C.lime, C.leaf], [C.cream, C.sun], ['#c08a5a', C.brown], [C.pink, C.red]][i], { lv: 0.6, edge: 3.6, y0: y - 23, y1: y + 23 }); p.tx(s, x, y + 1, 25, { color: C.coal }); }); p.tx('7', 0, 4, 58); }],
  months12: ['burst', 'gold', p => { sky(p, C.night, C.navy, 'rays'); for (let i = 0; i < 12; i++) { const a = i * T / 12, v = (r, d) => [Math.sin(a + d) * r, -Math.cos(a + d) * r]; p.en(pg(...v(46, -0.23), ...v(92, -0.245), ...v(92, 0.245), ...v(46, 0.23)), ['#bfe6ff', '#8ccfff', '#ffb3c8', '#ff8fb0', '#b7dd4f', '#5cb85c', '#19a87c', '#1f9fd8', '#ffc21f', '#ff8a2a', '#c0502a', '#e8f6ff'][i], { lv: 0.5, edge: 2.4 }); p.tx(String(i + 1), ...v(71, 0), 21, { color: C.night }); } p.en(circle(0, 0, 42), [C.navy, C.night], { lv: 0.6, edge: 5 }); p.ic('sun', 0, -2, 54, { color: C.sun, lv: 0.95 }); }],
  // ── 꾸준함
  day3: ['penta', 'bronze', p => { sky(p, C.sky, C.teal, 'rays', 0, 20); [[-46, 18, 22], [0, 2, 28], [46, 18, 22]].forEach(([x, y, r], i) => { p.en(put('M0 -34 C10 -20 26 -8 22 14 C18 30 -18 30 -22 14 C-26 0 -10 -8 -12 -20 C-6 -18 -2 -24 0 -34Z', x, y - 8, r / 26), [C.sun, C.red], { lv: 0.62, edge: 3, y0: y - 40, y1: y + 24 }); p.en(put('M0 -6 C6 2 12 6 9 14 C6 20 -6 20 -9 14 C-12 6 -4 2 0 -6Z', x, y, r / 26), C.cream, { lv: 0.8, edge: 1.4 }); }); band(p, '3일', 66, 34, C.navy); }],
  day7: ['penta', 'silver', p => { sky(p, C.violet, C.night, 'rays', 0, 0); p.en(put('M0 -78 C20 -48 58 -26 50 26 C42 66 -42 66 -50 26 C-58 -6 -24 -20 -28 -50 C-14 -46 -4 -58 0 -78Z', 0, 0, 0.92), [C.sun, C.red], { lv: 0.5, edge: 5, y0: -72, y1: 56 }); p.en(put('M0 -26 C14 -6 30 6 26 30 C20 50 -20 50 -26 30 C-30 10 -10 -2 0 -26Z', 0, 4, 0.92), [C.cream, C.amber], { lv: 0.66, edge: 3, y0: -20, y1: 48 }); band(p, '7일', 66, 38, C.plum); }],
  day30: ['burst', 'gold', p => { sky(p, C.red, '#3c0b1e', 'rays'); around(30, 84, (x, y, i) => p.en(circle(x, y, 5.6), i % 5 ? C.sun : C.white, { lv: 0.85, edge: 1.4 })); p.en(put('M0 -78 C20 -48 58 -26 50 26 C42 66 -42 66 -50 26 C-58 -6 -24 -20 -28 -50 C-14 -46 -4 -58 0 -78Z', 0, 2, 0.92), [C.sun, C.orange], { lv: 0.5, edge: 5, y0: -70, y1: 60 }); p.tx('30', 0, 20, 54); }],
  s104: ['burst', 'black', p => { sky(p, C.night, C.pine, 'rays'); for (let k = 0; k < 2; k++) around(26, k ? 84 : 68, (x, y, i, a) => p.en(put('M0 -8 L6 0 L0 8 L-6 0Z', x, y, 1, a * 180 / Math.PI), `hsl(${(i * 14 + k * 40) % 360} 85% 58%)`, { lv: 0.7, edge: 1.4 })); coin(p, '104', 48, [C.teal, C.night], 54); }],
  m200: ['hexUp', 'silver', p => { sky(p, C.blue, C.night, 'rays'); p.en(rr(-66, -62, 132, 126, 18), [C.white, '#d5e2e5'], { lv: 0.55, edge: 6 }); p.en(P('M-66 -26 L-66 -44 Q-66 -62 -48 -62 L48 -62 Q66 -62 66 -44 L66 -26Z'), [C.sky, C.blue], { lv: 0.65, edge: 4, y0: -62, y1: -26 }); [-32, 32].forEach(x => p.me(rr(x - 6, -78, 12, 32, 6), 0.95)); p.tx('200', 0, 22, 62, { color: C.navy }); }],
  m300: ['hexUp', 'black', p => { sky(p, C.violet, C.night, 'rays'); p.en(rr(-66, -62, 132, 126, 18), ['#2a3440', C.coal], { lv: 0.55, edge: 6 }); p.en(P('M-66 -26 L-66 -44 Q-66 -62 -48 -62 L48 -62 Q66 -62 66 -44 L66 -26Z'), [C.sun, C.orange], { lv: 0.65, edge: 4, y0: -62, y1: -26 }); [-32, 32].forEach(x => p.me(rr(x - 6, -78, 12, 32, 6), 0.95)); p.tx('300', 0, 22, 62, { color: C.sun }); }],
  y1000: ['circle', 'gold', p => { sky(p, C.sun, C.orange, 'rays'); around(12, 82, (x, y, i, a) => p.en(put('M0 -12 L9 6 L-9 6Z', x, y, 1, a * 180 / Math.PI), [C.white, C.cream], { lv: 0.75, edge: 2 })); p.en(circle(0, 0, 64), [C.red, C.wine], { lv: 0.45, edge: 6, y0: -64, y1: 64 }); p.eng('waves', 0, 0, circle(0, 0, 62)); p.tx('1000', 0, 0, 46); p.ln(P('M-30 28 L30 28'), 4, 0.95); }],
  // ── 코스 모으기
  c1: ['circle', 'bronze', p => { sky(p, C.sky, C.ice, 'rays'); mt(p, 40, -46, 60, 20, [C.leaf, C.pine], { lv: 0.36 }); p.en(land(-130, 20, 130, 12), [C.lime, C.leaf], { lv: 0.4, y0: 12, y1: 100 }); const q = P('M-66 62 C-20 66 -10 30 -38 22 C-60 12 -10 0 14 8 C44 18 20 40 62 40'); p.c.save(); p.ln(q, 9, 0.7); p.c.strokeStyle = C.orange; p.c.lineWidth = 5; p.c.stroke(q); p.c.restore(); p.en(put('M0 0 C-10 -16 -26 -26 -26 -44 A26 26 0 0 1 26 -44 C26 -26 10 -16 0 0Z', -38, 22, 1), [C.orange, C.red], { lv: 0.7, edge: 4, y0: -50, y1: 22 }); p.en(circle(-38, -22, 11), C.white, { lv: 0.9, edge: 2.4 }); band(p, '첫 코스', 76, 28, C.pine); }],
  c5: ['hex', 'silver', p => { sky(p, C.teal, C.navy, 'rings'); [[-46, 24], [-22, -28], [22, -28], [46, 24], [0, 46]].forEach(([x, y], i, v) => { const [a, b] = v[(i + 1) % 5]; p.ln(P(`M${x} ${y} L${a} ${b}`), 5, 0.6); }); [[-46, 24], [-22, -28], [22, -28], [46, 24], [0, 46]].forEach(([x, y], i) => disc(p, x, y - 4, 19, [[C.lime, C.leaf], [C.sky, C.blue], [C.sun, C.amber], [C.pink, C.red], ['#b98ae0', C.violet]][i], 0.65)); p.tx('5', 0, 4, 58); }],
  c10: ['shield', 'gold', p => { sky(p, C.leaf, C.pine, 'rays', 0, -10); p.en(pg(-60, -44, -20, -58, 20, -44, 60, -58, 60, 26, 20, 40, -20, 26, -60, 40), [C.cream, '#f0d48a'], { lv: 0.5, edge: 4, y0: -58, y1: 40 }); p.ln(P('M-20 -58 L-20 26 M20 -44 L20 40'), 2, 0.7); p.en(P('M-60 10 C-40 -6 -10 20 20 0 C36 -10 46 -2 60 -14 L60 0 C46 12 36 4 20 14 C-10 34 -40 8 -60 24Z'), [C.sky, C.blue], { lv: 0.62, edge: 1.4 }); flag(p, 34, 8, 40); band(p, '10', 60, 42, C.pine); }],
  c25: ['oct', 'gold', p => { sky(p, C.amber, C.red, 'rays'); around(25, 82, (x, y, i) => p.en(circle(x, y, 6.5), [C.white, C.sun, C.lime, C.sky, C.pink][i % 5], { lv: 0.8, edge: 1.6 })); coin(p, '25', 78, [C.red, C.wine], 66, 'rays'); }],
  c50: ['burst', 'black', p => { sky(p, '#4b2fa8', C.night, 'rays'); laurel(p, 86); p.en(P('M-46 -58 L46 -58 C46 -14 34 16 8 24 L8 40 L26 46 L26 58 L-26 58 L-26 46 L-8 40 L-8 24 C-34 16 -46 -14 -46 -58Z'), ['#ffe08a', C.amber], { lv: 0.66, edge: 5, y0: -58, y1: 58 }); p.ln(P('M-46 -44 C-70 -44 -66 -4 -34 0 M46 -44 C70 -44 66 -4 34 0'), 7, 0.75); p.tx('50', 0, -20, 44, { color: C.plum }); }],
  gw10: ['shield', 'silver', p => { sky(p, '#4fb0e8', C.cream, 'rays', 0, -20); mt(p, -40, -40, 50, 10, ['#6fbf8a', C.pine], { lv: 0.4, snow: 0.3 }); mt(p, 36, -54, 56, 10, ['#5fae9a', C.navy], { lv: 0.46, snow: 0.35 }); water(p, 10, ['#5fd0f0', C.blue], 0.42); p.tx('10', 0, 30, 40); band(p, '강원', 64, 26, C.navy); }],
  gw25: ['hexUp', 'gold', p => { sky(p, C.orange, C.cream, 'rays', 0, 0); disc(p, 0, -20, 34, [C.cream, C.amber], 0.34); mt(p, -48, -40, 50, 14, ['#8a6fc0', C.plum], { lv: 0.42, snow: 0.3 }); mt(p, 48, -34, 50, 14, ['#8a6fc0', C.plum], { lv: 0.42, snow: 0.3 }); mt(p, 0, -66, 56, 14, ['#5b4aa0', C.night], { lv: 0.5, snow: 0.3 }); water(p, 14, ['#ff9a6a', C.wine], 0.4); p.tx('25', 0, 32, 40); band(p, '강원', 66, 26, C.plum); }],
  gwall: ['burst', 'black', p => { sky(p, '#123a6a', '#4fc0b0', 'rays', 0, 0); laurel(p, 88); mt(p, -34, -26, 42, 26, ['#8fd8c0', C.pine], { lv: 0.46, snow: 0.35 }); mt(p, 34, -20, 42, 26, ['#8fd8c0', C.pine], { lv: 0.46, snow: 0.35 }); mt(p, 0, -52, 50, 26, [C.white, '#3f8fc0'], { lv: 0.56, snow: 0.4 }); p.me(star(0, -66, 13), 1); p.en(P('M-62 26 C-40 16 -20 36 0 26 C20 16 40 36 62 26 L56 40 L-56 40Z'), ['#7fe0f4', C.blue], { lv: 0.66, edge: 2.4, y0: 20, y1: 40 }); band(p, '강원 완주', 66, 25, C.night); }],
  call: ['burst', 'black', p => { sky(p, C.wine, '#ff9e4a', 'rays', 0, 0); laurel(p, 90); p.en(circle(0, -8, 52), [C.sun, C.orange], { lv: 0.42, edge: 5, y0: -60, y1: 44 }); p.eng('rays', 0, -8, circle(0, -8, 50)); p.ln(P('M-24 26 C-44 4 10 8 -8 -14 C-20 -30 14 -34 20 -44'), 7, 0.8); p.me(circle(-24, 26, 7), 0.95); p.me(star(20, -46, 15), 1); band(p, '전국 완주', 68, 25, C.night); }],
  big3: ['hexUp', 'black', p => { sky(p, C.navy, '#ff9e6b', 'rays', 0, 30); disc(p, 0, 6, 34, [C.cream, C.orange], 0.36); mt(p, -46, -34, 44, 46, ['#59b8ff', C.navy], { lv: 0.5, snow: 0.4 }); mt(p, 48, -26, 44, 46, [C.lime, C.pine], { lv: 0.5, snow: 0.2 }); mt(p, 0, -66, 50, 46, [C.orange, C.wine], { lv: 0.62, snow: 0.3 }); [[-46, -52], [0, -84], [48, -44]].forEach(([x, y]) => p.me(star(x, y, 9), 1)); band(p, '3대 명산', 66, 28, C.night); }],
};

export function laurel(p, r) {
  for (const s of [-1, 1]) for (let i = 0; i < 9; i++) {
    const a = s * (0.35 + i * 0.29), x = Math.sin(a) * r, y = Math.cos(a) * r, q = new Path2D(), l = new Path2D();
    q.ellipse(0, 0, 5.5, 13, 0, 0, T); l.addPath(q, new DOMMatrix().translate(x, y).rotate(-a / D + s * 62)); p.me(l, 0.75);
  }
}
export function wheel(p, c) {
  for (let i = 0; i < 24; i++) { const a = i * T / 24, b = a + (i % 2 ? 0.5 : -0.5); p.ln(P(`M${Math.sin(b) * 40} ${-Math.cos(b) * 40} L${Math.sin(a) * 74} ${-Math.cos(a) * 74}`), 2, 0.6); }
  p.ln(circle(0, 0, 80), 9, 0.9); p.ln(circle(0, 0, 70), 3, 0.7); p.en(circle(0, 0, 45), c, { lv: 0.7, edge: 5, y0: -45, y1: 45 });
}
