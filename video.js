// 3D 영상. 카메라와 MP4 저장은 trail-flyover(MIT)가 하고, 여기서는 위성사진·글자·사진을 정한다.
import * as maplibregl from './vendor/maplibre-gl.mjs';
import { TrailFlyover, drawElevationProfile } from './vendor/flyover.js';
import { SPORTS, at, km, duration, pace, date } from './core.js';

export const SHAPES = { portrait: ['세로', 1080, 1920], landscape: ['가로', 1920, 1080], square: ['정사각형', 1080, 1080] };
// 2025년판은 CC BY-NC-SA 4.0이다. 개인 비상업용으로만 쓰고, 영상에도 출처를 남겨야 한다.
const CREDIT = 'EOxCloudless https://cloudless.eox.at by EOX IT Services GmbH', CREDIT2 = '(Contains modified Copernicus Sentinel data 2025) CC BY-NC-SA 4.0. Terrain Tiles: Mapzen, SRTM';
const SATELLITE = {
  id: 'sentinel2-2025', label: '위성', tiles: ['https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2025_3857/default/g/{z}/{y}/{x}.jpg'],
  tileSize: 256, maxzoom: 14, attribution: `${CREDIT} ${CREDIT2}`, hillshade: 0 /* 켜면 지도 조각 경계에 직선이 보인다 */, background: '#33433a', sharing: 'open',
  paint: { 'raster-saturation': 0.25, 'raster-contrast': 0.03, 'raster-brightness-min': 0.12 },
};

/** 사진 파일을 줄여서 찍은 시각과 함께 돌려준다. */
export async function readPhotos(files, an) {
  const out = [], from = an.points[0].t, to = an.points.at(-1).t;
  for (const f of [...files].slice(0, 8)) {
    let bmp = await createImageBitmap(f).catch(() => null);
    if (!bmp) continue;
    const s = Math.min(1, 1200 / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas');
    c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close();
    // ponytail: EXIF 구조를 풀지 않고 앞부분에서 날짜 모양의 글자를 찾는다. 다른 날짜가 먼저 나오는 사진이 있으면 제대로 된 해석기로 바꾼다.
    const head = new TextDecoder('latin1').decode(await f.slice(0, 262144).arrayBuffer());
    const m = head.match(/(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)/);
    const t = m ? new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]).getTime() : f.lastModified;
    out.push({ image: c, t: t >= from - 6e4 && t <= to + 6e4 ? Math.min(to, Math.max(from, t)) : null });
  }
  // 시각을 알 수 없는 사진은 경로에 고르게 나눈다.
  const lost = out.filter(p => p.t === null);
  lost.forEach((p, i) => { p.t = at(an, an.distance * (i + 1) / (lost.length + 1)).t; });
  return { photos: out.sort((a, b) => a.t - b.t), guessed: lost.length };
}

export function createFlyover(el, an, a, { shape = 'portrait', seconds = 30, photos = [] } = {}) {
  const [, width, height] = SHAPES[shape];
  const fly = new TrailFlyover(el, {
    maplibregl, output: { width, height }, basemap: SATELLITE, exaggeration: 1.3,
    // 휴대전화 메모리에 맞춰 보관하는 지도 조각을 줄인다.
    maxTileCacheSize: 160,
    colors: { trail: '#ff5a1f', casing: '#5a1d00', accent: '#ff7a3d' },
    flight: {
      // 무료 위성사진은 한 점이 10m라서, 산세가 보이고 흐리지 않을 만큼 카메라를 멀리 둔다.
      preset: 'drone', pitch: 64, rangeScale: 2.4, tipPosition: 0.55, duration: seconds, margins: { top: 0.16, bottom: shape === 'portrait' ? 0.24 : 0.34 },
      stops: photos.map(p => ({ time: p.t, duration: 2.2, data: p.image })),
    },
    strings: { statusPlanning: '경로를 계산하는 중', statusElevation: '지형을 받는 중', statusTiles: '위성사진을 받는 중', statusVideo: '영상을 만드는 중', statusImage: '사진을 만드는 중' },
    hud: (c, f) => drawHud(c, f, an, a),
  });
  const fonts = Promise.all([document.fonts.load('800 40px "Wanted Display"', '가1'), document.fonts.load('600 40px "Wanted Text"', '가1')]).catch(() => {});
  const ready = Promise.all([fonts, fly.load(an.points.map((p, i) => ({ lon: p.lon, lat: p.lat, ele: an.ele[i], time: p.t })), { title: a.name })]);
  return { fly, ready };
}

