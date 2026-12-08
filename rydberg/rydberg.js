// Rydberg page: live photo stream, live lab, and the result charts (from data/*.json,
// written by Rydberg_Snapshots/export_web.py).
import { loadModel, samplePhoto, logqAll } from "./js/rydberg_model.js";
import { makeChain, groundState, energy, samplePhotos } from "./js/rydberg_exact.js";
import { photoStream } from "../assets/photostream.js";
import { chart, COL } from "../assets/plot.js";
import { mountSampler } from "./sampler.js";
import { mountTree } from "./tree.js";
import { solve } from "./solver.js";
import { mountBlockade } from "./blockade.js";
import { mountCut } from "./cut.js";
import { initTalk } from "./talk.js";

const $ = (id) => document.getElementById(id);
const J = (f) => fetch(`data/${f}`).then((r) => (r.ok ? r.json() : null));
const [modelJ, H, T, TRN, W, N25, ENT] = await Promise.all(
  ["model_N15.json", "heldout_N15.json", "trained_N15.json", "training_N15.json",
   "widths_N15.json", "N25.json", "entanglement.json"].map(J));
const M = loadModel(modelJ);
const ch = makeChain(15);
const WINDOW = H.window, near = (a, b) => Math.abs(a - b) < 1e-6;
const shadeWin = [{ from: WINDOW[0], to: WINDOW[1] }];
const shadeAll = [...shadeWin, { from: 4.05, to: 5, fill: COL.out }];

function status(d) {
  if (H.trained.some((t) => near(t, d))) return ["trained", "10,000 training photos"];
  if (d >= WINDOW[0] && d <= WINDOW[1]) return ["gap", "no photos: held-out window"];
  if (d > 4.0001) return ["out", "outside the training range"];
  if (H.points.some((t) => near(t, d))) return ["gap", "no photos: held-out point"];
  return ["", "no photos: between trained values"];
}
function setTag(el, d) { const [c, t] = status(d); el.className = `tag ${c}`; el.textContent = t; }

// ---------- small photo drawings ----------
function drawRows(canvas, rows, N, opts = {}) {
  const dpr = window.devicePixelRatio || 1, w = canvas.clientWidth;
  const rowH = opts.rowH ?? 16, h = rows.length * rowH;
  if (w < 20) return;                               // not on screen
  canvas.width = w * dpr; canvas.height = h * dpr; canvas.style.height = h + "px";
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const pad = opts.pad ?? 6, dx = (w - 2 * pad) / N, r = Math.min(dx, rowH) * 0.3;
  rows.forEach((s, k) => {
    const y = (k + 0.5) * rowH;
    for (let i = 0; i < N; i++) {
      const x = pad + (i + 0.5) * dx, on = Array.isArray(s) ? s[i] : (s >> i) & 1;
      ctx.beginPath();
      if (on) { ctx.fillStyle = "#5B34D6"; ctx.arc(x, y, r, 0, 2 * Math.PI); ctx.fill(); }
      else { ctx.strokeStyle = "rgba(120,132,152,.6)"; ctx.lineWidth = 1; ctx.arc(x, y, r * 0.55, 0, 2 * Math.PI); ctx.stroke(); }
    }
  });
}

// ---------- Figure 1: live stream ----------
{
  const slider = $("hero-d"), out = $("hero-dv"), tag = $("hero-tag"), sweep = $("hero-sweep"), play = $("hero-play");
  const show = (d) => { out.textContent = `Δ = ${d.toFixed(2)}`; setTag(tag, Math.round(d * 20) / 20); };
  let sweeping = false;
  const s = photoStream($("hero-canvas"), M, {
    rows: 10, aspect: 0.34, sweeping: false, delta: 0.6, sweep: [-1, 3, 26000],
    onShot(d) { if (sweeping) { slider.value = d; show(d); } },
  });
  show(0.6);
  slider.addEventListener("input", () => { sweeping = false; sweep.setAttribute("aria-pressed", "false"); s.setDelta(+slider.value); show(+slider.value); });
  sweep.addEventListener("click", () => { sweeping = !sweeping; sweep.setAttribute("aria-pressed", sweeping); sweeping ? s.setSweep(true) : s.setDelta(+slider.value); if (!s.running) { s.start(); syncPlay(); } });
  const syncPlay = () => (play.textContent = s.running ? "Pause" : "Play");
  const b15 = $("hero-n15"), b25 = $("hero-n25"), models = { 15: M };
  async function useN(N) {
    models[N] ??= loadModel(await J(`model_N${N}.json`));
    s.setModel(models[N]);
    b15.setAttribute("aria-pressed", N === 15); b25.setAttribute("aria-pressed", N === 25);
  }
  b15.addEventListener("click", () => useN(15));
  b25.addEventListener("click", () => useN(25));
  play.addEventListener("click", () => { s.running ? s.stop() : s.start(); syncPlay(); });
  if (s.reduced) syncPlay();
}

