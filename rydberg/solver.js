// One background worker for the whole page; results are cached by Delta (two decimals).
// solve(d) puts d at the front of the queue; prefetch(list) fills the cache in the back.
const worker = new Worker(new URL("./worker.js", import.meta.url), { type: "module" });
const cache = new Map(), waiting = new Map();
let queue = [], busy = false;

const keyOf = (d) => (Math.round(d * 100) / 100).toFixed(2);

function pump() {
  while (!busy && queue.length) {
    const key = queue.shift();
    if (cache.has(key)) continue;
    busy = true;
    worker.postMessage({ id: key, d: +key });
  }
}
worker.onmessage = (e) => {
  const r = e.data;
  cache.set(r.id, r);
  busy = false;
  for (const res of waiting.get(r.id) ?? []) res(r);
  waiting.delete(r.id);
  pump();
};

export function solve(d) {
  const key = keyOf(d);
  if (cache.has(key)) return Promise.resolve(cache.get(key));
  return new Promise((res) => {
    if (!waiting.has(key)) waiting.set(key, []);
    waiting.get(key).push(res);
    queue = [key, ...queue.filter((k) => k !== key)];
    pump();
  });
}
export const isCached = (d) => cache.has(keyOf(d));
export function prefetch(list) {
  for (const d of list) { const key = keyOf(d); if (!cache.has(key) && !queue.includes(key)) queue.push(key); }
  pump();
}
