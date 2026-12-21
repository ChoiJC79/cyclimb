// 3D 메달: 금속 테두리, 법랑, 요철, 빛 반사. 그림은 medal-art.js에 있다.
import * as T from './vendor/three.js';
import { ART as BASE, SHAPES, outline } from './medal-art.js';
import { COURSE_ART } from './medal-course-art.js';
import { ICONS } from './icons.js';

export const ART = { ...BASE, ...COURSE_ART };
const METAL = { gold: ['#ffd166', 0.2], silver: ['#f1f5f8', 0.18], bronze: ['#f0a877', 0.22], black: ['#8b98a3', 0.2] };
const SPAN = 240, TAU = Math.PI * 2;

/** 같은 그림을 색, 금속·거칠기, 높이, 새김의 네 장에 동시에 그린다. */
class Pen {
  constructor(size, shape, metal) {
    this.size = size; this.metal = metal;
    [this.c, this.m, this.h, this.g] = Array.from({ length: 4 }, () => {
      const el = document.createElement('canvas'); el.width = el.height = size;
      const x = el.getContext('2d', { willReadFrequently: true });
      x.scale(size / SPAN, size / SPAN); x.translate(SPAN / 2, SPAN / 2); x.lineJoin = x.lineCap = 'round'; x.textAlign = 'center'; x.textBaseline = 'middle';
      return x;
    });
    this.each(metal, 'M', 0.6, x => x.fillRect(-120, -120, 240, 240));
    this.g.fillStyle = '#808080'; this.g.fillRect(-120, -120, 240, 240);
    const clip = outline(shape, 6);
    for (const x of [this.c, this.m, this.h, this.g]) x.clip(clip);
  }
  /** three는 초록을 거칠기, 파랑을 금속성으로 읽는다. */
  each(color, kind, lv, f) {
    const v = Math.round(lv * 255);
    for (const [x, s] of [[this.c, color], [this.m, kind === 'M' ? 'rgb(0,74,255)' : 'rgb(0,92,52)'], [this.h, `rgb(${v},${v},${v})`]]) { x.fillStyle = x.strokeStyle = s; f(x); }
  }
  en(path, color, { lv = 0.35, edge = 2.4, y0 = -100, y1 = 100 } = {}) {
    if (Array.isArray(color)) { const g = this.c.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, color[0]); g.addColorStop(1, color[1]); color = g; }
    this.each(color, 'E', lv, x => x.fill(path));
    this.g.save(); this.g.fillStyle = '#808080'; this.g.fill(path); this.g.restore();
    if (edge) this.ln(path, edge, lv + 0.22);
  }
  me(path, lv = 0.85) { this.each(this.metal, 'M', Math.min(1, lv), x => x.fill(path)); }
  ln(path, w, lv = 0.8) { this.each(this.metal, 'M', Math.min(1, lv), x => { x.lineWidth = w; x.stroke(path); }); }
  tx(s, x0, y0, size, { color, lv = 0.95, plate } = {}) {
    const font = `800 ${size}px "Wanted Display", -apple-system, sans-serif`;
    this.c.font = font;
    if (plate) { const w = this.c.measureText(s).width + 22, q = new Path2D(); q.roundRect(x0 - w / 2, y0 - size * 0.72, w, size * 1.44, size * 0.42); this.en(q, '#0b1719', { lv: 0.62, edge: 3 }); }
    // 금속 글자는 어두운 틈을 둘러 밝은 바탕에서도 읽히게 한다.
    if (!color) this.each('#071012', 'E', lv - 0.35, x => { x.font = font; x.lineWidth = size * 0.15; x.strokeText(s, x0, y0); });
    this.each(color ?? (this.metal === METAL.black[0] ? '#eef3f6' : this.metal), color ? 'E' : 'M', lv, x => { x.font = font; x.fillText(s, x0, y0); });
  }
  ic(name, x0, y0, size, { color, lv = 0.85 } = {}) {
    const q = new Path2D(); q.addPath(new Path2D(ICONS[name]), new DOMMatrix().translate(x0 - size / 2, y0 - size / 2).scale(size / 256));
    if (color) return this.en(q, color, { lv, edge: 2.2 });
    this.each('#071012', 'E', lv - 0.35, x => { x.lineWidth = 6; x.stroke(q); });
    this.me(q, lv);
  }
  /** 법랑 아래 비쳐 보이는 가는 새김. */
  eng(kind, x0 = 0, y0 = 0, clip) {
    const x = this.g; x.save(); if (clip) x.clip(clip); x.lineWidth = 1.1;
    const line = (i, f) => { x.strokeStyle = i % 2 ? '#d8d8d8' : '#303030'; x.beginPath(); f(); x.stroke(); };
    if (kind === 'rays') for (let i = 0; i < 240; i++) line(i, () => { const a = i * TAU / 240; x.moveTo(x0 + Math.sin(a) * 6, y0 - Math.cos(a) * 6); x.lineTo(x0 + Math.sin(a) * 260, y0 - Math.cos(a) * 260); });
    if (kind === 'rings') for (let i = 1; i < 130; i++) line(i, () => x.arc(x0, y0, i * 1.6, 0, TAU));
    if (kind === 'waves') for (let i = 0; i < 150; i++) line(i, () => { for (let k = -120; k <= 120; k += 4) x.lineTo(k, -120 + i * 1.7 + 3 * Math.sin(k / 11 + (i >> 1) * 0.35)); });
    if (kind === 'hatch') for (let i = 0; i < 300; i++) line(i, () => { x.moveTo(-250 + i * 1.7, -120); x.lineTo(-130 + i * 1.7, 120); });
    if (kind === 'speed') for (let i = 0; i < 150; i++) line(i, () => { x.moveTo(-120, -140 + i * 1.9); x.lineTo(120, -170 + i * 1.9); });
    x.restore();
  }
}