const FONT = '-apple-system, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';

function drawHud(c, f, an, a) {
  const { width: w, height: h, scale: u } = f, left = 64 * u, inner = w - 128 * u, bottom = h - 100 * u;
  const text = (s, x, y, size, bold, alpha = 1, max) => {
    c.font = `${bold ? '800' : '600'} ${size * u}px ${bold ? '"Wanted Display"' : '"Wanted Text"'}, ${FONT}`;
    c.fillStyle = `rgba(255,255,255,${alpha})`;
    if (max && c.measureText(s).width > max) { while (s.length > 1 && c.measureText(s + '…').width > max) s = s.slice(0, -1); s += '…'; }
    c.fillText(s, x, y);
    return x + c.measureText(s).width;
  };
  c.save();
  c.textAlign = 'left'; c.textBaseline = 'alphabetic';
  // 밝은 지형 위에서도 글자가 읽히도록 아래쪽을 어둡게 한다.
  const g = c.createLinearGradient(0, h, 0, h - 520 * u);
  g.addColorStop(0, 'rgba(0,0,0,.62)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g; c.fillRect(0, h - 520 * u, w, 520 * u);
  drawElevationProfile(c, f, { x: left, y: bottom - 130 * u, width: inner, height: 130 * u });

  const over = Math.min(1, Math.max(0, (f.t - (f.duration - 3)) / 0.6)), m = an.distance * f.progress, here = at(an, m), [v, unit] = pace(an.avg, a.sport);
  const rows = over > 0
    ? [['총 거리', km(an.distance), 'km'], ['누적 상승', an.gain.toFixed(0), 'm'], ['평균', v, unit]]
    : [['거리', km(m), 'km'], ['고도', here.ele.toFixed(0), 'm'], ['시간', duration((here.t - an.points[0].t) / 1000), '']];
  rows.forEach(([label, value, un], i) => {
    const x = left + inner * i / 3, al = over > 0 ? over : 1;
    text(label, x, bottom - 244 * u, 30, false, 0.85 * al);
    text(un, text(value, x, bottom - 172 * u, 64, true, al) + 8 * u, bottom - 172 * u, 32, true, al);
  });
  const ta = Math.max(over, Math.min(1, Math.max(0, 1 - (f.t - 2.4) / 0.6)));
  if (ta > 0) {
    c.shadowColor = `rgba(0,0,0,${0.6 * ta})`; c.shadowBlur = 14 * u;
    text(a.name, left, 190 * u, 76, true, ta, inner);
    text(`${date(a.start)} ${SPORTS[a.sport].title}`, left, 252 * u, 38, false, ta);
    c.shadowBlur = 0;
  }
  if (f.stop?.stop.data) {
    const img = f.stop.stop.data, s = Math.min(w * 0.7 / img.width, h * 0.42 / img.height), iw = img.width * s, ih = img.height * s, x = (w - iw) / 2, y = h * 0.07;
    c.globalAlpha = Math.max(0, Math.min(1, f.stop.elapsed / 0.35, f.stop.remaining / 0.35));
    c.shadowColor = 'rgba(0,0,0,.45)'; c.shadowBlur = 40 * u; c.shadowOffsetY = 14 * u;
    c.fillStyle = '#fff'; c.beginPath(); c.roundRect(x - 10 * u, y - 10 * u, iw + 20 * u, ih + 20 * u, 34 * u); c.fill();
    c.shadowColor = 'transparent';
    c.save(); c.beginPath(); c.roundRect(x, y, iw, ih, 26 * u); c.clip(); c.drawImage(img, x, y, iw, ih); c.restore();
    c.globalAlpha = 1;
  }
  text(CREDIT, left, h - 54 * u, 18, false, 0.85, inner);
  text(CREDIT2, left, h - 30 * u, 18, false, 0.85, inner);
  c.restore();
}
