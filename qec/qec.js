// The quantum-codes page: a code builder, a code viewer and six charts.
// Every number comes from data/*.json, written by RL_QEC_Codes/export_web.py.
import { Plot, COL, pow10 } from "../assets/plot.js";

const get = (f) => fetch(`data/${f}`).then((r) => r.json());
const $ = (id) => document.getElementById(id);
const [found, key, learn, vs, noise, cost, scal] = await Promise.all(
  ["found_code.json", "answer_key.json", "learning.json", "search_vs_rl.json",
   "noise_aware_long.json", "cost.json", "scaling.json"].map(get));
const C = { rand: "#8A93A6", an: COL.hist, disc: COL.model, learn: COL.prod, stuck: COL.red, ink: COL.exact };

// ---------- small helpers ----------
const n0 = (v) => Math.round(v).toLocaleString("en-US");
const big = (v) => (v >= 1e6 ? `${(v / 1e6).toFixed(2)} million` : n0(v));
const sig = (v, d = 3) => (v === 0 ? "0" : v.toPrecision(d));
const STYLE = { fontFamily: "Source Sans 3, sans-serif", fontSize: "13px", color: COL.exact, background: "transparent" };
const TIP = { fontSize: 12, fontFamily: STYLE.fontFamily };
function chart(el, make) {
  const draw = () => el.replaceChildren(make(Math.max(260, el.clientWidth)));
  draw();
  let w = el.clientWidth;
  new ResizeObserver(() => { if (Math.abs(el.clientWidth - w) > 4) { w = el.clientWidth; draw(); } }).observe(el);
}
const decades = ([a, b]) => { const t = []; for (let k = Math.ceil(Math.log10(a)); k <= Math.floor(Math.log10(b)); k++) t.push(10 ** k); return t; };
const logAxis = (label, domain) => ({ type: "log", label, domain, labelAnchor: "center", labelArrow: "none", tickFormat: pow10, ticks: decades(domain) });
const linAxis = (label, o = {}) => ({ label, labelAnchor: "center", labelArrow: "none", ...o });

// ---------- the bit rules (same as paulis.py and kl.py) ----------
// A Pauli string on n qubits is 2n bits: x bits, then z bits. A code is an array of n - 1 such rows.
const fromStr = (s) => { const n = s.length, r = new Uint8Array(2 * n); [...s].forEach((c, i) => { r[i] = +"XY".includes(c); r[n + i] = +"ZY".includes(c); }); return r; };
const toStr = (r) => { const n = r.length / 2; let s = ""; for (let i = 0; i < n; i++) s += "IXZY"[r[i] + 2 * r[n + i]]; return s; };
function startCode(n) {                              // Z on qubits 2..n: qubit 1 holds the data
  return Array.from({ length: n - 1 }, (_, k) => { const r = new Uint8Array(2 * n); r[n + k + 1] = 1; return r; });
}
function applyGate(M, g) {                           // g = { kind, a, b } with 0-based qubits
  const n = M[0].length / 2;
  return M.map((r0) => {
    const r = r0.slice();
    if (g.kind === "H") { const t = r[g.a]; r[g.a] = r[n + g.a]; r[n + g.a] = t; }
    else if (g.kind === "S") r[n + g.a] ^= r[g.a];
    else { r[g.b] ^= r[g.a]; r[n + g.a] ^= r[n + g.b]; }      // CNOT a -> b
    return r;
  });
}
function canonical(M0) {                             // reduced row echelon form over GF(2)
  const M = M0.map((r) => r.slice()), cols = M[0].length;
  let next = 0;
  for (let c = 0; c < cols && next < M.length; c++) {
    const p = M.findIndex((r, i) => i >= next && r[c]);
    if (p < 0) continue;
    [M[next], M[p]] = [M[p], M[next]];
    for (let i = 0; i < M.length; i++) if (i !== next && M[i][c]) for (let k = 0; k < cols; k++) M[i][k] ^= M[next][k];
    next++;
  }
  return M;
}
const symp = (a, b) => { const n = a.length / 2; let s = 0; for (let i = 0; i < n; i++) s ^= (a[i] & b[n + i]) ^ (a[n + i] & b[i]); return s; };
function inGroup(Cc, d) {                            // Cc canonical: clear each pivot bit
  const r = d.slice();
  for (const row of Cc) { const piv = row.indexOf(1); if (r[piv]) for (let k = 0; k < r.length; k++) r[k] ^= row[k]; }
  return r.every((v) => v === 0);
}
function errorPairs(n, p, eta) {                     // products E_a E_b and weights w_a w_b, a < b
  const px = p / (2 * (1 + eta)), pz = p * eta / (1 + eta);
  const E = [{ e: new Uint8Array(2 * n), w: 1 }];
  for (let q = 0; q < n; q++) for (const [L, w] of [["X", px], ["Y", px], ["Z", pz]]) {
    const e = new Uint8Array(2 * n); e[q] = +"XY".includes(L); e[n + q] = +"ZY".includes(L); E.push({ e, w });
  }
  const out = [];
  for (let a = 0; a < E.length; a++) for (let b = a + 1; b < E.length; b++)
    out.push({ d: E[a].e.map((v, k) => v ^ E[b].e[k]), w: E[a].w * E[b].w });
  return out;
}
function score(M, pairs) {
  const Cc = canonical(M);
  let K = 0, bad = 0;
  for (const { d, w } of pairs) if (Cc.every((row) => !symp(row, d)) && !inGroup(Cc, d)) { K += w; bad++; }
  return { K, bad };
}

