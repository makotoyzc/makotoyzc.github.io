// The quantum-codes page, results part: six charts and a code viewer (the physics figures are in
// physics.js, the live agent in agent.js). Every number comes from data/*.json, written by
// RL_QEC_Codes/export_web.py. Each chart labels its own finding on the chart.
import { Plot, COL, pow10 } from "../assets/plot.js";
import { fromStr, toStr, canonical, drawGrid } from "./js/bits.js";
import { sizing } from "./js/chartkit.js";

const get = (f) => fetch(`data/${f}`).then((r) => r.json());
const $ = (id) => document.getElementById(id);
const [key, learn, vs, noise, cost, scal] = await Promise.all(
  ["answer_key.json", "learning.json", "search_vs_rl.json", "noise_aware_long.json", "cost.json", "scaling.json"].map(get));
const C = { rand: "#8A93A6", an: COL.hist, disc: COL.model, learn: COL.prod, stuck: COL.red, ink: COL.exact };

// ---------- small helpers ----------
const n0 = (v) => Math.round(v).toLocaleString("en-US");
const big = (v) => (v >= 1e6 ? `${(v / 1e6).toFixed(2)} million` : n0(v));
const short = (v) => (v >= 1e6 ? `${(v / 1e6).toFixed(1)} M` : v >= 1e4 ? `${Math.round(v / 1e3)}k` : n0(v));
const sig = (v, d = 3) => (v === 0 ? "0" : v.toPrecision(d));
// draw now, again on resize, and again when talk.js moves the figure onto a slide
function chart(el, make) {
  const draw = () => el.replaceChildren(make(Math.max(260, el.clientWidth), sizing(el)));
  draw();
  el._chartDraw = draw;
  let w = el.clientWidth;
  new ResizeObserver(() => { if (Math.abs(el.clientWidth - w) > 4) { w = el.clientWidth; draw(); } }).observe(el);
}
const decades = ([a, b]) => { const t = []; for (let k = Math.ceil(Math.log10(a) - 1e-9); k <= Math.floor(Math.log10(b) + 1e-9); k++) t.push(10 ** k); return t; };
const logAxis = (label, domain) => ({ type: "log", label, domain, labelAnchor: "center", labelArrow: "none", tickFormat: pow10, ticks: decades(domain) });
const linAxis = (label, o = {}) => ({ label, labelAnchor: "center", labelArrow: "none", ...o });
const frame = (z, height, o = {}) => ({ height: z.h(height), style: z.style, marginLeft: z.m(o.left ?? 58), marginBottom: z.m(42), marginRight: z.m(o.right ?? 14), marginTop: z.m(o.top ?? 20) });

// ---------- Figure 5: the answer key, shortest encoder per code ----------
chart($("plot-key"), (width, z) => {
  const b = key.by_n["5"], all = b.encoder_length, perf = b.perfect_encoder_length;
  const rows = all.gates.map((g, i) => ({ g, all: all.counts[i], perf: perf.counts[i] }));
  const nPerf = perf.counts.reduce((s, c) => s + c, 0);
  return Plot.plot({
    width, ...frame(z, 290, { left: 52 }),
    x: linAxis("Fewest gates that build the code", { padding: 0.15 }),
    y: logAxis("Codes", [0.6, 5e5]),
    marks: [
      Plot.barY(rows, { x: "g", y1: 0.6, y2: (d) => Math.max(d.all, 0.6), fill: C.rand, fillOpacity: 0.55 }),
      Plot.barY(rows.filter((d) => d.perf), { x: "g", y1: 0.6, y2: "perf", fill: C.stuck, inset: 6 * z.k }),
      Plot.text([`red: the ${n0(nPerf)} perfect codes, all 10 to 12 gates from the start`], { x: 0, y: 1.5e5, textAnchor: "start", fill: C.stuck, fontWeight: 600, dx: -6 * z.k }),
      Plot.tip(rows, Plot.pointerX({ x: "g", y: "all", ...z.tip,
        title: (d) => `${d.g} gates: ${n0(d.all)} codes` + (d.perf ? `, ${n0(d.perf)} of them perfect` : "") })),
    ],
  });
});