// ---------- the blockade, clickable ----------
mountBlockade($("fig-blockade"));

// ---------- Figure 3: exact physics ----------
{
  const x = H.delta, o = { x, shade: shadeWin, xDomain: [-1, 4], height: 210, marginLeft: 44 };
  chart($("p-m2"), { ...o, layers: [{ y: H.exact_M2, color: COL.exact, label: "⟨M²⟩" }] });
  chart($("p-s"), { ...o, layers: [{ y: H.exact_S, color: COL.exact, label: "S (nats)" }] });
  chart($("p-ent"), { ...o, layers: [{ y: H.exact_Shalf, color: COL.exact, label: "S half-chain" }] });
}

// ---------- drawing one photo ----------
mountSampler($("fig-draw"), { M, ch, setTag });
mountTree($("fig-tree"), { M, ch, setTag });

// ---------- Figure 5: training ----------
{
  const ep = TRN.epoch, o = { x: ep, xLabel: "epoch", xName: "epoch", height: 250 };
  const seeds = [0, 1, 2];
  chart($("p-loss"), { ...o, hline: 0, layers: seeds.map((s) => ({
    y: TRN.val[s].map((v, i) => v - TRN.floor[s][i]), color: COL.model, width: 1.4, label: `seed ${s}` })) });
  chart($("p-klep"), { ...o, logY: true, layers: [
    ...seeds.map((s) => ({ y: TRN.kl_train[s], color: COL.model, width: 1.4, label: `trained Δ, seed ${s}` })),
    ...seeds.map((s) => ({ y: TRN.kl_window[s], color: COL.red, width: 1.4, label: `window, seed ${s}` })),
  ] });
}