// a code drawn as a grid of letters
function drawGrid(el, rows) {
  const n = rows[0].length;
  el.style.gridTemplateColumns = `repeat(${n}, max-content)`;
  const cells = [];
  for (let q = 1; q <= n; q++) { const d = document.createElement("div"); d.className = "q"; d.textContent = q; cells.push(d); }
  for (const s of rows) for (const c of s) { const d = document.createElement("div"); d.className = `cell ${c}`; d.textContent = c; cells.push(d); }
  el.replaceChildren(...cells);
  el.setAttribute("aria-label", `Stabilizers: ${rows.join(", ")}.`);
}
const label = (g) => g.kind === "CNOT" ? `CNOT${g.a + 1}${g.b + 1}` : `${g.kind}${g.a + 1}`;

// ---------- Figure 1: build a code ----------
{
  const n = 5, pairs = errorPairs(n, 0.05, 0.5), K0 = score(startCode(n), pairs).K;
  const agent = found.circuit.map((g) => g.gate === "CNOT" ? { kind: "CNOT", a: g.control - 1, b: g.target - 1 } : { kind: g.gate, a: g.qubits[0] - 1 });
  const selG = $("b-gate"), sel1 = $("b-q1"), sel2 = $("b-q2");
  for (const s of [sel1, sel2]) s.replaceChildren(...[1, 2, 3, 4, 5].map((q) => new Option(q, q - 1)));
  sel2.value = 1;
  let seq = [], timer = null;
  const syncSel = () => {
    const cnot = selG.value === "CNOT";
    $("b-q2-wrap").hidden = !cnot;
    $("b-q1-name").textContent = cnot ? "control" : "on qubit";
    if (cnot && sel1.value === sel2.value) sel2.value = (+sel1.value + 1) % n;
  };
  const show = () => {
    let M = startCode(n);
    for (const g of seq) M = applyGate(M, g);
    const Cc = canonical(M), { K, bad } = score(M, pairs);
    drawGrid($("b-grid"), Cc.map(toStr));
    $("b-meter").style.width = `${(100 * K / K0).toFixed(1)}%`;
    $("b-read").innerHTML = K === 0
      ? `<b>K = 0: a perfect code.</b> Every single-qubit error now has its own syndrome or does no harm, after ${seq.length} gates.`
      : `<b>K = ${sig(K)}</b> (${(100 * K / K0).toFixed(1)} % of the start), from ${bad} bad error pair${bad === 1 ? "" : "s"}.`;
    $("b-circ").innerHTML = seq.length ? `Circuit: <b>${seq.map(label).join(" · ")}</b>` : "Circuit: no gates yet.";
    $("b-undo").disabled = !seq.length;
  };
  const stop = () => { clearInterval(timer); timer = null; $("b-agent").textContent = "Play the agent's circuit"; };
  selG.addEventListener("change", syncSel);
  sel1.addEventListener("change", syncSel);
  sel2.addEventListener("change", () => { if (sel1.value === sel2.value) sel1.value = (+sel2.value + n - 1) % n; });
  $("b-apply").addEventListener("click", () => {
    stop();
    seq.push(selG.value === "CNOT" ? { kind: "CNOT", a: +sel1.value, b: +sel2.value } : { kind: selG.value, a: +sel1.value });
    show();
  });
  $("b-undo").addEventListener("click", () => { stop(); seq.pop(); show(); });
  $("b-reset").addEventListener("click", () => { stop(); seq = []; show(); });
  $("b-agent").addEventListener("click", () => {
    if (timer) return stop();
    seq = [];
    show();
    $("b-agent").textContent = "Pause";
    timer = setInterval(() => {
      if (seq.length >= agent.length) return stop();
      seq.push(agent[seq.length]);
      show();
      if (seq.length >= agent.length) stop();
    }, 700);
  });
  syncSel();
  show();
}