function blur(src, n, r) {
  let a = src, b = new Float32Array(a.length);
  for (let pass = 0; pass < 4; pass++) {
    const step = pass % 2 ? n : 1, cross = pass % 2 ? 1 : n;
    for (let j = 0; j < n; j++) {
      let s = 0; const at = i => a[j * cross + Math.min(n - 1, Math.max(0, i)) * step];
      for (let i = -r; i <= r; i++) s += at(i);
      for (let i = 0; i < n; i++) { b[j * cross + i * step] = s / (2 * r + 1); s += at(i + r + 1) - at(i - r); }
    }
    [a, b] = [b, a === src ? new Float32Array(a.length) : a];
  }
  return a;
}
const height = x => { const d = x.getImageData(0, 0, x.canvas.width, x.canvas.width).data, o = new Float32Array(d.length / 4); for (let i = 0; i < o.length; i++) o[i] = d[i * 4] / 255; return o; };
function normals(h, n, k) {
  const el = document.createElement('canvas'); el.width = el.height = n; const x = el.getContext('2d'), im = x.createImageData(n, n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const q = j * n + i, dx = (h[i ? q - 1 : q] - h[i < n - 1 ? q + 1 : q]) * k, dy = (h[j < n - 1 ? q + n : q] - h[j ? q - n : q]) * k, l = 1 / Math.hypot(dx, dy, 1);
    im.data.set([(dx * l * 0.5 + 0.5) * 255, (dy * l * 0.5 + 0.5) * 255, (l * 0.5 + 0.5) * 255, 255], q * 4);
  }
  x.putImageData(im, 0, 0);
  return el;
}

function tex(el, srgb) { const t = new T.CanvasTexture(el); t.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace; t.anisotropy = 8; return t; }