// ---------- Figure 7: live lab ----------
{
  const slider = $("lab-d"), out = $("lab-dv"), tag = $("lab-tag"), busy = $("lab-busy");
  const nChart = { el: $("lab-n") };
  let cur = null, pending = 0;

  async function scores(d) {
    const t0 = performance.now();
    const r = await solve(d);                     // background worker: Lanczos + tree walk
    const g = { p: r.p, E: r.E }, q = r.q;
    let kl = 0, fc = 0, sq = 0;
    q.forEach((v) => (sq += v));
    g.p.forEach((p, i) => { if (p > 0) kl += p * (Math.log(p) - Math.log(q[i])); fc += Math.sqrt(p * q[i]); });
    const psi = Float64Array.from(q, (v) => Math.sqrt(v / sq));
    const e = energy(ch, d, psi);
    return { d, g, q, sq, kl, F: fc * fc, leak: 1 - sq, eerr: Math.abs(e - g.E) / Math.abs(g.E), ms: performance.now() - t0 };
  }

  function photos(r) {
    drawRows($("lab-real"), samplePhotos(ch, r.g.p, 8), 15);
    drawRows($("lab-fake"), Array.from({ length: 8 }, () => samplePhoto(M, r.d).x), 15);
  }

  function render(r) {
    const f = (v, n = 4) => (v < 1e-3 ? v.toExponential(1) : v.toFixed(n));
    $("lab-scores").innerHTML = [
      [f(r.kl), "KL divergence, nats per photo"], [r.F.toFixed(4), "fidelity with the exact state"],
      [f(r.eerr, 5), "relative energy error of √q"], [f(r.leak, 5), "leak: probability on forbidden photos"],
    ].map(([v, l]) => `<div><div class="v">${v}</div><div class="l">${l}</div></div>`).join("");
    // ten most likely photos
    const idx = [...r.g.p.keys()].sort((a, b) => r.g.p[b] - r.g.p[a]).slice(0, 10);
    const top = Math.max(...idx.map((i) => Math.max(r.g.p[i], r.q[i])));
    const box = $("lab-top");
    box.replaceChildren(...idx.map((i) => {
      const row = document.createElement("div"); row.className = "toprow";
      const c = document.createElement("canvas"); row.appendChild(c);
      const bars = document.createElement("div"); bars.className = "bars";
      const we = (58 * r.g.p[i]) / top, wm = (58 * r.q[i]) / top;
      bars.innerHTML = `<div class="b be" style="width:${we}%"></div><div class="b bm" style="width:${wm}%"></div>` +
        `<span class="t" style="left:calc(${Math.max(we, wm)}% + 6px)">${r.g.p[i].toFixed(4)} / ${r.q[i].toFixed(4)}</span>`;
      row.appendChild(bars);
      requestAnimationFrame(() => drawRows(c, [ch.states[i]], 15, { rowH: 13.6, pad: 2 }));
      return row;
    }));
    // atom profile
    const ne = new Array(15).fill(0), nm = new Array(15).fill(0);
    ch.states.forEach((s, k) => { for (let i = 0; i < 15; i++) if ((s >> i) & 1) { ne[i] += r.g.p[k]; nm[i] += r.q[k] / r.sq; } });
    const atoms = Array.from({ length: 15 }, (_, i) => i + 1);
    chart(nChart.el, { x: atoms, xLabel: "atom", xName: "atom", height: 190, yDomain: [0, 1], marginLeft: 40,
      layers: [{ y: ne, color: COL.exact, dash: "4,3", label: "exact" }, { y: nm, color: COL.model, dotsOnly: true, r: 3.5, label: "transformer" }] });
    photos(r);
  }

  async function run() {
    const d = Math.round(+slider.value * 20) / 20, my = ++pending;
    out.textContent = `Δ = ${d.toFixed(2)}`; setTag(tag, d);
    busy.textContent = "computing…";
    const r = await scores(d);
    if (my !== pending) return;
    cur = r;
    busy.textContent = `computed in ${Math.round(cur.ms)} ms`;
    render(cur);
  }
  let timer = 0;
  slider.addEventListener("input", () => { clearTimeout(timer); out.textContent = `Δ = ${(+slider.value).toFixed(2)}`; setTag(tag, +slider.value); timer = setTimeout(run, 180); });
  $("lab-redraw").addEventListener("click", () => cur && photos(cur));
  new IntersectionObserver(([e], obs) => { if (e.isIntersecting) { run(); obs.disconnect(); } }, { rootMargin: "300px" }).observe($("lab"));
}

// ---------- Figure 8: trained Delta ----------
{
  const tr = T.split.map((s) => s === "train");
  const only = (a) => a.map((v, i) => (tr[i] ? v : null));
  const band = (b) => ({ mean: only(b.mean), lo: only(b.lo), hi: only(b.hi) });
  const inf = (a) => a.map((v) => (v == null ? null : 1 - v));
  const bandInf = (b) => ({ mean: inf(only(b.mean)), lo: inf(only(b.hi)), hi: inf(only(b.lo)) });
  const o = { x: T.delta, shade: shadeAll, logY: true, height: 280, xDomain: [-1, 5] };
  chart($("p-tr-kl"), { ...o, yLabel: "KL (nats)", layers: [
    { y: band(T.model_KL), color: COL.model, dots: true, label: "transformer" },
    { y: only(T.hist_KL), color: COL.hist, dotsOnly: true, label: "histogram" },
    { y: only(T.prod_KL), color: COL.prod, dotsOnly: true, label: "product" }] });
  chart($("p-tr-f"), { ...o, yLabel: "1 − fidelity", layers: [
    { y: bandInf(T.model_F), color: COL.model, dots: true, label: "transformer" },
    { y: inf(only(T.hist_F)), color: COL.hist, dotsOnly: true, label: "histogram" },
    { y: inf(only(T.prod_F)), color: COL.prod, dotsOnly: true, label: "product" }] });
}

