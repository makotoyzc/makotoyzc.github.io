// Background thread: exact ground state and the transformer's probability of every
// allowed photo, for one Delta at a time, so the page never stalls while it computes.
import { loadModel, logqAll } from "./js/rydberg_model.js";
import { makeChain, groundState } from "./js/rydberg_exact.js";

const ready = (async () => {
  const M = loadModel(await (await fetch("data/model_N15.json")).json());
  return { M, ch: makeChain(M.N) };
})();

onmessage = async (e) => {
  const { M, ch } = await ready;
  const { id, d } = e.data;
  const g = groundState(ch, d), lq = logqAll(M, d);
  const p = g.p, q = Float64Array.from(ch.states, (s) => Math.exp(lq.get(s)));
  postMessage({ id, d, E: g.E, p, q }, [p.buffer, q.buffer]);
};