// ---------- Figure 7: learning curves at n = 5 ----------
chart($("plot-learn"), (width, z) => {
  const panel = learn.panels.find((p) => p.id === "n5_c");
  const color = (r) => r.variant.includes("bonus") ? C.learn : r.variant.includes("log") ? C.disc : r.variant === "B" ? C.an : C.stuck;
  const rows = panel.runs.flatMap((r) => r.episodes.map((e, i) => ({ x: e, y: r.success_rate[i], run: `${r.label}, seed ${r.seed}`, c: color(r) })));
  const half = (r) => r.episodes.find((e, i) => r.success_rate[i] >= 0.5);
  const bonusHalf = panel.runs.filter((r) => r.variant.includes("bonus")).map(half);
  const logHalf = half(panel.runs.find((r) => r.variant.includes("log")));
  return Plot.plot({
    width, ...frame(z, 290),
    x: linAxis("Training games", { domain: [0, 1.2e6], tickFormat: (v) => (v === 0 ? "0" : v >= 1e6 ? `${v / 1e6} M` : `${v / 1e3}k`) }),
    y: linAxis("Games ending at K = 0", { domain: [0, 1.04], grid: true, ticks: [0, 0.25, 0.5, 0.75, 1], tickFormat: (v) => `${Math.round(100 * v)} %` }),
    marks: [
      Plot.line(rows, { x: "x", y: "y", z: "run", stroke: "c", strokeWidth: 1.6 * z.k, clip: true }),
      Plot.text([`+1 bonus at K = 0: all 3 seeds, half the games by ${short(Math.min(...bonusHalf))}–${short(Math.max(...bonusHalf))} games`], { x: 3.2e5, y: 0.82, textAnchor: "start", fill: C.learn, fontWeight: 600 }),
      Plot.text([`log reward: by ${short(logHalf)}`], { x: 3.2e5, y: 0.7, textAnchor: "start", fill: C.disc, fontWeight: 600 }),
      Plot.text(["plain reward and the paper's: stuck at 98 % of the way, no perfect games"], { x: 3.2e5, y: 0.1, textAnchor: "start", fill: C.stuck, fontWeight: 600 }),
      Plot.tip(rows.filter((d) => d.x <= 1.2e6), Plot.pointer({ x: "x", y: "y", ...z.tip, title: (d) => `${d.run}: ${Math.round(100 * d.y)} % after ${n0(d.x)} games` })),
    ],
  });
});

// ---------- Figure 8: RL against search, n = 5 ----------
chart($("plot-vs"), (width, z) => {
  const b = vs.by_n["5"], pick = { random: C.rand, annealing: C.an, rl_discovery: C.disc, rl_learned_A_bonus1: C.learn };
  const curves = b.curves.filter((c) => c.id in pick);
  const rows = curves.flatMap((c) => b.evals_grid.map((x, i) => ({ x, y: c.fraction_found[i], id: c.id, name: c.label, med: c.median_evals, c: pick[c.id] })));
  const med = curves.map((c) => ({ x: c.median_evals, y: 0.5, c: pick[c.id], id: c.id }));
  const where = { annealing: [-6, 18, "end"], random: [4, -10, "start"], rl_discovery: [6, 18, "start"], rl_learned_A_bonus1: [-6, -10, "end"] };
  const ratio = med.find((m) => m.id === "rl_learned_A_bonus1").x / med.find((m) => m.id === "annealing").x;
  return Plot.plot({
    width, ...frame(z, 310),
    x: logAxis("Evaluations (gates applied, training included)", [1e3, 1e7]),
    y: linAxis("Seeds that found it", { domain: [0, 1], grid: true, tickFormat: (v) => `${Math.round(100 * v)} %` }),
    marks: [
      Plot.ruleY([0.5], { stroke: "#B8C0CE", strokeDasharray: "4,3" }),
      Plot.line(rows.filter((d) => !d.id.startsWith("rl_learned")), { x: "x", y: "y", z: "id", stroke: "c", strokeWidth: 1.8 * z.k, curve: "step-after" }),
      Plot.line(rows.filter((d) => d.id.startsWith("rl_learned")), { x: "x", y: "y", stroke: C.learn, strokeWidth: 1.8 * z.k, curve: "step-after", strokeDasharray: "6,4" }),
      Plot.dot(med, { x: "x", y: "y", r: 5 * z.k, fill: "c", stroke: "#fff", strokeWidth: 1.5 }),
      ...med.map((m) => Plot.text([m], { x: "x", y: "y", text: (d) => short(d.x), fill: m.c, fontWeight: 600, dx: where[m.id][0] * z.k, dy: where[m.id][1] * z.k, textAnchor: where[m.id][2] })),
      Plot.text([`median: annealing is ${Math.round(ratio)}× cheaper than learning`], { x: 1.2e3, y: 0.93, textAnchor: "start", fill: C.ink, fontWeight: 600 }),
      Plot.tip(rows, Plot.pointer({ x: "x", y: "y", ...z.tip,
        title: (d) => `${d.name}\n${Math.round(100 * d.y)} % of seeds by ${n0(d.x)} evaluations\nmedian ${n0(d.med)}` })),
    ],
  });
});