// ---------- Figure 2: the answer key, shortest encoder per code ----------
chart($("plot-key"), (width) => {
  const b = key.by_n["5"], all = b.encoder_length, perf = b.perfect_encoder_length;
  const rows = all.gates.map((g, i) => ({ g, all: all.counts[i], perf: perf.counts[i] }));
  return Plot.plot({
    width, height: 280, style: STYLE, marginLeft: 52, marginBottom: 42,
    x: linAxis("Fewest gates that build the code", { padding: 0.15 }),
    y: logAxis("Codes", [0.6, 5e5]),
    marks: [
      Plot.barY(rows, { x: "g", y1: 0.6, y2: (d) => Math.max(d.all, 0.6), fill: C.rand, fillOpacity: 0.55 }),
      Plot.barY(rows.filter((d) => d.perf), { x: "g", y1: 0.6, y2: "perf", fill: C.stuck, inset: 6 }),
      Plot.tip(rows, Plot.pointerX({ x: "g", y: "all", ...TIP,
        title: (d) => `${d.g} gates: ${n0(d.all)} codes` + (d.perf ? `, ${n0(d.perf)} of them perfect` : "") })),
    ],
  });
});

// ---------- Figure 3: learning curves at n = 5 ----------
chart($("plot-learn"), (width) => {
  const panel = learn.panels.find((p) => p.id === "n5_c");
  const color = (r) => r.variant.includes("bonus") ? C.learn : r.variant.includes("log") ? C.disc : r.variant === "B" ? C.an : C.stuck;
  const rows = panel.runs.flatMap((r) => r.episodes.map((e, i) => ({ x: e, y: r.success_rate[i], run: `${r.label}, seed ${r.seed}`, c: color(r) })));
  return Plot.plot({
    width, height: 280, style: STYLE, marginLeft: 58, marginBottom: 42,
    x: linAxis("Training games", { domain: [0, 1.2e6], tickFormat: (v) => (v === 0 ? "0" : v >= 1e6 ? `${v / 1e6} M` : `${v / 1e3}k`) }),
    y: linAxis("Games ending at K = 0", { domain: [0, 1], grid: true, tickFormat: (v) => `${Math.round(100 * v)} %` }),
    marks: [
      Plot.line(rows, { x: "x", y: "y", z: "run", stroke: "c", strokeWidth: 1.6, clip: true }),
      Plot.tip(rows.filter((d) => d.x <= 1.2e6), Plot.pointer({ x: "x", y: "y", ...TIP, title: (d) => `${d.run}: ${Math.round(100 * d.y)} % after ${n0(d.x)} games` })),
    ],
  });
});