// ---------- Figure 9: held-out Delta ----------
{
  const inf = (a) => a.map((v) => (v == null ? null : 1 - v));
  const o = { x: H.delta, shade: shadeAll, vlines: H.points, logY: true, height: 300, xDomain: [-1, 5] };
  chart($("p-ho-kl"), { ...o, yLabel: "KL (nats)", layers: [
    { y: H.model_KL, color: COL.model, label: "transformer" },
    { y: H.prodI_KL, color: COL.prod, dash: "5,4", label: "product, interpolated" },
    { y: H.histN_KL, color: COL.hist, dash: "5,4", label: "nearest histogram" }] });
  chart($("p-ho-f"), { ...o, yLabel: "1 − fidelity", layers: [
    { y: { mean: inf(H.model_F.mean), lo: inf(H.model_F.hi), hi: inf(H.model_F.lo) }, color: COL.model, label: "transformer" },
    { y: inf(H.prodI_F), color: COL.prod, dash: "5,4", label: "product, interpolated" },
    { y: inf(H.histN_F), color: COL.hist, dash: "5,4", label: "nearest histogram" }] });
}

// ---------- Figure 10: gap width ----------
if (W) {
  const cols = [COL.model, COL.hist, COL.red];
  const o = { x: W.delta, height: 290 };
  chart($("p-w-kl"), { ...o, logY: true, yLabel: "KL (nats)",
    shade: W.gaps.map((g, k) => ({ from: g.lo - 0.05, to: g.hi + 0.05, fill: ["#DCE8F3", "#FBE6D2", "#F5D9D9"][k] })).reverse(),
    layers: W.gaps.map((g, k) => ({ y: g.KL, color: cols[k], label: `gap ${g.gap}` })) });
  chart($("p-w-m2"), { ...o, xDomain: [-0.3, 1.6], yLabel: "⟨M²⟩",
    layers: [{ y: W.exact_M2, color: COL.exact, dash: "5,4", label: "exact" },
      ...W.gaps.map((g, k) => ({ y: g.M2.mean, color: cols[k], label: `gap ${g.gap}` }))] });
  $("key-widths").innerHTML = W.gaps.map((g, k) => `<span style="color:${cols[k]}">no photos ${g.lo}–${g.hi} (gap ${g.gap})</span>`).join("") +
    `<span class="k-exact dash">exact</span>`;
} else for (const id of ["h-widths", "fig-widths", "txt-widths"]) $(id).hidden = true;

// ---------- Figure 11: N = 25 ----------
if (N25) {
  const tr = N25.split.map((s) => s === "train");
  const only = (a) => a.map((v, i) => (tr[i] ? v : null));
  const o = { x: N25.delta, shade: shadeAll, height: 290, xDomain: [-1, 5] };
  chart($("p-25-kl"), { ...o, logY: true, yLabel: "KL (nats)", layers: [
    { y: N25.model_KL, color: COL.model, dots: true, label: "transformer" },
    { y: only(N25.hist_KL), color: COL.hist, dotsOnly: true, label: "histogram" },
    { y: only(N25.prod_KL), color: COL.prod, dotsOnly: true, label: "product" }] });
  chart($("p-25-un"), { ...o, yDomain: [0, 1], yLabel: "fraction of probability", layers: [
    { y: only(N25.unseen), color: COL.exact, dotsOnly: true, label: "unseen" }] });
} else for (const id of ["h-n25", "fig-n25", "txt-n25"]) $(id).hidden = true;

// ---------- cut the chain anywhere ----------
mountCut($("fig-cut"), { ch, setTag, peak: Math.max(...H.exact_Shalf) });

// ---------- Figure 13: entanglement ----------
if (ENT) {
  const E = ENT.N25;
  chart($("p-e-d"), { x: E.delta, shade: shadeAll, height: 290, xDomain: [-1, 5], yLabel: "S (nats)", layers: [
    { y: E.exact, color: COL.exact, dash: "5,4", label: "exact" },
    { y: E.model, color: COL.model, dots: true, label: "transformer" }] });
  const cuts = ENT.prof_exact.map((_, i) => i + 1);
  $("p-e-prof-t").textContent = `Entanglement across every cut, N = 25, Δ = ${ENT.prof_delta} (no photos)`;
  chart($("p-e-prof"), { x: cuts, xLabel: "atoms left of the cut", xName: "cut", height: 290, yLabel: "S (nats)", layers: [
    { y: ENT.prof_exact, color: COL.exact, dash: "5,4", label: "exact" },
    { y: ENT.prof_model, color: COL.model, dots: true, label: "transformer" }] });
} else for (const id of ["h-ent", "fig-ent", "txt-ent"]) $(id).hidden = true;

// ---------- talk mode (#talk), after every figure is mounted ----------
initTalk();