// ---------- Figure 9: the noise-aware agent ----------
{
  const P = Object.keys(noise.main.by_p), seenP = (p) => noise.main.by_p[p].p_seen;
  let cur = "0.05";
  const box = $("noise-p");
  const buttons = P.map((p) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = `p = ${p}` + (seenP(p) ? "" : " (never trained)");
    b.addEventListener("click", () => { cur = p; draw(); });
    box.append(b);
    return b;
  });
  const rowsFor = (p) => {
    const b = noise.main.by_p[p];
    return b.eta.map((eta, i) => ({ eta, r: b.K_agent[i] / b.K_star[i], seen: b.seen[i], gates: b.gates[i],
      exact: b.is_exact_best[i], cls: b.agent_class[i].join(", "), best: b.best_classes[i].map((c) => c.join(", ")).join(" or ") }));
  };
  const el = $("plot-noise");
  const draw = () => {
    const z = sizing(el);
    buttons.forEach((b, i) => b.setAttribute("aria-pressed", P[i] === cur));
    const rows = rowsFor(cur), sw = noise.switch_eta[cur];
    el.replaceChildren(Plot.plot({
      width: Math.max(260, el.clientWidth), ...frame(z, 290, { left: 52 }),
      x: logAxis("Noise bias η (Z-heavy to the right)", [8e-4, 1.3e4]),
      y: linAxis("K of the agent's code / best K", { domain: [0.9, 2.05], grid: true }),
      marks: [
        Plot.rectX([{}], { x1: 8e-4, x2: sw, fill: "#F6E7E7", fillOpacity: 0.7 }),
        Plot.ruleY([1], { stroke: "#B8C0CE" }),
        Plot.ruleX([sw], { stroke: C.ink, strokeDasharray: "4,3" }),
        Plot.text([`switch at η ≈ ${sig(sw, 2)}`], { x: sw, frameAnchor: "top", dx: 6 * z.k, dy: 4 * z.k, textAnchor: "start", fill: C.ink }),
        Plot.text(["another code\nis best here"], { x: 9e-4, y: 0.93, textAnchor: "start", lineAnchor: "bottom", fill: "#8E1C1C", fontWeight: 600 }),
        Plot.text(["the agent's code is the best one"], { x: 30, y: 1.08, textAnchor: "middle", fill: C.disc, fontWeight: 600 }),
        Plot.dot(rows, { x: "eta", y: "r", r: 4.5 * z.k, stroke: C.disc, strokeWidth: 1.5, fill: (d) => d.seen ? C.disc : "white" }),
        Plot.tip(rows, Plot.pointer({ x: "eta", y: "r", ...z.tip,
          title: (d) => `η = ${sig(d.eta)}${d.seen ? " (trained)" : ""}\nagent: class (${d.cls}), ${d.gates} gates\nK = ${d.r.toFixed(2)} × best` + (d.exact ? "" : `\nbest class: (${d.best})`) })),
      ],
    }));
    const exact = rows.filter((d) => d.exact).length, worst = Math.max(...rows.map((d) => d.r));
    $("noise-read").innerHTML = `At p = ${cur}${seenP(cur) ? "" : ", a rate it never trained on,"} the agent's code is the best one at <b>${exact} of ${rows.length}</b> noise levels.`
      + ` Below η ≈ ${sig(sw, 2)} the best code is another class, and the agent's is up to <b>${worst.toFixed(2)} times</b> worse.`
      + ` It uses class (${rows[0].cls}) everywhere.`;
  };
  el._chartDraw = draw;
  draw();
  let w = el.clientWidth;
  new ResizeObserver(() => { if (Math.abs(el.clientWidth - w) > 4) { w = el.clientWidth; draw(); } }).observe(el);
}