// ---------- Figure 4: RL against search, n = 5 ----------
chart($("plot-vs"), (width) => {
  const b = vs.by_n["5"], pick = { random: C.rand, annealing: C.an, rl_discovery: C.disc, rl_learned_A_bonus1: C.learn };
  const curves = b.curves.filter((c) => c.id in pick);
  const rows = curves.flatMap((c) => b.evals_grid.map((x, i) => ({ x, y: c.fraction_found[i], id: c.id, name: c.label, med: c.median_evals, c: pick[c.id] })));
  return Plot.plot({
    width, height: 300, style: STYLE, marginLeft: 58, marginBottom: 42,
    x: logAxis("Evaluations (gates applied, training included)", [1e3, 1e7]),
    y: linAxis("Seeds that found it", { domain: [0, 1], grid: true, tickFormat: (v) => `${Math.round(100 * v)} %` }),
    marks: [
      Plot.line(rows.filter((d) => !d.id.startsWith("rl_learned")), { x: "x", y: "y", z: "id", stroke: "c", strokeWidth: 1.8, curve: "step-after" }),
      Plot.line(rows.filter((d) => d.id.startsWith("rl_learned")), { x: "x", y: "y", stroke: C.learn, strokeWidth: 1.8, curve: "step-after", strokeDasharray: "6,4" }),
      Plot.tip(rows, Plot.pointer({ x: "x", y: "y", ...TIP,
        title: (d) => `${d.name}\n${Math.round(100 * d.y)} % of seeds by ${n0(d.x)} evaluations\nmedian ${n0(d.med)}` })),
    ],
  });
});

// ---------- Figure 5: the noise-aware agent ----------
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
    buttons.forEach((b, i) => b.setAttribute("aria-pressed", P[i] === cur));
    const rows = rowsFor(cur), sw = noise.switch_eta[cur];
    el.replaceChildren(Plot.plot({
      width: Math.max(260, el.clientWidth), height: 280, style: STYLE, marginLeft: 52, marginBottom: 42,
      x: logAxis("Noise bias η (Z-heavy to the right)", [8e-4, 1.3e4]),
      y: linAxis("K of the agent's code / best K", { domain: [0.9, 2.05], grid: true }),
      marks: [
        Plot.ruleY([1], { stroke: "#B8C0CE" }),
        Plot.ruleX([sw], { stroke: C.ink, strokeDasharray: "4,3" }),
        Plot.text([`switch at η ≈ ${sig(sw, 2)}`], { x: sw, frameAnchor: "top", dx: 6, dy: 4, textAnchor: "start", fill: C.ink }),
        Plot.dot(rows, { x: "eta", y: "r", r: 4.5, stroke: C.disc, strokeWidth: 1.5, fill: (d) => d.seen ? C.disc : "white" }),
        Plot.tip(rows, Plot.pointer({ x: "eta", y: "r", ...TIP,
          title: (d) => `η = ${sig(d.eta)}${d.seen ? " (trained)" : ""}\nagent: class (${d.cls}), ${d.gates} gates\nK = ${d.r.toFixed(2)} × best` + (d.exact ? "" : `\nbest class: (${d.best})`) })),
      ],
    }));
    const exact = rows.filter((d) => d.exact).length, worst = Math.max(...rows.map((d) => d.r));
    $("noise-read").innerHTML = `At p = ${cur}${seenP(cur) ? "" : ", a rate it never trained on,"} the agent's code is the best one at <b>${exact} of ${rows.length}</b> noise levels.`
      + ` Below η ≈ ${sig(sw, 2)} the best code is another class, and the agent's is up to <b>${worst.toFixed(2)} times</b> worse.`
      + ` It uses class (${rows[0].cls}) everywhere.`;
  };
  draw();
  let w = el.clientWidth;
  new ResizeObserver(() => { if (Math.abs(el.clientWidth - w) > 4) { w = el.clientWidth; draw(); } }).observe(el);
}

