// The physics figures of the quantum-codes page: the code at work (Figure 1), what codes are for
// (Figure 2), a qubit (3), the three-qubit code (4), the 5-qubit code's syndromes (5) and the
// circuit builder (6). All of it runs on the bit rules in js/bits.js, the same as the Python code.
import * as B from "./js/bits.js";
import { bloch, pauli, AXIS, ANGLE, fromAngles } from "./js/bloch.js";
import { Plot, COL, pow10 } from "../assets/plot.js";
import { drawCircuit } from "./js/circuit.js";
import { sizing } from "./js/chartkit.js";

const $ = (id) => document.getElementById(id);
const SVGNS = "http://www.w3.org/2000/svg";
const el = (tag, attrs = {}, parent = null, text = null) => {
  const e = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (text !== null) e.textContent = text;
  if (parent) parent.append(e);
  return e;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const LC = { X: COL.model, Y: COL.hist, Z: COL.prod };            // letter colors: blue, orange, green
const RED = COL.red, INK = "#1C2230", SOFT = "#4F596C", OK = "#1E6B2E", VIOLET = "#5B34D6";
const SUB = "₀₁₂₃₄₅₆₇₈₉";
const sub = (k) => String(k).split("").map((d) => SUB[+d]).join("");
const pct = (v) => (v >= 0.1 ? `${(100 * v).toFixed(0)} %` : v >= 0.01 ? `${(100 * v).toFixed(1)} %` : v >= 0.001 ? `${(100 * v).toFixed(2)} %` : `${(100 * v).toPrecision(2)} %`);
const n0 = (v) => Math.round(v).toLocaleString("en-US");
const STYLE = { fontFamily: "Source Sans 3, sans-serif", fontSize: "13px", color: INK, background: "transparent" };
const TIP = { fontSize: 12, fontFamily: STYLE.fontFamily };
const decades = ([a, b]) => { const t = []; for (let k = Math.ceil(Math.log10(a) - 1e-9); k <= Math.floor(Math.log10(b) + 1e-9); k++) t.push(10 ** k); return t; };
const logAxis = (label, domain, o = {}) => ({ type: "log", label, domain, labelAnchor: "center", labelArrow: "none", tickFormat: pow10, ticks: decades(domain), ...o });

const found = await fetch(new URL("data/found_code.json", import.meta.url)).then((r) => r.json());
const AGENT = found.circuit.map((g) => (g.gate === "CNOT" ? { kind: "CNOT", a: g.control - 1, b: g.target - 1 } : { kind: g.gate, a: g.qubits[0] - 1 }));

// a code with its logical operators: the start code's X1 and Z1 carried through the circuit
function encode(n, gates) {
  let M = B.startCode(n), L = [B.single(n, 0, "X"), B.single(n, 0, "Z")];
  for (const g of gates) { M = B.applyGate(M, g); L = B.applyGate(L, g); }
  return { code: B.canonical(M), LX: L[0], LZ: L[1] };
}

// pentagon of qubits used by Figures 1 and 3
function pentagon(svg, cx, cy, rad, r) {
  const pos = [0, 1, 2, 3, 4].map((q) => { const a = -Math.PI / 2 + (2 * Math.PI * q) / 5; return [cx + rad * Math.cos(a), cy + rad * Math.sin(a)]; });
  const layer = el("g", {}, svg);
  const qs = pos.map(([x, y], q) => {
    const g = el("g", { class: "qb" }, layer);
    const c = el("circle", { cx: x, cy: y, r, fill: "#fff", stroke: INK, "stroke-width": 1.6 }, g);
    const t = el("text", { x, y: y + 1, "text-anchor": "middle", "dominant-baseline": "middle", "font-size": r * 0.78, "font-weight": 600, fill: SOFT }, g, q + 1);
    return { g, c, t, x, y };
  });
  return { pos, qs, layer };
}
// a letter badge next to a qubit (error or fix)
function badge(parent, x, y, letter, { fix = false, size = 13 } = {}) {
  const g = el("g", { class: "badge" }, parent);
  el("rect", { x: x - size, y: y - size, width: 2 * size, height: 2 * size, rx: 4, fill: fix ? "#fff" : LC[letter], stroke: fix ? VIOLET : "none", "stroke-width": 2.2 }, g);
  el("text", { x, y: y + 1, "text-anchor": "middle", "dominant-baseline": "middle", "font-size": size * 1.2, "font-weight": 700, fill: fix ? VIOLET : "#fff" }, g, letter);
  return g;
}

// =====================================================================================
// Figure 1: the agent's code against noise
// =====================================================================================
if ($("fig-protect")) {
  const n = 5, { code, LX, LZ } = encode(n, AGENT), table = B.decoder(code);
  const S0 = fromAngles(0.95, 0.75);                  // the stored state, any will do
  // exact failure rate: every one of the 4^5 error patterns, decoded
  const failW = new Array(n + 1).fill(0), allW = new Array(n + 1).fill(0);
  for (let idx = 0; idx < 4 ** n; idx++) {
    const e = new Uint8Array(2 * n);
    for (let q = 0; q < n; q++) { const l = (idx >> (2 * q)) & 3; e[q] = l & 1; e[n + q] = l >> 1; }
    const w = B.weight(e), fix = table.get(B.synKey(B.syndrome(code, e)));
    allW[w]++;
    if (B.logicalPart(code, B.xor(e, fix), LX, LZ) !== "I") failW[w]++;
  }
  const pExact = (p) => failW.reduce((s, f, w) => s + f * (p / 3) ** w * (1 - p) ** (n - w), 0);
  let breakEven = 0.1;                               // bisection for pExact(p) = p
  { let lo = 0.01, hi = 0.5; for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; (pExact(m) < m ? (lo = m) : (hi = m)); } breakEven = (lo + hi) / 2; }

  // the drawing: five qubits, four checks, lines from each check to the qubits it reads
  const svg = $("pr-svg");
  const { qs } = pentagon(svg, 160, 148, 104, 21);
  const supp = code.map((s) => [0, 1, 2, 3, 4].filter((q) => s[q] | s[n + q]));
  const cpos = [[132, 120], [188, 120], [132, 176], [188, 176]];
  const lines = supp.map((qq, k) => qq.map((q) => el("line", { x1: cpos[k][0], y1: cpos[k][1], x2: qs[q].x, y2: qs[q].y, stroke: "#D9DEE6", "stroke-width": 1.2 }, svg, null)));
  for (const L of lines.flat()) svg.insertBefore(L, svg.firstChild);
  const checks = cpos.map(([x, y], k) => {
    const g = el("g", {}, svg);
    const r = el("rect", { x: x - 17, y: y - 17, width: 34, height: 34, rx: 4, fill: "#fff", stroke: SOFT, "stroke-width": 1.2 }, g);
    const t = el("text", { x, y: y + 1, "text-anchor": "middle", "dominant-baseline": "middle", "font-size": 12, "font-weight": 600, fill: SOFT }, g, `S${sub(k + 1)}`);
    return { r, t, k };
  });
  const badges = el("g", {}, svg);
  const bare = bloch($("pr-bare"), { ghost: S0 }), logical = bloch($("pr-logical"), { ghost: S0 });
  bare.set(S0); logical.set(S0);

  let p = 0.05, running = true, fast = false, gen = 0;
  const st = { rounds: 0, bare: 0, logical: 0 };
  let bareV = S0.slice(), logV = S0.slice();
  const draw1 = () => {
    const e = new Uint8Array(2 * n);
    for (let q = 0; q < n; q++) { const u = Math.random(); if (u < p) { const l = "XYZ"[Math.min(2, Math.floor((3 * u) / p))]; e[q] = +"XY".includes(l); e[n + q] = +"ZY".includes(l); } }
    const u = Math.random(), bl = u < p ? "XYZ"[Math.min(2, Math.floor((3 * u) / p))] : null;
    const syn = B.syndrome(code, e), fix = table.get(B.synKey(syn)), lp = B.logicalPart(code, B.xor(e, fix), LX, LZ);
    return { e, bl, syn, fix, lp };
  };
  const count = (r) => { st.rounds++; if (r.bl) { st.bare++; bareV = pauli(bareV, r.bl); } if (r.lp !== "I") { st.logical++; logV = pauli(logV, r.lp); } };

  const read = () => {
    const f = (k) => (st.rounds ? ` (${pct(k / st.rounds)})` : "");
    $("pr-bare-n").innerHTML = `<b>${n0(st.bare)}</b> error${st.bare === 1 ? "" : "s"} in ${n0(st.rounds)} rounds${f(st.bare)}`;
    $("pr-log-n").innerHTML = `<b>${n0(st.logical)}</b> error${st.logical === 1 ? "" : "s"} in ${n0(st.rounds)} rounds${f(st.logical)}`;
  };
  const clearDraw = () => {
    badges.replaceChildren();
    checks.forEach((c) => { c.r.setAttribute("fill", "#fff"); c.r.setAttribute("stroke", SOFT); c.t.setAttribute("fill", SOFT); });
    lines.flat().forEach((L) => { L.setAttribute("stroke", "#D9DEE6"); L.setAttribute("stroke-width", 1.2); });
    qs.forEach((q) => q.c.setAttribute("stroke", INK));
  };
  const say = (html) => { $("pr-step").innerHTML = html; };

  // ---- the plot: failure per round against p ----
  const plotEl = $("pr-plot");
  const wilson = (k, N) => { if (!N) return null; const z = 1.96, ph = k / N, d = 1 + z * z / N, c = (ph + z * z / (2 * N)) / d, h = (z * Math.sqrt(ph * (1 - ph) / N + z * z / (4 * N * N))) / d; return [Math.max(c - h, 1e-9), c + h]; };
  function plot() {
    const z = sizing(plotEl), W = Math.max(260, plotEl.clientWidth), narrow = W < 520;
    const P = Array.from({ length: 121 }, (_, i) => 10 ** (-3 + (2.5 * i) / 120));
    const rows = P.flatMap((x) => [{ x, y: x, m: "bare" }, { x, y: pExact(x), m: "code" }]);
    const mc = [];
    if (st.rounds) {
      for (const [k, m, c] of [[st.bare, "bare", "#6B7488"], [st.logical, "code", COL.model]]) {
        const ci = wilson(k, st.rounds);
        if (k > 0) mc.push({ x: p, y: k / st.rounds, lo: ci[0], hi: ci[1], m, c });
      }
    }
    const x0 = 1.25e-3;
    plotEl.replaceChildren(Plot.plot({
      width: W, height: z.h(250), style: z.style, marginLeft: z.m(52), marginBottom: z.m(40), marginRight: z.m(14),
      x: logAxis("Error rate p per qubit, per round", [1e-3, 0.32]),
      y: logAxis("Chance the stored qubit is hit, per round", [1e-6, 1]),
      marks: [
        Plot.ruleX([p], { stroke: "#B8C0CE", strokeDasharray: "4,3" }),
        Plot.line(rows, { x: "x", y: "y", z: "m", stroke: (d) => (d.m === "bare" ? "#8A93A6" : COL.model), strokeWidth: 2 * z.k }),
        Plot.text([{ x: x0, y: x0 }], { x: "x", y: "y", text: () => (narrow ? "bare qubit: p" : "bare qubit: p (slope 1)"), dy: -10 * z.k, textAnchor: "start", fill: "#6B7488" }),
        Plot.text([{ x: x0, y: pExact(x0) }], { x: "x", y: "y", text: () => (narrow ? "the code ≈ 10p²" : "the agent's code ≈ 10p² (slope 2)"), dy: 13 * z.k, textAnchor: "start", fill: COL.model }),
        Plot.dot([{ x: breakEven, y: breakEven }], { x: "x", y: "y", r: 4 * z.k, fill: INK }),
        Plot.text([{ x: breakEven, y: breakEven }], { x: "x", y: "y", text: () => (narrow ? "break-even" : `break-even, p ≈ ${breakEven.toFixed(2)}`), dx: -10 * z.k, dy: -10 * z.k, textAnchor: "end", fill: INK }),
        Plot.link(mc, { x1: "x", x2: "x", y1: "lo", y2: "hi", stroke: "c", strokeWidth: 1.5 * z.k }),
        Plot.dot(mc, { x: "x", y: "y", r: 4.5 * z.k, fill: "c", stroke: "#fff", strokeWidth: 1 }),
        Plot.tip(rows, Plot.pointerX({ x: "x", y: "y", ...z.tip, title: (d) => `p = ${d.x.toPrecision(2)}: ${d.m === "bare" ? "bare qubit" : "the agent's code, exact"} ${d.y.toPrecision(3)}` })),
      ],
    }));
    const pe = pExact(p);
    $("pr-read").innerHTML = `At p = ${pct(p)}, the stored qubit is hit with chance <b>${pct(pe)}</b> per round, against ${pct(p)} for a bare qubit`
      + (pe < p ? `: <b>${(p / pe).toFixed(p / pe < 10 ? 1 : 0)} times</b> fewer errors.` : `: the code makes it <b>worse</b>, because two errors in one round are now common.`)
      + ` The code helps below p ≈ ${breakEven.toFixed(2)}.`;
  }
  plotEl._chartDraw = plot;
  let lastPlot = 0;
  const maybePlot = (force = false) => { const t = performance.now(); if (force || t - lastPlot > 400) { lastPlot = t; plot(); } };
  new ResizeObserver(() => plot()).observe(plotEl);

  // ---- watch mode: skip quiet rounds, then show one eventful round step by step ----
  async function watch(my) {
    while (my === gen) {
      if (!running) { await sleep(120); continue; }
      let r = null, quiet = 0;
      for (let i = 0; i < 20000; i++) { const x = draw1(); if (x.bl || x.e.some((b) => b)) { r = x; break; } count(x); quiet++; }
      read(); maybePlot();
      if (!r) { say(`${n0(quiet)} quiet rounds: no errors anywhere.`); await sleep(400); continue; }
      if (quiet) { say(`${n0(quiet)} quiet round${quiet === 1 ? "" : "s"}, then…`); await sleep(reduce ? 200 : 450); if (my !== gen) return; }
      // 1. errors land
      clearDraw();
      const hit = [];
      for (let q = 0; q < n; q++) { const L = B.LETTERS[r.e[q] + 2 * r.e[n + q]]; if (L !== "I") { hit.push(`${L}${sub(q + 1)}`); badge(badges, qs[q].x + 26, qs[q].y - 22, L); qs[q].c.setAttribute("stroke", LC[L]); } }
      say(hit.length ? `Round ${n0(st.rounds + 1)}: ${hit.length === 1 ? "an error" : `${hit.length} errors`} on the five qubits (${hit.join(", ")})${r.bl ? `; the bare qubit gets ${r.bl}.` : "."}` : `Round ${n0(st.rounds + 1)}: the five qubits are fine; the bare qubit gets ${r.bl}.`);
      const pb = r.bl ? bare.turn(AXIS[r.bl], Math.PI, 500) : Promise.resolve();
      await sleep(reduce ? 300 : 900); if (my !== gen) return;
      // 2. checks fire
      const fired = r.syn.map((s, k) => (s ? k : -1)).filter((k) => k >= 0);
      fired.forEach((k) => { checks[k].r.setAttribute("fill", RED); checks[k].r.setAttribute("stroke", RED); checks[k].t.setAttribute("fill", "#fff"); lines[k].forEach((L) => { L.setAttribute("stroke", RED); L.setAttribute("stroke-width", 1.6); }); });
      if (hit.length) say(fired.length ? `Checks ${fired.map((k) => `S${sub(k + 1)}`).join(", ")} read −1. No check reads the stored qubit itself.` : "No check fires: these errors cancel out on the stored states.");
      await sleep(reduce ? 300 : 900); if (my !== gen) return;
      // 3. the decoder undoes the single-qubit error with that syndrome
      const fq = [0, 1, 2, 3, 4].find((q) => r.fix[q] | r.fix[n + q]);
      if (fq !== undefined) badge(badges, qs[fq].x - 26, qs[fq].y - 22, B.LETTERS[r.fix[fq] + 2 * r.fix[n + fq]], { fix: true });
      count(r); read(); maybePlot();
      if (!hit.length) say("Nothing to fix on the five qubits.");
      else if (r.lp === "I") say(`<span class="ok">Fixed${fq !== undefined ? `: the decoder undoes ${B.LETTERS[r.fix[fq] + 2 * r.fix[n + fq]]}${sub(fq + 1)}` : ""}. The stored qubit is untouched.</span>`);
      else { say(`<span class="bad">${hit.length} errors in one round fool the checks: the fix completes a logical ${r.lp}, and the stored qubit is hit.</span>`); logical.turn(AXIS[r.lp], Math.PI, 600); }
      await pb;
      await sleep(reduce ? 500 : 1500); if (my !== gen) return;
      clearDraw();
    }
  }
  // ---- fast mode: many rounds per frame ----
  function fastLoop(my) {
    const frame = () => {
      if (my !== gen) return;
      if (running) {
        for (let i = 0; i < 4000; i++) count(draw1());
        read(); maybePlot();
        bare.set(bareV); logical.set(logV);
        say(`${n0(st.rounds)} rounds so far.`);
      }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }
  const start = () => { gen++; clearDraw(); bare.set(bareV); logical.set(logV); fast ? fastLoop(gen) : watch(gen); };
  const reset = () => { st.rounds = st.bare = st.logical = 0; bareV = S0.slice(); logV = S0.slice(); read(); plot(); start(); };

  const slider = $("pr-p"), toP = (v) => 10 ** (-3 + (2.5 * v) / 100);
  slider.value = Math.round(((Math.log10(p) + 3) / 2.5) * 100);
  const showP = () => { $("pr-pv").textContent = `p = ${pct(p)}`; };
  slider.addEventListener("input", () => { p = toP(+slider.value); showP(); reset(); });
  let userPaused = false;
  $("pr-run").addEventListener("click", () => { running = !running; userPaused = !running; $("pr-run").textContent = running ? "Pause" : "Run"; });
  const setFast = (f) => { fast = f; $("pr-slow").setAttribute("aria-pressed", !f); $("pr-fast").setAttribute("aria-pressed", f); start(); };
  $("pr-slow").addEventListener("click", () => setFast(false));
  $("pr-fast").addEventListener("click", () => setFast(true));
  $("pr-reset").addEventListener("click", reset);
  // run only while on screen
  new IntersectionObserver(([e]) => {
    if (userPaused) return;
    running = e.isIntersecting; $("pr-run").textContent = running ? "Pause" : "Run";
  }).observe($("fig-protect"));
  showP(); read(); plot();
  // reduced motion: start paused
  if (reduce) { running = false; userPaused = true; $("pr-run").textContent = "Run"; }
  start();
  window.__qecHero = { pExact, breakEven, failW, allW, LX: B.toStr(LX), LZ: B.toStr(LZ), code: code.map(B.toStr) };
}

// =====================================================================================
// Figure 2: what it takes, surface-code rule of thumb
// =====================================================================================
if ($("fig-scale")) {
  const PTH = 0.01, A = 0.1, TARGET = 1e-12;
  const eps = (p, d) => Math.min(0.5, A * (p / PTH) ** ((d + 1) / 2));
  const slider = $("sc-p"), toP = (v) => 10 ** (-4 + (2 * v) / 100);
  let p = 1e-3;
  slider.value = 50;
  const box = $("plot-scale");
  const draw = () => {
    const D = Array.from({ length: 15 }, (_, i) => 3 + 2 * i);
    const rows = D.map((d) => ({ d, y: eps(p, d), q: 2 * d * d - 1 }));
    const need = D.find((d) => eps(p, d) <= TARGET * (1 + 1e-9));
    const z = sizing(box);
    box.replaceChildren(Plot.plot({
      width: Math.max(260, box.clientWidth), height: z.h(260), style: z.style, marginLeft: z.m(52), marginBottom: z.m(40), marginRight: z.m(14),
      x: { label: "Code distance d (the code has 2d² − 1 qubits)", domain: [2, 32], ticks: [3, 7, 11, 15, 19, 23, 27, 31], labelAnchor: "center", labelArrow: "none" },
      y: logAxis("Logical error per round", [1e-16, 1], { ticks: [1e-15, 1e-12, 1e-9, 1e-6, 1e-3, 1] }),
      marks: [
        Plot.ruleY([TARGET], { stroke: INK, strokeDasharray: "5,4" }),
        Plot.text(["10⁻¹²: billions of operations"], { x: 31.5, y: TARGET, dy: -8, textAnchor: "end", fill: INK, frameAnchor: "right" }),
        Plot.line(rows, { x: "d", y: "y", stroke: COL.model, strokeWidth: 2 * z.k }),
        Plot.dot(rows, { x: "d", y: "y", r: 3.5 * z.k, fill: COL.model }),
        Plot.dot([{ d: 7, y: 1.43e-3 }], { x: "d", y: "y", r: 6 * z.k, symbol: "diamond", fill: COL.hist, stroke: INK }),
        Plot.text([{ d: 7, y: 1.43e-3 }], { x: "d", y: "y", text: () => "Google 2024: 0.143 % at d = 7", dx: 10, dy: -10, textAnchor: "start", fill: INK }),
        Plot.tip(rows, Plot.pointerX({ x: "d", y: "y", ...z.tip, title: (d) => `d = ${d.d}: ${d.q.toLocaleString("en-US")} qubits, logical error ${d.y.toPrecision(2)} per round` })),
      ],
    }));
    const lam = PTH / p;
    $("sc-pv").textContent = `p = ${p < 1e-3 ? p.toPrecision(2) : pct(p)}`;
    $("sc-read").innerHTML = p >= PTH
      ? `At or above the threshold (about 1 %) a bigger code does <b>not</b> help: more qubits bring more errors than the extra checks can catch.`
      : `Each step of 2 in distance divides the logical error by Λ = p<sub>th</sub>/p ≈ <b>${lam.toFixed(lam < 10 ? 1 : 0)}</b>. `
        + (need ? `Reaching 10⁻¹² takes <b>d = ${need}</b>: <b>${(2 * need * need - 1).toLocaleString("en-US")} physical qubits</b> for one logical qubit.` : "Even d = 31 does not reach 10⁻¹² here.");
  };
  slider.addEventListener("input", () => { p = toP(+slider.value); draw(); });
  box._chartDraw = draw;
  draw();
  let w = box.clientWidth;
  new ResizeObserver(() => { if (Math.abs(box.clientWidth - w) > 4) { w = box.clientWidth; draw(); } }).observe(box);
}

// =====================================================================================
// The primer, Figure 1: one qubit on the Bloch sphere
// =====================================================================================
if ($("fig-qubit")) {
  const b = bloch($("q-canvas"));
  const WHAT = {
    X: "<b>X, the bit flip:</b> a half turn about x. It swaps |0⟩ and |1⟩.",
    Y: "<b>Y, both at once:</b> a half turn about y. It flips the bit and the phase.",
    Z: "<b>Z, the phase flip:</b> a half turn about z. It leaves |0⟩ and |1⟩ alone but turns |+⟩ into |−⟩. Classical bits have no such error.",
    H: "<b>H, the Hadamard gate:</b> a half turn about the x + z diagonal. It swaps the x and z axes, so it turns bit flips into phase flips and back.",
    S: "<b>S, the phase gate:</b> a quarter turn about z. It turns X into Y.",
  };
  const m2 = (v) => (Math.abs(v) < 5e-3 ? "0.00" : v.toFixed(2).replace("-", "−"));
  const fmt = (re, im) => {
    const r = Math.abs(re) < 5e-4 ? 0 : re, i = Math.abs(im) < 5e-4 ? 0 : im;
    if (!i) return m2(r);
    if (!r) return `${m2(i)}i`;
    return `(${m2(r)} ${i < 0 ? "−" : "+"} ${Math.abs(i).toFixed(2)}i)`;
  };
  const show = (msg) => {
    const [x, y, z] = b.state, th = Math.acos(Math.max(-1, Math.min(1, z))), ph = Math.atan2(y, x);
    const a = Math.cos(th / 2), s = Math.sin(th / 2);
    $("q-read").innerHTML = `|ψ⟩ = <b>${fmt(a, 0)}</b>|0⟩ + <b>${fmt(s * Math.cos(ph), s * Math.sin(ph))}</b>|1⟩ &nbsp;·&nbsp; Bloch vector (${m2(x)}, ${m2(y)}, ${m2(z)})`;
    if (msg !== undefined) $("q-what").innerHTML = msg;
  };
  b.set(fromAngles(0.7, 0.4));
  show("Press a gate. Drag the sphere to turn it.");
  let queue = Promise.resolve();                     // presses during a turn wait their turn
  for (const btn of document.querySelectorAll("#fig-qubit [data-g]")) {
    btn.addEventListener("click", () => {
      const g = btn.dataset.g;
      queue = queue.then(async () => {
        if (g === "reset") { b.set([0, 0, 1]); return show("Back to |0⟩."); }
        if (g === "rand") { b.set(fromAngles(Math.acos(2 * Math.random() - 1), 2 * Math.PI * Math.random())); return show("A random state: any point on the sphere is a valid qubit."); }
        show(WHAT[g]);
        await b.turn(AXIS[g === "S" ? "Z" : g], ANGLE[g], 650);
        show();
      });
    });
  }
}

// =====================================================================================
// The primer, Figure 2: the three-qubit bit-flip code
// =====================================================================================
if ($("fig-rep")) {
  const svg = $("rep-svg"), xs = [110, 260, 410], Y = 150;
  const checkX = [185, 335];
  const lines = [[0, 1], [1, 2]].map(([a, b], k) => [a, b].map((q) => el("line", { x1: checkX[k], y1: 62, x2: xs[q], y2: Y - 26, stroke: "#C9D0DB", "stroke-width": 1.5 }, svg)));
  const checks = checkX.map((x, k) => {
    const g = el("g", {}, svg);
    const r = el("rect", { x: x - 34, y: 30, width: 68, height: 34, rx: 5, fill: "#fff", stroke: SOFT, "stroke-width": 1.3 }, g);
    const t = el("text", { x, y: 48, "text-anchor": "middle", "dominant-baseline": "middle", "font-size": 15, "font-weight": 600, fill: INK }, g, k ? "Z₂Z₃" : "Z₁Z₂");
    const v = el("text", { x, y: 18, "text-anchor": "middle", "font-size": 14, fill: SOFT }, g, "?");
    return { r, t, v };
  });
  const qb = xs.map((x, q) => {
    const g = el("g", { class: "hit-q", tabindex: 0, role: "button", "aria-label": `Hit qubit ${q + 1}` }, svg);
    const c = el("circle", { cx: x, cy: Y, r: 26, fill: "#fff", stroke: INK, "stroke-width": 1.6 }, g);
    el("text", { x, y: Y + 1, "text-anchor": "middle", "dominant-baseline": "middle", "font-size": 17, "font-weight": 600, fill: SOFT }, g, `q${sub(q + 1)}`);
    return { g, c, x };
  });
  const badges = el("g", {}, svg);
  let m = [0, 0, 0], sign = 1, hits = [], kind = "X", busy = false, measured = false, seen = [0, 0];
  const syn = () => [m[0] ^ m[1], m[1] ^ m[2]];
  const state = () => {
    const bit = (b, on) => (on ? `<span class="flip">${b}</span>` : b);
    const s0 = m.map((v, q) => bit(v, v)).join(""), s1 = m.map((v, q) => bit(1 - v, v)).join("");
    return `α|${s0}⟩ ${sign > 0 ? "+" : "<span class=\"flip\">−</span>"} β|${s1}⟩`;
  };
  const render = () => {
    badges.replaceChildren();
    hits.forEach(({ q, L, fix }, i) => badge(badges, xs[q] + (fix ? -30 : 30) , Y - 30 - 0 * i, L, { fix }));
    const s = seen;
    checks.forEach((c, k) => {
      const on = measured && s[k];
      c.r.setAttribute("fill", on ? RED : "#fff"); c.r.setAttribute("stroke", on ? RED : SOFT); c.t.setAttribute("fill", on ? "#fff" : INK);
      c.v.textContent = measured ? (s[k] ? "−1" : "+1") : "?"; c.v.setAttribute("fill", on ? RED : SOFT);
      lines[k].forEach((L) => L.setAttribute("stroke", on ? RED : "#C9D0DB"));
    });
    $("rep-state").innerHTML = state();
  };
  const say = (h) => { $("rep-read").innerHTML = h; };
  const hit = (q) => {
    if (busy) return;
    if (measured) { measured = false; hits = hits.filter((h) => !h.fix); }
    if (kind === "X") m[q] ^= 1; else sign = -sign;
    hits.push({ q, L: kind });
    render();
    say(kind === "X" ? `A bit flip on qubit ${q + 1}. Now measure the checks.` : `A phase flip on qubit ${q + 1}: Z gives |1⟩ a minus sign, so β picks one up. Now measure the checks.`);
  };
  qb.forEach((b, q) => {
    b.g.addEventListener("click", () => hit(q));
    b.g.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); hit(q); } });
  });
  const setKind = (k) => { kind = k; $("rep-x").setAttribute("aria-pressed", k === "X"); $("rep-z").setAttribute("aria-pressed", k === "Z"); };
  $("rep-x").addEventListener("click", () => setKind("X"));
  $("rep-z").addEventListener("click", () => setKind("Z"));
  $("rep-reset").addEventListener("click", () => { m = [0, 0, 0]; sign = 1; hits = []; measured = false; render(); say("Click a qubit to hit it with the chosen error."); });
  $("rep-fix").addEventListener("click", async () => {
    if (busy) return;
    busy = true; measured = true; seen = syn(); render();
    const s = seen, nx = hits.filter((h) => h.L === "X").length, nz = hits.filter((h) => h.L === "Z").length;
    const q = s[0] && s[1] ? 1 : s[0] ? 0 : s[1] ? 2 : -1;
    const reading = `Z₁Z₂ = ${s[0] ? "−1" : "+1"}, Z₂Z₃ = ${s[1] ? "−1" : "+1"}`;
    say(`${reading}. ` + (q < 0 ? "No check fires." : `Only a flip of qubit ${q + 1} gives that, so flip it back.`));
    await sleep(reduce ? 200 : 900);
    if (q >= 0) { m[q] ^= 1; hits.push({ q, L: "X", fix: true }); render(); }
    const flippedAll = m.every((v) => v === 1), ok = m.every((v) => v === 0) && sign > 0;
    let msg;
    if (!nx && !nz) msg = `${reading}: nothing to fix.`;
    else if (ok) msg = `<span class="ok">${reading}. Fixed: back to α|000⟩ + β|111⟩.</span> The checks only compare qubits, so they learn where the flip is and nothing about α or β. The superposition survives.`;
    else if (flippedAll && nz % 2 === 0 && q < 0) msg = `<span class="bad">${reading}: all three qubits flipped, which looks exactly like a stored state. The stored qubit is wrong, and nothing noticed.</span>`;
    else if (flippedAll && nz % 2 === 0) msg = `<span class="bad">${reading}, but ${nx} qubits had flipped, not one. The "fix" completes a flip of all three: β|000⟩ + α|111⟩. The stored qubit is wrong.</span> One error is fixed; two are not.`;
    else if (nz % 2 === 1) msg = `<span class="bad">${reading}. The phase flip went unseen: the state is ${state().replace(/<[^>]+>/g, "")}, and the checks cannot tell.</span> This code only guards against bit flips; a real code needs checks of both kinds.`;
    else msg = `${reading}.`;
    say(msg);
    busy = false;
  });
  render();
  say("Click a qubit to hit it with the chosen error.");
}