// ---------- Figure 10: train once or search every time ----------
chart($("plot-cost"), (width, z) => {
  const per = cost.anneal_total_evals / cost.eta.length;
  const pol = cost.policies.find((p) => p.tag === noise.main.model_tag);
  const N = Array.from({ length: 121 }, (_, i) => 10 ** (i / 20));
  const rows = N.flatMap((x) => [{ x, y: per * x, m: "annealing" }, { x, y: pol.training_evals + pol.per_noise_model * x, m: "network" }]);
  const cross = pol.training_evals / (per - pol.per_noise_model);
  return Plot.plot({
    width, ...frame(z, 290, { left: 52 }),
    x: logAxis("Noise models N", [1, 1e6]),
    y: logAxis("Total evaluations", [1e3, 1e10]),
    marks: [
      Plot.rectX([{}], { x1: 1, x2: cross, fill: "#FFF0DD", fillOpacity: 0.6 }),
      Plot.line(rows, { x: "x", y: "y", z: "m", stroke: (d) => d.m === "annealing" ? C.an : C.learn, strokeWidth: 2 * z.k }),
      Plot.text(["annealing is cheaper"], { x: Math.sqrt(cross), y: 3e3, textAnchor: "middle", fill: "#8A4B00", fontWeight: 600 }),
      Plot.ruleX([cost.eta.length], { stroke: "#B8C0CE", strokeDasharray: "4,3" }),
      Plot.text([`the ${cost.eta.length} tested`], { x: cost.eta.length, frameAnchor: "top", dx: 5 * z.k, dy: 6 * z.k, textAnchor: "start", fill: "#6B7488" }),
      Plot.dot([{ x: cross, y: per * cross }], { x: "x", y: "y", r: 5 * z.k, fill: C.ink }),
      Plot.text([{ x: cross, y: per * cross }], { x: "x", y: "y", text: () => `break-even ≈ ${n0(Math.round(cross / 1000) * 1000)} noise models`, dx: -10 * z.k, dy: -10 * z.k, textAnchor: "end", fill: C.ink, fontWeight: 600 }),
      Plot.tip(rows, Plot.pointer({ x: "x", y: "y", ...z.tip, title: (d) => `${d.m === "annealing" ? "annealing" : "one network"}: ${big(d.y)} evaluations for ${n0(d.x)} noise models` })),
    ],
  });
});

