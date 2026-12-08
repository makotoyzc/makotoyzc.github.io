// "Where the probability goes": the chain rule p(x) = p(x1) p(x2|x1) ... drawn as a tree.
// Column t holds one block per allowed prefix x1..xt; its height is the probability of that
// prefix, and it splits into "not excited" (light) and "excited" (violet) in column t + 1.
// Top panel: exact ground state. Bottom panel: the transformer. Same scale, same order.
import { solve, isCached, prefetch } from "./solver.js";

const VIOLET = "#5B34D6", OFF = "#D5DAE3", INK = "#1C2230", SOFT = "#4F596C";

export function mountTree(root, { M, ch, setTag }) {
  const N = ch.N, L = ch.dim;
  const canvas = root.querySelector("canvas");
  const slider = root.querySelector("[data-delta]"), out = root.querySelector("[data-dv]"), tag = root.querySelector(".tag");
  const bSweep = root.querySelector("[data-sweep]"), busy = root.querySelector("[data-busy]"), read = root.querySelector("[data-read]");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // leaves in tree order: atom 1 decides first, "not excited" before "excited"
  const rev = (s) => { let r = 0; for (let i = 0; i < N; i++) r = (r << 1) | ((s >> i) & 1); return r; };
  const order = [...ch.states.keys()].sort((a, b) => rev(ch.states[a]) - rev(ch.states[b]));
  // segments of each column: runs of leaves that share atoms 1..t+1
  const cols = [];
  for (let t = 0; t < N; t++) {
    const mask = (1 << (t + 1)) - 1, segs = [];
    let start = 0;
    for (let j = 1; j <= L; j++) {
      if (j === L || (ch.states[order[j]] & mask) !== (ch.states[order[start]] & mask)) {
        const s = ch.states[order[start]];
        segs.push({ start, end: j, bit: (s >> t) & 1, prefix: s & mask });
        start = j;
      }
    }
    cols.push(segs);
  }
  const cumOf = (p) => { const c = new Float64Array(L + 1); for (let j = 0; j < L; j++) c[j + 1] = c[j] + p[order[j]]; return c; };

  // ---- data per Delta (computed in the background worker), cached ----
  const cache = new Map();
  async function compute(d) {
    const key = d.toFixed(2);
    if (!cache.has(key)) {
      const r = await solve(d);
      cache.set(key, { ex: cumOf(r.p), mo: cumOf(r.q) });
    }
    return cache.get(key);
  }
  const GRID = Array.from({ length: 81 }, (_, k) => Math.round((-1 + 0.05 * k) * 100) / 100);

  // ---- drawing ----
  let shown = null, hover = null, geo = null;
  function layout() {
    const talk = !!canvas.closest("#talk");       // on a slide: scaled with the screen, a little flatter
    const k = talk ? +getComputedStyle(document.documentElement).getPropertyValue("--talk-k") || 1 : 1;
    const dpr = window.devicePixelRatio || 1, w = Math.max(300, canvas.clientWidth);
    const narrow = w < 560 * k, LM = (narrow ? 8 : 92) * k, RM = 8 * k, top = 26 * k, ph = (narrow ? 150 : talk ? 145 : 175) * k, gap = 34 * k, bottom = 24 * k;
    const h = top + 2 * ph + gap + bottom;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); canvas.style.height = h + "px";
    const cw = (w - LM - RM) / N;
    geo = { k, dpr, w, h, LM, top, ph, gap, cw, narrow, panels: [top, top + ph + gap] };
  }
  function draw(state = shown) {
    if (!state) return;
    const { k: z, dpr, w, h, LM, ph, cw, panels, narrow } = geo;
    const B = `600 ${13 * z}px 'Source Sans 3', sans-serif`, R = `400 ${12 * z}px 'Source Sans 3', sans-serif`;
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.font = B;
    [["Exact ground state", state.ex], ["Transformer", state.mo]].forEach(([name, cum], k) => {
      const y0 = panels[k];
      ctx.fillStyle = INK; ctx.textAlign = "left";
      ctx.fillText(name, narrow ? LM : 4 * z, y0 - 8 * z);
      if (!narrow) {
        ctx.font = R; ctx.fillStyle = SOFT; ctx.textAlign = "right";
        ctx.fillText("0", LM - 8 * z, y0 + 9 * z); ctx.fillText("1", LM - 8 * z, y0 + ph);
        ctx.fillText("probability", LM - 8 * z, y0 + ph / 2 + 4 * z);
        ctx.font = B;
      }
      for (let t = 0; t < N; t++) {
        const x = LM + t * cw + 1, bw = cw - 2;
        for (const s of cols[t]) {
          const a = y0 + cum[s.start] * ph, b = y0 + cum[s.end] * ph;
          if (b - a < 0.25) continue;
          ctx.fillStyle = s.bit ? VIOLET : OFF;
          ctx.fillRect(x, a, bw, b - a);
          if (b - a > 4) { ctx.fillStyle = "#fff"; ctx.fillRect(x, b - 0.75, bw, 0.75); }
        }
      }
      if (hover) {
        const s = cols[hover.t][hover.i];
        ctx.strokeStyle = INK; ctx.lineWidth = 2;
        for (let t = 0; t <= hover.t; t++) {            // the path: the prefix and its ancestors
          const anc = cols[t].find((g) => g.start <= s.start && g.end >= s.end);
          const a = y0 + cum[anc.start] * ph, b = y0 + cum[anc.end] * ph;
          ctx.strokeRect(LM + t * cw + 1, a - 0.5, cw - 2, Math.max(1, b - a) + 1);
        }
      }
    });
    ctx.font = R; ctx.fillStyle = SOFT; ctx.textAlign = "center";
    for (let t = 0; t < N; t++) if (!narrow || t % 2 === 0) ctx.fillText(t + 1, LM + (t + 0.5) * cw, h - 6 * z);
  }

  const lerp = (A, B, u) => Float64Array.from(A, (v, j) => v + (B[j] - v) * u);
  let anim = 0;
  function show(state, ms = 280) {
    const from = shown, my = ++anim;
    if (!from || reduced || ms === 0) { shown = state; draw(); return Promise.resolve(); }
    return new Promise((res) => {
      const t0 = performance.now();
      const tick = (now) => {
        if (my !== anim) return res();
        const u = Math.min(1, Math.max(0, (now - t0) / ms)), e = u * u * (3 - 2 * u);
        draw({ ex: lerp(from.ex, state.ex, e), mo: lerp(from.mo, state.mo, e) });
        if (u < 1) requestAnimationFrame(tick); else { shown = state; draw(); res(); }
      };
      requestAnimationFrame(tick);
      setTimeout(() => { if (my === anim && shown !== state) { shown = state; draw(); res(); } }, ms + 120);
    });
  }

  // ---- readout on hover ----
  const dots = (prefix, t) => Array.from({ length: t + 1 }, (_, i) => ((prefix >> i) & 1 ? '<b class="on">●</b>' : '<b class="off">○</b>')).join("");
  const fmt = (v) => (v >= 0.001 ? v.toFixed(4) : v.toExponential(1));
  function setRead() {
    if (!hover || !shown) { read.innerHTML = "Point at a block to see its atoms and its probability in both."; return; }
    const s = cols[hover.t][hover.i];
    const pe = shown.ex[s.end] - shown.ex[s.start], pm = shown.mo[s.end] - shown.mo[s.start];
    read.innerHTML = `Atoms 1–${hover.t + 1}: <span class="dots">${dots(s.prefix, hover.t)}</span> exact ${fmt(pe)}, transformer ${fmt(pm)}`;
  }
  function pick(ev) {
    if (!geo || !shown) return;
    const r = canvas.getBoundingClientRect(), x = ev.clientX - r.left, y = ev.clientY - r.top;
    const t = Math.floor((x - geo.LM) / geo.cw);
    const k = geo.panels.findIndex((y0) => y >= y0 && y <= y0 + geo.ph);
    if (t < 0 || t >= N || k < 0) { if (hover) { hover = null; draw(); setRead(); } return; }
    const cum = k ? shown.mo : shown.ex, v = (y - geo.panels[k]) / geo.ph;
    const i = cols[t].findIndex((s) => cum[s.end] >= v);
    if (i < 0) return;
    if (!hover || hover.t !== t || hover.i !== i) { hover = { t, i }; draw(); setRead(); }
  }
  canvas.addEventListener("pointermove", pick);
  canvas.addEventListener("pointerdown", pick);
  canvas.addEventListener("pointerleave", () => { hover = null; draw(); setRead(); });

  // ---- controls ----
  let sweeping = false, timer = 0, req = 0;
  const label = (d) => { out.textContent = `Δ = ${d.toFixed(2)}`; setTag(tag, d); };
  async function goTo(d, ms) {
    label(d);
    const my = ++req;
    busy.textContent = isCached(d) ? "" : "computing…";
    const st = await compute(d);
    if (my !== req) return;
    busy.textContent = "";
    await show(st, ms);
    setRead();
  }
  slider.addEventListener("input", () => {
    sweeping = false; bSweep.setAttribute("aria-pressed", "false"); bSweep.textContent = "Sweep Δ";
    const d = Math.round(+slider.value * 20) / 20; label(d);
    clearTimeout(timer); timer = setTimeout(() => goTo(d, 220), 120);
  });
  bSweep.addEventListener("click", async () => {
    sweeping = !sweeping;
    bSweep.setAttribute("aria-pressed", sweeping); bSweep.textContent = sweeping ? "Stop" : "Sweep Δ";
    let d = Math.round(+slider.value * 20) / 20;
    if (d >= 3) d = -1;
    while (sweeping) {
      slider.value = d;
      await goTo(d, 200);
      d = Math.round((d + 0.05) * 100) / 100;
      if (d > 3.0001) { sweeping = false; bSweep.setAttribute("aria-pressed", "false"); bSweep.textContent = "Sweep Δ"; }
    }
  });
  let w0 = 0;
  new ResizeObserver(() => { if (Math.abs(canvas.clientWidth - w0) > 4) { w0 = canvas.clientWidth; layout(); draw(); } }).observe(canvas);
  new IntersectionObserver(([e], obs) => { if (e.isIntersecting) { obs.disconnect(); layout(); goTo(Math.round(+slider.value * 20) / 20, 0).then(() => prefetch(GRID)); } }, { rootMargin: "300px" }).observe(canvas);
  setRead();
}