// =====================================================================================
// Figure 3: the 5-qubit code, one syndrome per error
// =====================================================================================
if ($("fig-five")) {
  const n = 5, STAB = ["XZZXI", "IXZZX", "XIXZZ", "ZXIXZ"], code = STAB.map(B.fromStr);
  const LX = B.fromStr("XXXXX"), LZ = B.fromStr("ZZZZZ"), Cc = B.canonical(code), table = B.decoder(code);
  const svg = $("five-svg");
  const { qs } = pentagon(svg, 150, 140, 100, 24);
  qs.forEach((q, i) => { q.g.setAttribute("tabindex", 0); q.g.setAttribute("role", "button"); q.g.setAttribute("aria-label", `Put the error on qubit ${i + 1}`); q.g.classList.add("hit-q"); });
  const badges = el("g", {}, svg);
  let letter = "X", two = false, errs = [];                   // errs: [{q, L}]
  const name = (e) => { if (B.weight(e) === 0) return "none"; const q = [0, 1, 2, 3, 4].find((k) => e[k] | e[n + k]); return `${B.LETTERS[e[q] + 2 * e[n + q]]}${sub(q + 1)}`; };
  // the 4 x 4 syndrome table: cell (s1 s2, s3 s4)
  const tb = $("five-table");
  const cells = [];
  {
    const head = (t, c = "th") => { const d = document.createElement("div"); d.className = c; d.textContent = t; tb.append(d); };
    head("S₁S₂ \\ S₃S₄", "th corner");
    for (const c of ["++", "+−", "−+", "−−"]) head(c);
    for (let r = 0; r < 4; r++) {
      head(["++", "+−", "−+", "−−"][r]);
      for (let c = 0; c < 4; c++) {
        const s = [r >> 1, r & 1, c >> 1, c & 1], key = B.synKey(s), e = table.get(key);
        const d = document.createElement("div"); d.className = "cellsyn";
        const nm = name(e); d.textContent = nm;
        if (nm !== "none") d.style.color = LC[nm[0]];
        tb.append(d); cells[key] = d;
      }
    }
  }
  const render = () => {
    badges.replaceChildren();
    qs.forEach((q) => q.c.setAttribute("stroke", INK));
    errs.forEach(({ q, L }, i) => { badge(badges, qs[q].x + 28, qs[q].y - 24, L); qs[q].c.setAttribute("stroke", LC[L]); });
    let e = new Uint8Array(2 * n);
    for (const { q, L } of errs) e = B.xor(e, B.single(n, q, L));
    const s = B.syndrome(code, e), key = B.synKey(s), fix = table.get(key), lp = B.logicalPart(Cc, B.xor(e, fix), LX, LZ);
    const eStr = B.toStr(e);
    B.drawGrid($("five-grid"), STAB, { mark: (row, q) => { const a = row[q], b = eStr[q]; return a !== "I" && b !== "I" && a !== b; } });
    // syndrome bits beside the grid
    $("five-syn").replaceChildren(...s.map((b, k) => { const d = document.createElement("div"); d.className = `sb ${b ? "on" : ""}`; d.textContent = b ? "−1" : "+1"; return d; }));
    cells.forEach((c, k) => c && c.classList.toggle("now", k === key));
    const er = errs.map(({ q, L }) => `${L}${sub(q + 1)}`).join(" and ");
    const fired = s.map((b, k) => (b ? `S${sub(k + 1)}` : null)).filter(Boolean);
    let msg;
    if (!errs.length) msg = "No error: every check reads +1. Pick a letter and click a qubit.";
    else if (errs.length === 1) msg = `${er} anticommutes with ${fired.join(", ")} (a different letter on the same qubit, ringed), so ${fired.length === 1 ? "that check reads" : "those checks read"} −1. <b>That syndrome belongs to ${er} alone</b>, so the decoder knows exactly what to undo.`;
    else if (lp === "I") msg = `${er} together give the syndrome of ${name(fix)}. Undoing ${name(fix)} happens to leave a stabilizer: no harm done.`;
    else msg = `<span class="bad">${er} together give the syndrome of ${name(fix)}. The decoder undoes ${name(fix)}, and what is left is a logical ${lp}: the stored qubit is hit.</span> Distance 3 means one error is always fixed, two are not.`;
    $("five-read").innerHTML = msg;
  };
  const click = (q) => {
    if (!two) errs = [{ q, L: letter }];
    else if (errs.length >= 2) errs = [{ q, L: letter }];
    else if (errs.length === 1 && errs[0].q === q) errs = [{ q, L: letter }];
    else errs.push({ q, L: letter });
    render();
  };
  qs.forEach((qq, q) => {
    qq.g.addEventListener("click", () => click(q));
    qq.g.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); click(q); } });
  });
  for (const L of "XYZ") $(`five-${L}`).addEventListener("click", () => { letter = L; for (const M of "XYZ") $(`five-${M}`).setAttribute("aria-pressed", M === L); });
  const setTwo = (t) => { two = t; $("five-one").setAttribute("aria-pressed", !t); $("five-two").setAttribute("aria-pressed", t); errs = errs.slice(0, 1); render(); };
  $("five-one").addEventListener("click", () => setTwo(false));
  $("five-two").addEventListener("click", () => setTwo(true));
  $("five-clear").addEventListener("click", () => { errs = []; render(); });
  errs = [{ q: 1, L: "X" }];
  render();
}