/** 원을 따라 profile [안쪽 거리, z]을 돌린 입체. */
function sweep(shape, profile, seg = 360) {
  const r = SHAPES[shape], pos = [], idx = [], k = profile.length;
  const pt = a => [Math.sin(a) * r(a), Math.cos(a) * r(a)];
  for (let i = 0; i < seg; i++) {
    const a = i / seg * TAU, [x, y] = pt(a), [x1, y1] = pt(a + 0.004), [x0, y0] = pt(a - 0.004), l = Math.hypot(x1 - x0, y1 - y0), nx = -(y1 - y0) / l, ny = (x1 - x0) / l;
    for (const [d, z] of profile) pos.push(x + nx * d * (nx * x + ny * y > 0 ? -1 : 1), y + ny * d * (nx * x + ny * y > 0 ? -1 : 1), z);
    for (let j = 0; j < k - 1; j++) { const p = i * k + j, q = ((i + 1) % seg) * k + j; idx.push(p, p + 1, q, q, p + 1, q + 1); }
  }
  return geo(pos, idx);
}
function geo(pos, idx, uv) {
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); if (uv) g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals(); return g;
}
function disc(shape, inset, z, dome, side, seg = 240, rings = 12) {
  const r = SHAPES[shape], pos = [0, 0, z + dome * side], uv = [0.5, 0.5], idx = [];
  for (let k = 1; k <= rings; k++) for (let i = 0; i < seg; i++) { const a = i / seg * TAU, s = k / rings, d = (r(a) - inset) * s, x = Math.sin(a) * d, y = Math.cos(a) * d; pos.push(x, y, z + dome * side * (1 - s * s)); uv.push(0.5 + side * x / SPAN, 0.5 + y / SPAN); }
  for (let i = 0; i < seg; i++) { const n = (i + 1) % seg; idx.push(0, ...(side > 0 ? [1 + n, 1 + i] : [1 + i, 1 + n])); for (let k = 0; k < rings - 1; k++) { const a = 1 + k * seg + i, b = 1 + k * seg + n, c = a + seg, d = b + seg; idx.push(...(side > 0 ? [a, b, c, b, d, c] : [a, c, b, b, c, d])); } }
  return geo(pos, idx, uv);
}

function studio(renderer) {
  // 사진관처럼 어두운 방에 넓은 조명판을 두어 금속에 또렷한 반사가 생기게 한다.
  const s = new T.Scene(), box = (w, h, x, y, z, v, c = '#ffffff') => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(v), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  s.add(new T.Mesh(new T.BoxGeometry(40, 40, 40), new T.MeshBasicMaterial({ color: '#465157', side: T.BackSide })));
  box(18, 8, 0, 14, 8, 8); box(4, 18, -15, 2, 8, 6, '#eaf5ff'); box(3, 16, 15, 0, 6, 7, '#fff0da'); box(12, 3, 0, -14, 9, 2.2, '#ffd9b0');
  // 정면의 넓은 판: 평평한 글자와 법랑도 어둡게 묻히지 않는다.
  box(15, 9, 5, 6, 17, 2.7); box(9, 12, -9, 0, 16, 1.6); box(3, 14, 13, -3, 13, 3);
  const g = new T.PMREMGenerator(renderer), t = g.fromScene(s, 0.02).texture; g.dispose();
  return t;
}

function build(id, engraved, route, size) {
  const [shape, tier, draw] = ART[id], [metal, rough] = METAL[tier], p = new Pen(size, shape, metal), group = new T.Group();
  draw(p);
  const u = size / 1024, wide = blur(height(p.h), size, Math.max(1, Math.round(2 * u))), fine = blur(height(p.g), size, 1), met = p.m.getImageData(0, 0, size, size).data, mix = wide.map((v, i) => v + (met[i * 4 + 2] < 128 ? (fine[i] - 0.5) * 0.1 : 0));
  const env = 1.15, m = new T.MeshPhysicalMaterial({ color: metal, metalness: 1, roughness: rough, envMapIntensity: env, clearcoat: 0.4, clearcoatRoughness: 0.1 });
  const flat = new T.Vector2(1, 1);
  const face = new T.MeshPhysicalMaterial({ map: tex(p.c.canvas, true), metalnessMap: tex(p.m.canvas), roughnessMap: null, metalness: 1, roughness: 1, normalMap: tex(normals(mix, size, 9 * u)), normalScale: flat, clearcoat: 1, clearcoatRoughness: 0.06, clearcoatNormalMap: tex(normals(wide, size, 4.5 * u)), envMapIntensity: env });
  face.roughnessMap = face.metalnessMap;
  const rim = [[0, -5]]; for (let i = 0; i <= 14; i++) { const t = i / 14 * Math.PI; rim.push([4.6 - 4.6 * Math.cos(t), 6 + 5 * Math.sin(t)]); } rim.push([9.6, 4]);
  const back = [[9, -5]]; for (let i = 0; i <= 10; i++) { const t = i / 10 * Math.PI; back.push([4.2 + 4.2 * Math.cos(t), -5 - 3 * Math.sin(t)]); }
  // 뒷면: 이름과 날짜를 새긴 금속.
  const e = document.createElement('canvas'); e.width = e.height = size; const x = e.getContext('2d', { willReadFrequently: true });
  x.fillStyle = '#808080'; x.fillRect(0, 0, size, size); x.scale(size / SPAN, size / SPAN); x.translate(120, 120); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#1a1a1a'; x.strokeStyle = '#4a4a4a'; x.lineWidth = 2; x.stroke(outline(shape, 18));
  for (const [s, y, z] of engraved) { x.font = `800 ${z}px "Wanted Display", sans-serif`; x.fillText(s, 0, y, 150); }
  // 코스 메달 뒷면에는 실제 경로를 새긴다.
  if (route) { x.lineJoin = x.lineCap = 'round'; x.strokeStyle = '#1a1a1a'; x.lineWidth = 3.2; x.beginPath(); route.forEach(([a, b]) => x.lineTo(a, b)); x.stroke(); x.fillStyle = '#1a1a1a'; for (const [a, b] of [route[0], route.at(-1)]) { x.beginPath(); x.arc(a, b, 5, 0, TAU); x.fill(); } }
  const bh = blur(height(x), size, 1); for (let i = 0, r = 7; i < bh.length; i++) { r = (r * 16807) % 2147483647; if (i % 7 === 0) bh[i] += (r / 2147483647 - 0.5) * 0.02; }
  const bm = new T.MeshPhysicalMaterial({ color: metal, metalness: 1, roughness: rough + 0.16, envMapIntensity: env, normalMap: tex(normals(bh, size, 9 * u)) });
  group.add(new T.Mesh(sweep(shape, rim), m), new T.Mesh(sweep(shape, back), m), new T.Mesh(disc(shape, 8.6, 4, 3, 1), face), new T.Mesh(disc(shape, 8.6, -5, 1.5, -1), bm));
  m.side = T.DoubleSide;
  return group;
}

