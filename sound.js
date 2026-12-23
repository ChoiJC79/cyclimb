// 음성 안내와 음악. 아이폰의 speechSynthesis는 다른 소리를 멈추거나 줄이고 끌 방법이 없다(WebKit 278598). 그래서 미리 만든 음성을 섞어 낸다.
import * as store from './store.js';
import { CLIPS } from './voice.js';

/** ambient: 다른 앱의 음악과 섞인다. playback: 이 앱의 음악이 무음 모드와 꺼진 화면에서도 나온다. */
const session = t => { try { if (navigator.audioSession.type !== t) navigator.audioSession.type = t; } catch { /* iOS 16.3 이하 */ } };
session('ambient');

// ── 음성 안내

let ctx, pack, until = 0;
/** 아이폰은 화면을 누른 순간에만 소리를 허용한다. 전화 등으로 끊긴 뒤에도 다시 살린다. */
function unlock() {
  const A = window.AudioContext ?? window.webkitAudioContext;
  if (!A) return;
  ctx ??= new A();
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
  pack ??= fetch('voice.bin').then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).catch(e => { console.error(e); pack = null; });
}
for (const e of ['pointerup', 'click']) document.addEventListener(e, unlock, true);
document.addEventListener('visibilitychange', () => { if (!document.hidden && ctx) unlock(); });

/** 음성 조각을 차례로 낸다. 숫자는 쉬는 시간(초). 소리를 낼 수 없으면 false. */
export async function speak(keys) {
  if (!ctx) return false;
  // 이 앱의 음악이 멈춰 있으면 다른 앱의 음악이 나오고 있을 수 있다.
  session(player.playing ? 'playback' : 'ambient');
  unlock();
  const data = await pack;
  if (!data) return false;
  const parts = await Promise.all(keys.map(k => typeof k === 'number' ? k : ctx.decodeAudioData(data.slice(CLIPS[k][0], CLIPS[k][0] + CLIPS[k][1]))));
  for (let i = 0; ctx.state !== 'running' && i < 10; i++) await new Promise(r => setTimeout(r, 100));
  if (ctx.state !== 'running') return false;
  let t = Math.max(ctx.currentTime + 0.05, until);
  const from = t;
  for (const [f, d] of [[880, 0], [1318.5, 0.13]]) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = f; g.gain.setValueAtTime(0.22, t + d); g.gain.exponentialRampToValueAtTime(0.001, t + d + 0.35);
    o.connect(g).connect(ctx.destination); o.start(t + d); o.stop(t + d + 0.4);
  }
  t += 0.5;
  for (const p of parts) {
    if (typeof p === 'number') { t += p; continue; }
    const s = ctx.createBufferSource(); s.buffer = p; s.connect(ctx.destination); s.start(t); t += p.duration;
  }
  const end = until = t + 0.2;
  // 음악은 멈추지 않고 잠깐 줄이기만 한다. 아이폰은 웹에서 음량을 바꾸지 못해 그대로 나온다.
  setTimeout(() => { audio.volume = 0.35; }, (from - ctx.currentTime) * 1000);
  setTimeout(() => { if (until === end) audio.volume = 1; }, (until - ctx.currentTime) * 1000 + 50);
  return true;
}

// ── 음악. 곡은 이 폰 안(IndexedDB)에만 둔다.

const audio = new Audio();
const urls = new Map();
let order = [], failed = 0;
export const player = {
  songs: [], id: null, shuffle: false, error: '', onchange: () => {},
  get playing() { return !audio.paused && !audio.ended; },
  get song() { return player.songs.find(s => s.id === player.id); },
};
const changed = () => player.onchange();

