// 이 폰 안에만 저장한다(IndexedDB). 위치를 받을 때마다 한 점씩 써서, 앱이 갑자기 닫혀도 이미 받은 위치는 남는다.
const req = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const done = t => new Promise((ok, no) => { t.oncomplete = () => ok(); t.onabort = t.onerror = () => no(t.error ?? new Error('저장하지 못했습니다.')); });

let opening;
function db() {
  return opening ??= new Promise((ok, no) => {
    const r = indexedDB.open('cyclimb', 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore('activities', { keyPath: 'id' });
      r.result.createObjectStore('points', { autoIncrement: true }).createIndex('a', 'a');
      r.result.createObjectStore('kv');
    };
    r.onsuccess = () => {
      // iOS가 뒤에 있던 앱의 연결을 끊는 일이 있어, 끊기면 다음 요청에서 다시 연다.
      r.result.onclose = () => { opening = null; };
      ok(r.result);
    };
    r.onerror = () => { opening = null; no(r.error); };
  });
}
async function tx(stores, mode, f) {
  let t;
  try { t = (await db()).transaction(stores, mode); } catch { opening = null; t = (await db()).transaction(stores, mode); }
  const finished = done(t);
  const result = f(t);
  finished.catch(() => {});
  const value = result instanceof IDBRequest ? await req(result) : result;
  await finished;
  return value;
}

export const list = async () => (await tx('activities', 'readonly', t => t.objectStore('activities').getAll())).sort((a, b) => b.start - a.start);
export const put = a => tx('activities', 'readwrite', t => void t.objectStore('activities').put(a));
export const addPoint = (a, p) => tx('points', 'readwrite', t => void t.objectStore('points').add({ a, ...p }));
export const points = async a => (await tx('points', 'readonly', t => t.objectStore('points').index('a').getAll(a))).sort((x, y) => x.t - y.t);

/** 기록과 점을 한 번에 저장한다. 중간에 실패하면 아무것도 남지 않는다. */
export const add = (a, pts) => tx(['activities', 'points'], 'readwrite', t => {
  t.objectStore('activities').put(a);
  const s = t.objectStore('points');
  for (const p of pts) s.add({ a: a.id, t: p.t, lat: p.lat, lon: p.lon, ele: p.ele, acc: p.acc, spd: p.spd, seg: p.seg });
});
export const remove = id => tx(['activities', 'points'], 'readwrite', t => {
  t.objectStore('activities').delete(id);
  const s = t.objectStore('points');
  s.index('a').getAllKeys(id).onsuccess = e => e.target.result.forEach(k => s.delete(k));
});
export const get = k => tx('kv', 'readonly', t => t.objectStore('kv').get(k));
export const set = (k, v) => tx('kv', 'readwrite', t => void t.objectStore('kv').put(v, k));
export const del = k => tx('kv', 'readwrite', t => void t.objectStore('kv').delete(k));