// =====================================================================================
// Figure 4: a circuit makes the code
// =====================================================================================
if ($("fig-circuit")) {
  const n = 5, pairs = B.errorPairs(n, 0.05, 0.5), K0 = B.score(B.startCode(n), pairs).K;
  const svg = $("cc-svg");
  let seq = [], kind = "H", ctrl = null, timer = null, playing = -1;
  const drawC = () => drawCircuit(svg, n, seq, { hot: playing, ctrl, onWire: place,
    label: (q) => `Place ${kind === "CNOT" ? (ctrl === null ? "the CNOT control" : "the CNOT target") : kind} on qubit ${q + 1}` });
  function show() {
    const { code, LX, LZ } = encode(n, seq), { K, bad } = B.score(code, pairs);
    B.drawGrid($("cc-grid"), code.map(B.toStr), { extra: [["X̄", B.toStr(LX)], ["Z̄", B.toStr(LZ)]] });
    $("cc-meter").style.width = `${((100 * K) / K0).toFixed(1)}%`;
    $("cc-read").innerHTML = K === 0
      ? `<b>K = 0: a perfect code</b> after ${seq.length} gates. Every single-qubit error now has its own syndrome. The stored qubit's X̄ and Z̄ act on ${B.weight(LX)} and ${B.weight(LZ)} qubits: no single error can reach it unseen.`
      : `<b>K = ${K.toPrecision(3)}</b> (${((100 * K) / K0).toFixed(1)} % of the start), from ${bad} bad error pair${bad === 1 ? "" : "s"}. ${seq.length ? "" : "At the start the data sits in qubit 1 alone, so any error on it goes unseen."}`;
    $("cc-circ").innerHTML = seq.length ? `Circuit: <b>${seq.map(B.label).join(" · ")}</b>` : "Circuit: no gates yet.";
    $("cc-undo").disabled = !seq.length;
    $("cc-hint").textContent = kind === "CNOT" ? (ctrl === null ? "Click the control wire." : "Now click the target wire.") : `Click a wire to place ${kind}.`;
    drawC();
  }
  function place(q) {
    stop();
    if (kind !== "CNOT") seq.push({ kind, a: q });
    else if (ctrl === null) ctrl = q;
    else if (ctrl === q) ctrl = null;
    else { seq.push({ kind: "CNOT", a: ctrl, b: q }); ctrl = null; }
    show();
  }
  const stop = () => { clearInterval(timer); timer = null; playing = -1; $("cc-agent").textContent = "Play the agent's circuit"; };
  for (const k of ["H", "S", "CNOT"]) $(`cc-${k}`).addEventListener("click", () => { kind = k; ctrl = null; for (const j of ["H", "S", "CNOT"]) $(`cc-${j}`).setAttribute("aria-pressed", j === k); show(); });
  $("cc-undo").addEventListener("click", () => { stop(); ctrl = null; seq.pop(); show(); });
  $("cc-reset").addEventListener("click", () => { stop(); ctrl = null; seq = []; show(); });
  $("cc-agent").addEventListener("click", () => {
    if (timer) { stop(); return show(); }
    seq = []; ctrl = null; show();
    $("cc-agent").textContent = "Pause";
    timer = setInterval(() => {
      if (seq.length >= AGENT.length) { stop(); return show(); }
      seq.push(AGENT[seq.length]); playing = seq.length - 1; show();
      if (seq.length >= AGENT.length) { clearInterval(timer); timer = null; setTimeout(() => { playing = -1; $("cc-agent").textContent = "Play the agent's circuit"; show(); }, 900); }
    }, reduce ? 150 : 850);
  });
  show();
}