// ---------- Figure 6: train once or search every time ----------
chart($("plot-cost"), (width) => {
  const per = cost.anneal_total_evals / cost.eta.length;
  const pol = cost.policies.find((p) => p.tag === noise.main.model_tag);
  const N = Array.from({ length: 121 }, (_, i) => 10 ** (i / 20));
  const rows = N.flatMap((x) => [{ x, y: per * x, m: "annealing" }, { x, y: pol.training_evals + pol.per_noise_model * x, m: "network" }]);
  const cross = pol.training_evals / (per - pol.per_noise_model);
  return Plot.plot({
    width, height: 280, style: STYLE, marginLeft: 52, marginBottom: 42,
    x: logAxis("Noise models N", [1, 1e6]),
    y: logAxis("Total evaluations", [1e3, 1e10]),
    marks: [
      Plot.line(rows, { x: "x", y: "y", z: "m", stroke: (d) => d.m === "annealing" ? C.an : C.learn, strokeWidth: 2 }),
      Plot.ruleX([cost.eta.length], { stroke: "#B8C0CE", strokeDasharray: "4,3" }),
      Plot.text([`the ${cost.eta.length} tested`], { x: cost.eta.length, frameAnchor: "bottom", dx: 5, dy: -6, textAnchor: "start", fill: "#6B7488" }),
      Plot.dot([{ x: cross, y: per * cross }], { x: "x", y: "y", r: 5, fill: C.ink }),
      Plot.text([{ x: cross, y: per * cross }], { x: "x", y: "y", text: () => `break-even ≈ ${n0(Math.round(cross / 1000) * 1000)}`, dx: -8, dy: -10, textAnchor: "end", fill: C.ink }),
      Plot.tip(rows, Plot.pointer({ x: "x", y: "y", ...TIP, title: (d) => `${d.m === "annealing" ? "annealing" : "one network"}: ${big(d.y)} evaluations for ${n0(d.x)} noise models` })),
    ],
  });
});

// ---------- Figure 7: cost against the number of qubits ----------
chart($("plot-past"), (width) => {
  const kinds = [["annealing", "evals", C.an, -0.14], ["rl", "first_hit", C.disc, 0], ["rl", "learned", C.learn, 0.14]];
  const name = { evals: "annealing", first_hit: "RL, first game at K = 0", learned: "RL, learned" };
  const pts = [], med = [];
  for (const [m, f, c, dx] of kinds) {
    for (const n of [5, 6, 7]) {
      const rs = scal.runs.filter((r) => r.method === m && r.n === n);
      rs.forEach((r, i) => pts.push({ x: n + dx + (i - (rs.length - 1) / 2) * 0.012, y: r[f], c,
        tip: `${name[f]}, n = ${n}, seed ${r.seed}: ${big(r[f])} evaluations\n${r.kind}, ${r.circuit.length} gates${m === "annealing" ? " after pruning" : ""}` }));
      const v = rs.map((r) => r[f]).sort((a, b) => a - b), mid = (v[(v.length - 1) >> 1] + v[v.length >> 1]) / 2;
      med.push({ x: n + dx, y: mid, c, f, tip: `${name[f]}, n = ${n}: median ${big(mid)}` });
    }
  }
  return Plot.plot({
    width, height: 300, style: STYLE, marginLeft: 52, marginBottom: 42,
    x: linAxis("Qubits on a line", { domain: [4.7, 7.3], ticks: [5, 6, 7], tickFormat: (v) => v }),
    y: logAxis("Evaluations to a perfect code", [4e4, 6e6]),
    marks: [
      Plot.dot(pts, { x: "x", y: "y", r: 3, fill: "c", fillOpacity: 0.5 }),
      Plot.line(med, { x: "x", y: "y", z: "f", stroke: "c", strokeWidth: 1.6 }),
      Plot.dot(med, { x: "x", y: "y", r: 5, symbol: "square", fill: "c", stroke: C.ink, strokeWidth: 1 }),
      Plot.tip([...pts, ...med], Plot.pointer({ x: "x", y: "y", title: "tip", ...TIP })),
    ],
  });
});

// ---------- Figure 8: what the searches found on 7 qubits ----------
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
