// "One photo, one atom at a time": the transformer draws a photo atom by atom. At each
// atom it shows the model's probability of "excited" next to the exact one (from the
// exact ground state, given the atoms already drawn), and the attention weights of all
// eight heads at that step.
import { tracePhoto } from "./js/rydberg_model.js";
import { groundState } from "./js/rydberg_exact.js";

const NS = "http://www.w3.org/2000/svg";
const VIOLET = "#5B34D6", BLUE = "#1f77b4", INK = "#1C2230", SOFT = "#4F596C", FAINT = "#B8C0CE", TRACK = "#EEF0F4";

export function mountSampler(root, { M, ch, setTag }) {
  const N = M.N, H = M.heads, Lyr = M.layers;
  const svg = root.querySelector("svg");
  const slider = root.querySelector("[data-delta]"), out = root.querySelector("[data-dv]"), tag = root.querySelector(".tag");
  const bStep = root.querySelector("[data-step]"), bRun = root.querySelector("[data-run]");
  const readAtom = root.querySelector("[data-read-atom]"), readPhoto = root.querySelector("[data-read-photo]");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---- geometry (viewBox units) ----
  const narrow = root.clientWidth < 600;          // phones: no side labels, more room for atoms
  const W = narrow ? 640 : 960, LM = narrow ? 6 : 118, dx = (W - LM - 8) / (N + 1);
  const cx = (k) => LM + (k + 0.5) * dx;          // column 0 = start token, column i + 1 = atom i
  const barTop = 34, barH = 120, barW = 10, atomY = 196, attTop = narrow ? 266 : 246, rowH = 15;
  const HEIGHT = attTop + Lyr * H * rowH + 8;
  svg.setAttribute("viewBox", `0 0 ${W} ${HEIGHT}`);

  const el = (tag, a = {}, parent = svg, text) => {
    const e = document.createElementNS(NS, tag);
    for (const k in a) e.setAttribute(k, a[k]);
    if (text != null) e.textContent = text;
    parent.appendChild(e);
    return e;
  };
  const font = { "font-family": "Source Sans 3, sans-serif", "font-size": 13, fill: SOFT };

  // bar tracks and axis
  if (!narrow) {
    el("text", { ...font, x: LM - 12, y: barTop + 4, "text-anchor": "end" }, svg, "1");
    el("text", { ...font, x: LM - 12, y: barTop + barH + 4, "text-anchor": "end" }, svg, "0");
    el("text", { ...font, x: 4, y: barTop + barH / 2 - 8 }, svg, "chance it is");
    el("text", { ...font, x: 4, y: barTop + barH / 2 + 8 }, svg, "excited");
    el("text", { ...font, x: 4, y: atomY + 5 }, svg, "photo");
  }
  const bars = [];
  for (let i = 0; i < N; i++) {
    const x = cx(i + 1);
    el("rect", { x: x - barW - 1, y: barTop, width: 2 * barW + 2, height: barH, fill: TRACK, rx: 1 });
    const ex = el("rect", { x: x - barW - 1, y: barTop + barH, width: barW, height: 0, fill: INK });
    const mo = el("rect", { x: x + 1, y: barTop + barH, width: barW, height: 0, fill: BLUE });
    bars.push({ ex, mo });
  }
  // start token and atoms
  el("rect", { x: cx(0) - 11, y: atomY - 11, width: 22, height: 22, rx: 3, fill: "#fff", stroke: FAINT, "stroke-width": 1.5 });
  el("text", { ...font, "font-size": 11, x: cx(0), y: atomY + 30, "text-anchor": "middle" }, svg, "start");
  const atoms = [];
  for (let i = 0; i < N; i++) {
    const g = el("g", { transform: `translate(${cx(i + 1)},${atomY})` });
    const ring = el("circle", { r: 19, fill: "none", stroke: VIOLET, "stroke-width": 2, opacity: 0 }, g);
    const dot = el("circle", { r: 7, fill: "#fff", stroke: FAINT, "stroke-width": 1.5, "stroke-dasharray": "2 2" }, g);
    el("text", { ...font, "font-size": 11, y: 30, "text-anchor": "middle" }, g, i + 1);
    atoms.push({ ring, dot });
  }
  // attention rows
  el("text", { ...font, x: narrow ? LM : 4, y: attTop - 12 }, svg, narrow ? "attention of the 8 heads" : "attention");
  const cells = [];
  for (let l = 0; l < Lyr; l++) for (let h = 0; h < H; h++) {
    const r = l * H + h, y = attTop + r * rowH;
    if (!narrow) el("text", { ...font, "font-size": 11, x: LM - 12, y: y + rowH - 4, "text-anchor": "end" }, svg, `block ${l + 1}, head ${h + 1}`);
    const row = [];
    for (let k = 0; k <= N; k++) row.push(el("rect", { x: cx(k) - dx / 2 + 2, y: y + 1, width: dx - 4, height: rowH - 2, fill: BLUE, opacity: 0, rx: 1 }));
    cells.push(row);
  }
  const cur = el("rect", { x: 0, y: attTop - 2, width: dx - 2, height: Lyr * H * rowH + 2, fill: "none", stroke: VIOLET, "stroke-width": 1.5, rx: 2, opacity: 0 });

  // ---- state ----
  let delta = +slider.value, exact = null, trace = null, t = 0, timer = 0, anim = 0;

  const fmtP = (v) => (v === 0 ? "0" : v >= 0.01 ? v.toFixed(3) : v.toExponential(1).replace("e-", " × 10⁻").replace(/⁻(\d+)/, (m, e) => "⁻" + [...e].map((c) => "⁰¹²³⁴⁵⁶⁷⁸⁹"[c]).join("")));

  // exact p(x_t = 1 | x_<t) and the exact probability of the prefix x_<t
  function exactCond(x, t) {
    const mask = (1 << t) - 1;
    let pre = 0;
    for (let i = 0; i < t; i++) pre |= x[i] << i;
    let a = 0, b = 0;
    const st = ch.states, p = exact.p;
    for (let k = 0; k < st.length; k++) if ((st[k] & mask) === pre) { a += p[k]; if ((st[k] >> t) & 1) b += p[k]; }
    return { cond: a > 0 ? b / a : 0, prefix: a };
  }

  // animate f(u) for u from 0 to 1; a reset (anim++) cancels it. The timeout makes sure the
  // end state is reached even when the tab is in the background and frames are not drawn.
  function tween(ms, f) {
    if (reduced || ms === 0) { f(1); return; }
    const t0 = performance.now(), my = anim;
    let done = false;
    const tick = (now) => {
      if (my !== anim || done) return;
      const u = Math.min(1, Math.max(0, (now - t0) / ms));
      f(1 - (1 - u) ** 3);
      if (u < 1) requestAnimationFrame(tick); else done = true;
    };
    requestAnimationFrame(tick);
    setTimeout(() => { if (my === anim && !done) { done = true; f(1); } }, ms + 60);
  }

  const setBar = (r, v) => { r.setAttribute("y", barTop + barH * (1 - v)); r.setAttribute("height", barH * v); };

  function reset() {
    clearTimeout(timer); anim++;
    exact ??= groundState(ch, delta);
    trace = tracePhoto(M, delta);
    t = 0;
    bars.forEach((b) => { setBar(b.ex, 0); setBar(b.mo, 0); });
    atoms.forEach((a) => {
      a.ring.setAttribute("opacity", 0);
      Object.entries({ r: 7, fill: "#fff", stroke: FAINT, "stroke-dasharray": "2 2" }).forEach(([k, v]) => a.dot.setAttribute(k, v));
    });
    cells.forEach((row) => row.forEach((c) => c.setAttribute("opacity", 0)));
    cur.setAttribute("opacity", 0);
    readAtom.textContent = "Press “Next atom” to draw one atom, or “Draw a photo” for all of them.";
    readPhoto.textContent = "";
    bStep.disabled = false; bRun.disabled = false; bRun.textContent = "Draw a photo";
  }

  // reveal atom t: bars grow, attention shows, then the atom is drawn
  function stepOnce(ms = 260) {
    if (t >= N) return false;
    const i = t, x = trace.x, pm = trace.p1[i];
    const { cond: pe } = exactCond(x, i);
    atoms.forEach((a, k) => a.ring.setAttribute("opacity", k === i ? 1 : 0));
    cur.setAttribute("x", cx(i + 1) - dx / 2 + 1); cur.setAttribute("opacity", 1);
    trace.attn[i].forEach((layer, l) => layer.forEach((w, h) => {
      const row = cells[l * H + h];
      row.forEach((c, k) => c.setAttribute("opacity", k <= i ? Math.min(1, w[k]) : 0));
    }));
    tween(ms, (u) => { setBar(bars[i].ex, pe * u); setBar(bars[i].mo, pm * u); });
    const on = x[i] === 1;
    readAtom.textContent = `Atom ${i + 1}: the transformer gives ${fmtP(pm)} for “excited”, the exact answer is ${fmtP(pe)}. Drawn: ${on ? "excited" : "not excited"}.`;
    setTimeout(() => {
      const a = atoms[i];
      if (on) Object.entries({ r: 11, fill: VIOLET, stroke: VIOLET, "stroke-dasharray": "" }).forEach(([k, v]) => a.dot.setAttribute(k, v));
      else Object.entries({ r: 7, fill: "#fff", stroke: "#7884A0", "stroke-dasharray": "" }).forEach(([k, v]) => a.dot.setAttribute(k, v));
    }, reduced ? 0 : ms * 0.8);
    t++;
    // probability of the photo so far
    let lq = 0;
    for (let k = 0; k < t; k++) lq += Math.log(x[k] ? trace.p1[k] : 1 - trace.p1[k]);
    const pex = t < N ? exactCond(x, t).prefix : (() => { let s = 0; x.forEach((b, k) => (s |= b << k)); const j = ch.index.get(s); return j == null ? 0 : exact.p[j]; })();
    readPhoto.textContent = (t < N ? `Probability of the first ${t} atom${t > 1 ? "s" : ""}: ` : "Probability of this photo: ")
      + `transformer ${fmtP(Math.exp(lq))}, exact ${fmtP(pex)}.` + (t === N && pex === 0 ? " The blockade forbids this photo." : "");
    if (t >= N) { bStep.disabled = true; bRun.textContent = "Draw another"; atoms.forEach((a) => a.ring.setAttribute("opacity", 0)); cur.setAttribute("opacity", 0); }
    return t < N;
  }

  function runAll() {
    if (t >= N) reset();
    bStep.disabled = true; bRun.disabled = true;
    const go = () => { if (stepOnce()) timer = setTimeout(go, reduced ? 0 : 420); else bRun.disabled = false; };
    go();
  }

  bStep.addEventListener("click", () => stepOnce());
  bRun.addEventListener("click", runAll);
  slider.addEventListener("input", () => {
    delta = Math.round(+slider.value * 20) / 20;
    out.textContent = `Δ = ${delta.toFixed(2)}`; setTag(tag, delta);
    exact = null;
    clearTimeout(timer);
    timer = setTimeout(reset, 120);
  });
  out.textContent = `Δ = ${delta.toFixed(2)}`; setTag(tag, delta);
  reset();
  // draw one photo the first time the figure comes into view
  new IntersectionObserver(([e], obs) => { if (e.isIntersecting) { obs.disconnect(); setTimeout(runAll, 400); } }, { threshold: 0.6 }).observe(svg);
}