async function link(id) {
  const b = await store.get(`song-${id}`);
  if (urls.has(id)) URL.revokeObjectURL(urls.get(id));
  if (b) urls.set(id, URL.createObjectURL(b instanceof Blob ? b : new Blob([b.data], { type: b.type })));
}
function reorder() {
  order = player.songs.map(s => s.id);
  if (player.shuffle) for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
}
/** 누른 순간에 바로 재생할 수 있도록 곡의 주소를 미리 만들어 둔다. */
export async function loadSongs(shuffle) {
  player.songs = await store.get('songs') ?? [];
  player.shuffle = shuffle;
  await Promise.all(player.songs.map(s => link(s.id)));
  reorder(); player.id = order[0] ?? null; changed();
}
export async function addSongs(files) {
  const bad = [];
  for (const f of files) {
    const id = crypto.randomUUID();
    try {
      const data = await f.arrayBuffer(), type = f.type || 'audio/mpeg';
      // 비공개 창의 사파리는 Blob을 저장하지 못한다.
      await store.set(`song-${id}`, new Blob([data], { type })).catch(() => store.set(`song-${id}`, { data, type }));
      const songs = [...player.songs, { id, name: f.name.replace(/\.[^.]+$/, ''), size: f.size }];
      await store.set('songs', songs);
      player.songs = songs;
      await link(id);
    } catch (e) { console.error(e); await store.del(`song-${id}`).catch(() => {}); bad.push(f.name); }
  }
  reorder(); player.id ??= order[0] ?? null; changed();
  return bad;
}
export async function removeSong(id) {
  const songs = player.songs.filter(s => s.id !== id);
  await store.set('songs', songs); await store.del(`song-${id}`);
  const next = order[(order.indexOf(id) + 1) % order.length];
  player.songs = songs; reorder();
  if (player.id === id) { const on = player.playing; audio.pause(); audio.removeAttribute('src'); player.id = songs.length ? next : null; if (on && player.id) play(); }
  URL.revokeObjectURL(urls.get(id)); urls.delete(id); changed();
}
export function setShuffle(on) { player.shuffle = on; reorder(); changed(); }

export function play(id = player.id) {
  if (!id) return;
  session('playback');
  if (audio.dataset.id !== id || !audio.src) { audio.src = urls.get(id) ?? ''; audio.dataset.id = id; }
  player.id = id; player.error = '';
  if ('mediaSession' in navigator) navigator.mediaSession.metadata = new MediaMetadata({ title: player.song.name, artist: '사이클라임', artwork: [{ src: 'icon-512.png', sizes: '512x512', type: 'image/png' }] });
  audio.play().catch(e => { if (e.name === 'NotAllowedError') { player.error = '재생 단추를 한 번 더 눌러 주세요.'; changed(); } });
  changed();
}
export const pause = () => audio.pause();
export function skip(d) {
  if (!order.length) return;
  if (d < 0 && audio.currentTime > 4) { audio.currentTime = 0; return; }
  play(order[(order.indexOf(player.id) + d + order.length) % order.length]);
}
audio.onplaying = () => { failed = 0; audio.dataset.retry = ''; changed(); };
audio.onplay = () => { session('playback'); changed(); };
audio.onpause = changed;
audio.onended = () => skip(1);
audio.onerror = async () => {
  if (!audio.getAttribute('src')) return;
  const id = audio.dataset.id;
  // iOS가 오래 쉬던 앱의 파일 연결을 끊는 일이 있어 한 번은 다시 만든다.
  if (audio.dataset.retry !== id) { audio.dataset.retry = id; await link(id).catch(() => {}); audio.removeAttribute('src'); if (player.id === id) play(id); return; }
  const name = player.song?.name;
  if (++failed < order.length) skip(1); else audio.removeAttribute('src');
  player.error = `「${name}」을 재생하지 못했습니다. 지원하지 않는 형식일 수 있습니다.`; changed();
};
if ('mediaSession' in navigator) for (const [k, f] of [['play', () => play()], ['pause', pause], ['nexttrack', () => skip(1)], ['previoustrack', () => skip(-1)]]) try { navigator.mediaSession.setActionHandler(k, f); } catch { /* 지원하지 않는 동작 */ }