/** canvas에 메달 하나를 보여 준다. spin이면 한 바퀴 돌며 나타나고, 손가락으로 돌릴 수 있다. */
export async function showMedal(canvas, id, { engraved = [], route = null, spin = true, size = 1024, ratio = Math.min(3, devicePixelRatio) } = {}) {
  await document.fonts.load('800 40px "Wanted Display"', '가1').catch(() => {});
  const r = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true }), scene = new T.Scene(), cam = new T.PerspectiveCamera(24, 1, 10, 2000);
  r.toneMapping = T.NeutralToneMapping; r.toneMappingExposure = 0.92; r.setPixelRatio(ratio);
  const w = canvas.clientWidth || 300; r.setSize(w, w, false);
  cam.position.z = 600; scene.environment = studio(r);
  const sun = new T.DirectionalLight('#fff', 1.6); sun.position.set(-120, 220, 300); scene.add(sun);
  const medal = build(id, engraved, route, size); scene.add(medal);
  let ry = spin ? -Math.PI * 2 : -0.3, rx = 0.12, vy = 0, drag = null, raf = 0, dead = false, rest = -0.3;
  const draw = () => { medal.rotation.set(rx, ry, 0); r.render(scene, cam); };
  const loop = () => {
    if (dead) return;
    if (!drag) { ry += vy; vy *= 0.94; if (Math.abs(vy) < 0.05) { ry += (rest + Math.round((ry - rest) / Math.PI) * Math.PI - ry) * (Math.abs(vy) < 0.004 ? 0.07 : 0.02); } rx += (0.12 - rx) * 0.06; }
    draw(); raf = requestAnimationFrame(loop);
  };
  if (spin) { vy = 0.36; ry = rest - Math.PI * 2; }
  canvas.onpointerdown = e => { canvas.setPointerCapture(e.pointerId); drag = [e.clientX, e.clientY]; vy = 0; };
  canvas.onpointermove = e => { if (!drag) return; vy = (e.clientX - drag[0]) * 0.012; ry += vy; rx = Math.max(-0.7, Math.min(0.7, rx + (e.clientY - drag[1]) * 0.008)); drag = [e.clientX, e.clientY]; };
  canvas.onpointerup = canvas.onpointercancel = () => { drag = null; };
  if (spin === null) draw(); else loop();
  return {
    flip() { vy = 0; ry += Math.PI * 0.55; },
    pose(x, y) { rx = x; ry = y; draw(); },
    destroy() { dead = true; cancelAnimationFrame(raf); medal.children.forEach(m => { m.geometry.dispose(); for (const k of ['map', 'metalnessMap', 'normalMap', 'clearcoatNormalMap']) m.material[k]?.dispose(); m.material.dispose(); }); scene.environment.dispose(); r.dispose(); r.forceContextLoss(); },
  };
}