// ---------- Figure 11: cost against the number of qubits ----------
chart($("plot-past"), (width, z) => {
  const kinds = [["annealing", "evals", C.an, -0.14], ["rl", "first_hit", C.disc, 0], ["rl", "learned", C.learn, 0.14]];
  const name = { evals: "annealing", first_hit: "RL, first game at K = 0", learned: "RL, learned" };
  const pts = [], med = [];
  for (const [m, f, c, dx] of kinds) {
    for (const n of [5, 6, 7]) {
      const rs = scal.runs.filter((r) => r.method === m && r.n === n);
      rs.forEach((r, i) => pts.push({ x: n + dx + (i - (rs.length - 1) / 2) * 0.012, y: r[f], c,
        tip: `${name[f]}, n = ${n}, seed ${r.seed}: ${big(r[f])} evaluations\n${r.kind}, ${r.circuit.length} gates${m === "annealing" ? " after pruning" : ""}` }));
      const v = rs.map((r) => r[f]).sort((a, b) => a - b), mid = (v[(v.length - 1) >> 1] + v[v.length >> 1]) / 2;
      med.push({ x: n + dx, y: mid, c, f, n, tip: `${name[f]}, n = ${n}: median ${big(mid)}` });
    }
  }
  const at7 = med.filter((d) => d.n === 7);
  return Plot.plot({
    width, ...frame(z, 310, { left: 52, right: 120 }),
    x: linAxis("Qubits on a line", { domain: [4.7, 7.3], ticks: [5, 6, 7], tickFormat: (v) => v }),
    y: logAxis("Evaluations to a perfect code", [4e4, 6e6]),
    marks: [
      Plot.dot(pts, { x: "x", y: "y", r: 3 * z.k, fill: "c", fillOpacity: 0.5 }),
      Plot.line(med, { x: "x", y: "y", z: "f", stroke: "c", strokeWidth: 1.6 * z.k }),
      Plot.dot(med, { x: "x", y: "y", r: 5 * z.k, symbol: "square", fill: "c", stroke: C.ink, strokeWidth: 1 }),
      Plot.text(at7, { x: 7.3, y: "y", text: (d) => `${{ evals: "annealing", first_hit: "RL first hit", learned: "RL learned" }[d.f]} ${short(d.y)}`, dx: 8 * z.k, textAnchor: "start", fill: "c", fontWeight: 600, clip: false }),
      Plot.tip([...pts, ...med], Plot.pointer({ x: "x", y: "y", title: "tip", ...z.tip })),
    ],
  });
});

// ---------- Figure 12: what the searches found on 7 qubits ----------
{
  const r7 = scal.runs.filter((r) => r.n === 7);
  const picks = [
    { name: "RL, seed 1", r: r7.find((r) => r.method === "rl" && r.seed === 1) },
    { name: "Annealing, seed 3", r: r7.find((r) => r.method === "annealing" && r.seed === 3) },
    { name: "Annealing, 40-gate pass, seed 6", r: r7.find((r) => r.method === "annealing, T_max 40" && r.seed === 6),
      note: "<b>The 5-qubit code on qubits 1 to 5 plus a Bell pair on qubits 6 and 7</b> (XX and ZZ there): the two extra qubits are entangled with each other, not with the data." },
    { name: "Annealing, seed 9", r: r7.find((r) => r.method === "annealing" && r.seed === 9),
      note: "<b>A degenerate code</b> with 5 stabilizers of weight 2 (YY among qubits 1 to 3, ZZ on 4 and 5, ZZ on 6 and 7). Some errors have the same syndrome but do no harm." },
    { name: "Steane code (never found)", r: { generators: scal.steane_generators, weights: scal.steane_weights, kind: "Steane", distance: 3, spare_qubits: [], circuit: [] } },
  ];
  const wts = (w) => w.map((c, k) => (k && c ? `${c} of weight ${k}` : null)).filter(Boolean).join(", ");
  const box = $("found-pick");
  const buttons = picks.map((pk, i) => {
    const b = document.createElement("button");
    b.type = "button"; b.textContent = pk.name;
    b.addEventListener("click", () => show(i));
    box.append(b);
    return b;
  });
  function show(i) {
    buttons.forEach((b, k) => b.setAttribute("aria-pressed", k === i));
    const r = picks[i].r;
    drawGrid($("found-grid"), canonical(r.generators.map(fromStr)).map(toStr));
    const what = picks[i].note ?? (r.kind === "Steane" ? "The Steane code, for comparison: it uses all 7 qubits and no stabilizer is shorter than 4."
      : r.kind === "5-qubit code + spare qubits" ? `<b>The 5-qubit code plus ${r.spare_qubits.length} spare qubit${r.spare_qubits.length === 1 ? "" : "s"}</b> (qubit${r.spare_qubits.length === 1 ? "" : "s"} ${r.spare_qubits.join(" and ")}).`
      : "<b>Another degenerate code</b>: it has stabilizers of weight 2.");
    $("found-read").innerHTML = `${what} Distance ${r.distance}. Stabilizer weights: ${wts(r.weights)}.`;
    $("found-circ").innerHTML = r.circuit.length ? `Circuit (${r.circuit.length} gates): <b>${r.circuit.join(" · ")}</b>` : "";
  }
  show(0);
}
