// 메달 그림. 좌표는 가운데가 0,0이고 앞면 반지름이 약 100이다.
// p.en 법랑(색), p.me 금속 면, p.ln 금속 선, p.eng 법랑 아래의 새김, p.tx 글자, p.ic 아이콘.
import { ICONS } from './icons.js';

const T = Math.PI * 2, D = Math.PI / 180;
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
const P = s => new Path2D(s);
const circle = (x, y, r) => { const q = new Path2D(); q.arc(x, y, r, 0, T); return q; };
/** [x, y, x, y, ...]를 지나 아래까지 채운 땅. */
const land = (...v) => { const q = new Path2D(); q.moveTo(v[0], 130); for (let i = 0; i < v.length; i += 2) q.lineTo(v[i], v[i + 1]); q.lineTo(v.at(-2), 130); q.closePath(); return q; };
const pg = (...v) => { const q = new Path2D(); for (let i = 0; i < v.length; i += 2) q.lineTo(v[i], v[i + 1]); q.closePath(); return q; };
const star = (x, y, r, n = 5, k = 0.45) => { const q = new Path2D(); for (let i = 0; i < n * 2; i++) { const a = i * Math.PI / n, d = i % 2 ? r * k : r; q.lineTo(x + Math.sin(a) * d, y - Math.cos(a) * d); } q.closePath(); return q; };
const sky = (p, top, bottom, kind = 'rays', x = 0, y = 0) => { p.en(circle(0, 0, 140), [top, bottom], { edge: 0, lv: 0.25 }); p.eng(kind, x, y); };
const stars = (p, list) => list.forEach(([x, y, r]) => p.me(star(x, y, r, 4, 0.3), 0.7));
const stone = (p, x, y, w, h, c) => { const q = new Path2D(); q.ellipse(x, y, w, h, 0, 0, T); p.en(q, [c, '#4c5b60'], { lv: 0.55, y0: y - h, y1: y + h }); };
const number = (p, s, y, size, o) => p.tx(s, 0, y, size, o);
const C = { navy: '#0f2f66', night: '#0a1838', blue: '#1767c2', sky: '#5cbcf0', ice: '#d8f1ff', teal: '#0b8c86', pine: '#0b5b43', leaf: '#3f9c45', lime: '#9ccb3b', sun: '#ffc21f', amber: '#ff9414', orange: '#f4551a', red: '#d11f3a', wine: '#7d123c', pink: '#ff8fb0', violet: '#5b34a8', plum: '#33206e', white: '#f6fbff', cream: '#ffeec4', coal: '#12181c', stone: '#a9b8bb', brown: '#8a4b22' };

/** 빛을 받는 면과 그늘진 면으로 나눈 산. 눈 덮인 봉우리는 snow에 비율을 준다. */
function mt(p, x, top, w, base, [a, b], { snow = 0, lv = 0.5, edge = 2.4 } = {}) {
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
function band(p, s, y = 66, size = 34, c = '#0b1719') { p.en(pg(-130, y - size * 0.66, 130, y - size * 0.66, 130, 130, -130, 130), [c, '#050b0d'], { lv: 0.45, edge: 4, y0: y - size, y1: 104 }); p.tx(s, 0, y + 2, size); }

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
};

function laurel(p, r) {
  for (const s of [-1, 1]) for (let i = 0; i < 9; i++) {
    const a = s * (0.35 + i * 0.29), x = Math.sin(a) * r, y = Math.cos(a) * r, q = new Path2D(), l = new Path2D();
    q.ellipse(0, 0, 5.5, 13, 0, 0, T); l.addPath(q, new DOMMatrix().translate(x, y).rotate(-a / D + s * 62)); p.me(l, 0.75);
  }
}
function wheel(p, c) {
  for (let i = 0; i < 24; i++) { const a = i * T / 24, b = a + (i % 2 ? 0.5 : -0.5); p.ln(P(`M${Math.sin(b) * 40} ${-Math.cos(b) * 40} L${Math.sin(a) * 74} ${-Math.cos(a) * 74}`), 2, 0.6); }
  p.ln(circle(0, 0, 80), 9, 0.9); p.ln(circle(0, 0, 70), 3, 0.7); p.en(circle(0, 0, 45), c, { lv: 0.7, edge: 5, y0: -45, y1: 45 });
}
