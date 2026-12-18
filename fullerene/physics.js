// The C₆₀ page, physics part: why cages close (Figure 2), Euler's 12 pentagons (Figure 3), the
// tight-binding model running live (Figure 4), and the vibrations against experiment (Figure 5).
// Structures and modes come from data/*.json (Fullerene_GA/export_web.py); every energy on
// Figures 2 and 4 is computed in the browser by js/tb.js, the same model as carbon_tb.py.
import { mountViewer } from "./js/c60_viewer.js";
import { solve, groupLevels, orbitalOnAtoms } from "./js/tb.js";
import { Plot, C, get, $, reduced, chart, linAxis, frame, fx, plural, rings, degrees, choices, whenNear, mean } from "./js/common.js";

const [iso, lev, vib, ref, ga] = await Promise.all(
  ["model_isomers.json", "model_levels.json", "model_vibrations.json", "c60_ref.json", "ga_history.json"].map(get));
const S = Object.fromEntries(iso.structures.map((s) => [s.name, s]));
const E60 = ref.energy_eV_per_atom;
const GRAPHITE = -7.2563;   // eV per atom, one flat graphite sheet in this model (Fullerene_GA RESULTS.md, Step 1)
const ensure = (s) => (s._tb ??= solve(s.coords_angstrom));   // one diagonalization per structure, kept

// ---------- the perfect cage, from the model's two bond lengths ----------
// Icosahedron vertices (0, ±1, ±φ) and cyclic; each of its 30 edges carries two atoms, a
// fraction t from either end. Pentagon edges are then t·e and the bonds between hexagons (1 − 2t)·e.
function idealC60(a, b) {
  const phi = (1 + Math.sqrt(5)) / 2, V = [];
  for (const s1 of [1, -1]) for (const s2 of [1, -1]) V.push([0, s1, s2 * phi], [s1, s2 * phi, 0], [s2 * phi, 0, s1]);
  const t = a / (b + 2 * a), sc = (b + 2 * a) / 2, coords = [], owner = [];
  V.forEach((vi, i) => V.forEach((vj, j) => {
    if (i !== j && Math.abs(Math.hypot(vi[0] - vj[0], vi[1] - vj[1], vi[2] - vj[2]) - 2) < 1e-9) {
      coords.push(vi.map((x, q) => sc * (x + t * (vj[q] - x)))); owner.push(i);
    }
  }));
  const bonds = [];
  for (let i = 0; i < 60; i++) for (let j = i + 1; j < 60; j++) {
    if (Math.hypot(...coords[i].map((x, q) => x - coords[j][q])) < 1.8) bonds.push([i, j]);
  }
  const pentagons = V.map((v, i) => {
    const ids = owner.map((o, k) => (o === i ? k : -1)).filter((k) => k >= 0);
    const c = [0, 1, 2].map((q) => mean(ids.map((k) => coords[k][q])));
    const u = coords[ids[0]].map((x, q) => x - c[q]), n = v, w = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
    const ang = (k) => { const d = coords[k].map((x, q) => x - c[q]); return Math.atan2(d[0] * w[0] + d[1] * w[1] + d[2] * w[2], d[0] * u[0] + d[1] * u[1] + d[2] * u[2]); };
    return ids.sort((p, q) => ang(p) - ang(q));
  });
  return { coords_angstrom: coords, bonds, pentagons };
}
const BL = ref.bond_lengths_angstrom;
const CAGE = idealC60(BL.pentagon_edge, BL.hexagon_hexagon_edge);

// ---------- Figure 2: why cages close ----------
// atoms colored by their own share of the binding energy: blue = more bound than in C₆₀
const STOPS = [[-7.5, [31, 78, 140]], [E60, [154, 163, 181]], [-5.5, [232, 116, 59]], [-4.5, [178, 24, 43]]];
const heat = (e) => {
  if (e <= STOPS[0][0]) return STOPS[0][1];
  for (let k = 1; k < STOPS.length; k++) {
    const [e1, c1] = STOPS[k];
    if (e <= e1) { const [e0, c0] = STOPS[k - 1], f = (e - e0) / (e1 - e0); return c0.map((v, q) => Math.round(v + f * (c1[q] - v))); }
  }
  return STOPS.at(-1)[1];
};
const rgb = (c) => `rgb(${c.join(",")})`;
{
  const items = [
    { s: S["C60 GA seed 2"], label: "Open sheet (GA seed 2)" },
    { s: S["C60 best anneal"], label: "Open bowl (best anneal)" },
    { s: S["C60 Ih"], label: "C₆₀" },
    { s: S["C60 best random"], label: "Best random relaxation" },
    { s: S["C20 bowl"], label: "C₂₀ bowl" },
    { s: S["C20 cage"], label: "C₂₀ cage" },
  ];
  const lo = STOPS[0][0], hi = STOPS.at(-1)[0];
  $("ed-scale").style.background = `linear-gradient(to right, ${STOPS.map(([e, c]) => `${rgb(c)} ${(100 * (e - lo)) / (hi - lo)}%`).join(", ")})`;
  let cur = 0, viewer = null;
  const mark = choices($("ed-pick"), items.map((it) => it.label), (k) => show(k));
  const groups = (it) => {
    const q = ensure(it.s), d = degrees(it.s.coords_angstrom.length, it.s.bonds), by = {};
    d.forEach((n, i) => (by[n] ??= []).push(q.perAtom[i]));
    return { q, d, by };
  };
  const ORDER = [3, 2, 1, 4], rowName = (n) => (n === 1 ? "1 bond" : `${n} bonds`);
  const drawStrip = (width, z) => {
    const it = items[cur], { q, d, by } = groups(it);
    const rowsUsed = ORDER.filter((n) => by[n]), pos = (n) => rowsUsed.length - 1 - rowsUsed.indexOf(n);
    const jit = (i) => (((i * 0.6180339887) % 1) - 0.5) * 0.5;      // fixed spread, so the dots do not hide each other
    const rows = Array.from(q.perAtom, (e, i) => ({ e: Math.min(Math.max(e, -7.6), -1.1), y: pos(d[i]) + jit(i), fill: rgb(heat(e)) }));
    const means = rowsUsed.map((n) => ({ y: pos(n), e: mean(by[n]) }));
    return Plot.plot({
      width, ...frame(z, 70 + 58 * rowsUsed.length, { left: 62, top: 26 }),
      x: linAxis("Binding energy of one atom (eV)", { domain: [-7.6, -1.1], ticks: [-7, -6, -5, -4, -3, -2], tickFormat: (v) => fx(v, 0) }),
      y: { label: null, domain: [-0.6, rowsUsed.length - 0.4], ticks: rowsUsed.map(pos), tickFormat: (v) => rowName(rowsUsed[rowsUsed.length - 1 - v]), tickSize: 0 },
      marks: [
        Plot.ruleX([GRAPHITE], { stroke: C.ms, strokeDasharray: "4,3" }),
        Plot.ruleX([E60], { stroke: C.target, strokeDasharray: "4,3" }),
        Plot.text(["graphite"], { x: GRAPHITE, frameAnchor: "top", dy: -14 * z.k, dx: -4 * z.k, textAnchor: "end", fill: C.ms }),
        Plot.text(["C₆₀"], { x: E60, frameAnchor: "top", dy: -14 * z.k, dx: 4 * z.k, textAnchor: "start", fill: C.target }),
        Plot.dot(rows, { x: "e", y: "y", r: 3.6 * z.k, fill: "fill", stroke: "#fff", strokeWidth: 0.6 }),
        Plot.ruleX(means, { x: "e", y1: (m) => m.y - 0.36, y2: (m) => m.y + 0.36, stroke: C.ink, strokeWidth: 2 * z.k }),
        Plot.text(means, { x: "e", y: (m) => m.y - 0.36, text: (m) => `mean ${fx(m.e, 2)}`, dy: 9 * z.k, dx: 4 * z.k, textAnchor: "start", fill: C.ink, fontWeight: 600 }),
      ],
    });
  };
  function show(k) {
    cur = k;
    const it = items[k], { q, by } = groups(it);
    const frameData = { ...it.s, colors: Array.from(q.perAtom, heat) };
    if (!viewer) viewer = mountViewer($("ed-view"), [frameData], { autoRotate: false });
    else viewer.setFrames([frameData]);
    mark(k);
    $("plot-edges")._chartDraw?.();
    const N = it.s.coords_angstrom.length, three = by[3] ?? [], edge = [...(by[2] ?? []), ...(by[1] ?? [])];
    const vs = N === 60 ? `, ${(q.binding - E60).toFixed(3)} above C₆₀` : "";
    let t = `<b>${it.label}</b>: ${fx(q.binding)} eV per atom${vs}. `;
    if (!edge.length) t += `Every atom has three bonds and none is on an edge. They average ${fx(mean(three))} eV, ${(mean(three) - GRAPHITE).toFixed(3)} eV less bound than in a flat graphite sheet: the cost of bending.`;
    else if (three.length) t += `The ${plural(three.length, "atom")} with three bonds average ${fx(mean(three))} eV; the ${plural(edge.length, "atom")} with fewer bonds average ${fx(mean(edge))} eV, ${(mean(edge) - mean(three)).toFixed(2)} eV less bound.`;
    else t += `No atom has three bonds; they average ${fx(mean(edge))} eV.`;
    $("ed-read").innerHTML = t;
  }
  whenNear($("fig-edges"), () => { chart($("plot-edges"), drawStrip); show(0); });
}

// ---------- Figure 3: Euler's 12 pentagons ----------
{
  const gaFrame = (m) => ga.frames.find((f) => f.mating === m);
  const items = [
    { s: S["C20 cage"], label: "C₂₀ cage" },
    { s: S["C60 Ih"], label: "C₆₀" },
    { s: S["C60 Stone-Wales"], label: "C₆₀ with a Stone–Wales defect" },
    { s: gaFrame(496), label: "GA, mating 496: heptagons" },
    { s: S["C60 GA seed 3"], label: "GA seed 3: touching pentagons" },
    { s: S["C60 GA seed 2"], label: "Open sheet (GA seed 2)" },
  ];
  for (const it of items) {
    const N = it.s.coords_angstrom.length, R = rings(N, it.s.bonds);
    it.n = { 5: R[5].length, 6: R[6].length, 7: R[7].length };
    it.heptagons = R[7];
    it.low = degrees(N, it.s.bonds).filter((d) => d < 3).length;
    const rc = it.s.ring_counts;
    if (rc && (rc["5"] !== it.n[5] || rc["6"] !== it.n[6] || rc["7"] !== it.n[7])) console.warn("ring counts differ from the data file", it.label, rc, it.n);
  }
  let viewer = null;
  const mark = choices($("eu-pick"), items.map((it) => it.label), (k) => show(k));
  const ok = (good, v) => `<b class="${good ? "ok" : "bad"}">${String(v).replace("-", "−")}</b>`;
  function show(k) {
    const it = items[k], N = it.s.coords_angstrom.length, E = it.s.bonds.length, F = it.n[5] + it.n[6] + it.n[7];
    const f = { coords_angstrom: it.s.coords_angstrom, bonds: it.s.bonds, pentagons: it.s.pentagons, heptagons: it.heptagons };
    if (!viewer) viewer = mountViewer($("eu-view"), [f], { autoRotate: !reduced });
    else viewer.setFrames([f]);
    mark(k);
    const chi = N - E + F, sum = it.n[5] - it.n[7];
    $("eu-tally").innerHTML =
      `<div><span class="t-lab">Euler</span>V − E + F = ${N} − ${E} + ${F} = ${ok(chi === 2, chi)}</div>`
      + `<div><span class="t-lab">Rings</span>pentagons − heptagons = ${it.n[5]} − ${it.n[7]} = ${ok(sum === 12, sum)}</div>`;
    const rings3 = `${plural(it.n[5], "pentagon")}, ${plural(it.n[6], "hexagon")} and ${plural(it.n[7], "heptagon")}`;
    $("eu-read").innerHTML = it.low
      ? `${rings3}. But ${plural(it.low, "atom")} ${it.low === 1 ? "has" : "have"} fewer than three bonds, so the surface has an edge: it is not closed, and nothing forces the count to 12.`
      : `${rings3}, and every atom has three bonds: a closed cage. ` + (it.n[7] ? `Each heptagon is paid for by one extra pentagon: ${it.n[5]} − ${it.n[7]} = 12.` : it.n[6] === 0 ? "No hexagons at all: the smallest cage there can be." : "Exactly 12 pentagons, wherever they sit.");
  }
  whenNear($("fig-euler"), () => show(0));
}

// ---------- Figure 4: the tight-binding model, live ----------
{
  const svg = $("tb-levels"), NS = "http://www.w3.org/2000/svg";
  const labelsRef = lev.levels;                        // Ih labels, from the Python run
  const viewer = mountViewer($("tb-view"), [{ ...CAGE, pentagons: [] }], { autoRotate: !reduced });
  let scale = 1, all = false, sel = lev.homo, q = null, groupsNow = null, ms = 0;
  const el = (tag, attrs, parent) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); parent?.append(e); return e; };
  const irrep = (parent, label, x, y, anchor) => {
    const t = el("text", { x, y, "text-anchor": anchor, "font-size": 11.5, fill: "#4F596C" }, parent);
    t.append(label[0]);
    const sub = el("tspan", { dy: 3, "font-size": 8.5 }, t); sub.textContent = label.slice(1);
  };
  const coordsAt = (f) => CAGE.coords_angstrom.map((p) => p.map((v) => v * f));

  function compute() {
    const t0 = performance.now();
    q = solve(coordsAt(scale));
    ms = performance.now() - t0;
    groupsNow = groupLevels(q.levels, 1e-4);           // the cage is exactly symmetric, so degenerate levels agree to ~1e-10 eV
    // symmetry labels from the Python run, only for the relaxed cage: once the bonds change,
    // levels can cross and labels by position could be wrong
    const same = Math.abs(scale - 1) < 1e-9 && groupsNow.length === labelsRef.length && groupsNow.every((g, i) => g.deg === labelsRef[i].deg);
    groupsNow.forEach((g, i) => (g.label = same ? labelsRef[i].label : null));
  }

  function drawLevels() {
    svg.replaceChildren();
    const W = 250, H = 400, top = 14, bot = 386, homo = groupsNow.findIndex((g) => g.first + g.deg >= q.nocc);
    const lo = all ? -24 : -2.8, hi = all ? 18 : 8.3, Y = (e) => bot - ((e - lo) / (hi - lo)) * (bot - top);
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    const g0 = el("g", { "font-family": "'Source Sans 3', sans-serif" }, svg);
    el("line", { x1: 30, y1: top, x2: 30, y2: bot, stroke: "#4F596C" }, g0);
    const step = all ? 5 : 2;
    for (let e = Math.ceil(lo / step) * step; e <= hi; e += step) {
      el("line", { x1: 26, y1: Y(e), x2: 30, y2: Y(e), stroke: "#4F596C" }, g0);
      el("text", { x: 23, y: Y(e) + 4, "text-anchor": "end", "font-size": 11, fill: "#4F596C" }, g0).textContent = fx(e, 0);
    }
    const yl = el("text", { x: 10, y: (top + bot) / 2, "font-size": 11, fill: "#4F596C", "text-anchor": "middle", transform: `rotate(-90 10 ${(top + bot) / 2})` }, g0);
    yl.textContent = "Energy (eV)";
    const cx = 118, w = 12, gap = 3;
    let lastY = -99, shifted = false;
    groupsNow.forEach((g, i) => {
      if (g.e < lo || g.e > hi) return;
      const y = Y(g.e), occ = g.first < q.nocc, tot = g.deg * w + (g.deg - 1) * gap, x0 = cx - tot / 2;
      const grp = el("g", { class: "lv" + (i === sel ? " on" : ""), tabindex: 0, role: "button",
        "aria-label": `${g.label ?? "level"}, ${g.deg}-fold, ${fx(g.e, 2)} eV, ${occ ? "filled" : "empty"}`, "aria-pressed": i === sel }, g0);
      el("rect", { x: 34, y: y - 4.5, width: W - 40, height: 9, fill: "transparent" }, grp);
      if (i === sel) el("rect", { x: x0 - 4, y: y - 5.5, width: tot + 8, height: 11, rx: 2, fill: "#E9E3FB", stroke: C.excited, "stroke-width": 1.5 }, grp);
      for (let m = 0; m < g.deg; m++) {
        el("rect", { x: x0 + m * (w + gap), y: y - (all ? 1.2 : 2), width: w, height: all ? 2.4 : 4, rx: 1,
          fill: occ ? "#1C2230" : "#fff", stroke: "#1C2230", "stroke-width": occ ? 0 : 1.1 }, grp);
      }
      if (g.label && (!all || i === homo || i === homo + 1)) {
        shifted = Math.abs(y - lastY) < 12 && !shifted;      // two labels too close: move this one further left
        irrep(grp, g.label, x0 - 7 - (shifted ? 32 : 0), y + 4, "end");
        lastY = y;
      }
      grp.addEventListener("click", () => pick(i));
      grp.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(i); } });
    });
    // the gap
    const yH = Y(groupsNow[homo].e), yL = Y(groupsNow[homo + 1].e), xg = 172;
    el("line", { x1: xg, y1: yL + 3, x2: xg, y2: yH - 3, stroke: C.target, "stroke-width": 1.4 }, g0);
    el("line", { x1: xg - 4, y1: yL, x2: xg + 4, y2: yL, stroke: C.target, "stroke-width": 1.4 }, g0);
    el("line", { x1: xg - 4, y1: yH, x2: xg + 4, y2: yH, stroke: C.target, "stroke-width": 1.4 }, g0);
    const gt = el("text", { x: xg + 8, y: (yH + yL) / 2 - 2, "font-size": 12, fill: C.target, "font-weight": 600 }, g0);
    gt.textContent = "gap";
    el("text", { x: xg + 8, y: (yH + yL) / 2 + 12, "font-size": 12, fill: C.target, "font-weight": 600 }, g0).textContent = `${(groupsNow[homo + 1].e - groupsNow[homo].e).toFixed(3)} eV`;
    el("text", { x: xg + 8, y: yH + 15, "font-size": 11, fill: "#4F596C" }, g0).textContent = "highest filled";
    el("text", { x: xg + 8, y: yL - 6, "font-size": 11, fill: "#4F596C" }, g0).textContent = "lowest empty";
  }

  function drawOrbital() {
    const g = groupsNow[sel], o = orbitalOnAtoms(coordsAt(scale), q.vectors, g.first);
    const pi = o.pi > 0.5, c = pi ? o.pr : o.s, big = Math.max(...Array.from(c, Math.abs)) || 1;
    viewer.setLook({ colors: Array.from(c, (v) => (v >= 0 ? C.tb : C.xtb)), sizes: Array.from(c, (v) => 0.2 + 1.05 * Math.abs(v) / big) });
    const occ = g.first < q.nocc, homo = groupsNow.findIndex((x) => x.first + x.deg >= q.nocc);
    const role = sel === homo ? ", the highest filled level" : sel === homo + 1 ? ", the lowest empty level" : occ ? ", filled" : ", empty";
    const name = g.label ? `<b>${g.label[0]}<sub>${g.label.slice(1)}</sub></b>` : "<b>This level</b>";
    $("tb-orb").innerHTML = `${name}: ${g.deg === 1 ? "one orbital" : `${g.deg} orbitals with the same energy`}${role}. `
      + (g.deg > 1 ? `Shown: one of them. ` : "")
      + (pi ? `${Math.round(100 * o.pi)} % of it is the p orbital that points out of the cage (a π orbital), drawn here.` : `It is ${Math.round(100 * o.pi)} % π, so its s part is drawn: a bond orbital (σ) in the cage's surface.`);
  }

  function readout() {
    const f = scale, base = curve.find((p) => p.f === 1);
    $("tb-sv").textContent = `× ${f.toFixed(3)}`;
    let t = `Bonds ${(BL.pentagon_edge * f).toFixed(3)} and ${(BL.hexagon_hexagon_edge * f).toFixed(3)} Å. Binding energy <b>${fx(q.binding)}</b> eV per atom`;
    if (base && Math.abs(f - 1) > 1e-9) {
      const db = (q.band - base.band) / 60, dr = (q.rep - base.rep) / 60;
      t += `, ${(q.binding - base.binding).toFixed(3)} above the relaxed cage: the band energy changed by ${db > 0 ? "+" : "−"}${Math.abs(db).toFixed(3)} and the repulsion by ${dr > 0 ? "+" : "−"}${Math.abs(dr).toFixed(3)} eV per atom`;
    } else if (Math.abs(f - 1) <= 1e-9) t += ` (${fx(E60)} in the Python model): the relaxed cage`;
    const lo = curve.find((p) => p.f === 0.94), pulls = base && lo
      ? ` Squeezing every bond by 6 % lowers the band energy by ${(-(lo.band - base.band) / 60).toFixed(2)} eV per atom and raises the repulsion by ${((lo.rep - base.rep) / 60).toFixed(2)}: two large pulls that nearly cancel.` : "";
    $("tb-read").innerHTML = `${t}. Gap ${(q.levels[q.nocc] - q.levels[q.nocc - 1]).toFixed(3)} eV. Computed in your browser in ${Math.round(ms)} ms.${pulls}`;
  }

  // the energy as the cage is squeezed or stretched, per atom, relative to the relaxed cage.
  // Band and repulsion change by several eV and nearly cancel; the chart shows what is left.
  // Filled in a few points at a time.
  const curve = [];
  chart($("plot-tbE"), (width, z) => {
    const base = curve.find((p) => p.f === 1), rows = base ? curve.map((p) => ({ f: p.f, y: p.binding - base.binding })) : [];
    const done = base && curve.length === 13;
    return Plot.plot({
      width, ...frame(z, 210, { left: 60, top: 14 }),
      x: linAxis("Bond lengths × factor", { domain: [0.94, 1.06], ticks: [0.94, 0.97, 1, 1.03, 1.06] }),
      y: linAxis("Above the relaxed cage (eV/atom)", { domain: [-0.02, 0.36], grid: true, ticks: [0, 0.1, 0.2, 0.3] }),
      marks: [
        Plot.ruleY([0], { stroke: "#B8C0CE" }),
        Plot.line(rows, { x: "f", y: "y", stroke: C.ink, strokeWidth: 2.2 * z.k, curve: "natural" }),
        Plot.dot(rows, { x: "f", y: "y", r: 2.4 * z.k, fill: C.ink }),
        base ? Plot.dot([{ f: scale, y: q.binding - base.binding }], { x: "f", y: "y", r: 5.5 * z.k, fill: C.excited, stroke: "#fff" }) : null,
        done ? Plot.text(["lowest at × 1:", "the relaxed cage"], { x: 1, y: (d, i) => 0.2 - 0.035 * i, textAnchor: "middle", fill: C.ink, fontWeight: (d, i) => (i ? 400 : 600) }) : null,
      ],
    });
  });

  function update() { compute(); drawLevels(); drawOrbital(); readout(); viewer.setCoords(coordsAt(scale)); $("plot-tbE")._chartDraw(); }
  function pick(i) { sel = i; drawLevels(); drawOrbital(); }
  let pending = false;
  $("tb-s").addEventListener("input", () => {
    scale = +$("tb-s").value;
    if (!pending) { pending = true; requestAnimationFrame(() => { pending = false; update(); }); }
  });
  $("tb-reset").addEventListener("click", () => { $("tb-s").value = 1; scale = 1; update(); });
  const near = $("tb-near"), wide = $("tb-all");
  const setAll = (v) => { all = v; near.setAttribute("aria-pressed", !v); wide.setAttribute("aria-pressed", v); drawLevels(); };
  near.addEventListener("click", () => setAll(false));
  wide.addEventListener("click", () => setAll(true));

  whenNear($("fig-tb"), () => {
    update();
    const fs = [];
    for (let k = 0; k <= 12; k++) fs.push(+(0.94 + 0.01 * k).toFixed(2));
    fs.sort((a, b) => Math.abs(a - 1) - Math.abs(b - 1));
    const next = () => {
      const f = fs.shift();
      if (f === undefined) return;
      const r = solve(coordsAt(f));
      curve.push({ f, band: r.band, rep: r.rep, binding: r.binding });
      curve.sort((a, b) => a.f - b.f);
      if (!fs.length || curve.length % 4 === 0) { $("plot-tbE")._chartDraw(); readout(); }
      setTimeout(next, 0);
    };
    setTimeout(next, 50);
  });
}

// ---------- Figure 5: vibrations against experiment ----------
{
  const modes = vib.modes.map((m, i) => ({ ...m, i, name: `${m.label}(${m.n})`,
    err: m.exp_cm1 ? (100 * (m.cm1 - m.exp_cm1)) / m.exp_cm1 : null }));
  const seen = modes.filter((m) => m.exp_cm1);
  const WHAT = {
    "Ag(1)": "the breathing mode: the whole cage swells and shrinks",
    "Ag(2)": "the pentagonal pinch: all 12 pentagons shrink and grow together, a stretch of the bonds along the surface",
    "Hg(1)": "the squash: the ball flattens into an egg and back",
  };
  const sub = (m) => `${m.label[0]}<sub>${m.label.slice(1).toLowerCase()}</sub>(${m.n})`;
  const sel = $("vib-pick");
  sel.replaceChildren(...modes.map((m) => new Option(`${m.name}, ${Math.round(m.cm1)} cm⁻¹` + (m.exp_cm1 ? `, ${m.seen_in} (measured ${m.exp_cm1})` : ", not measurable"), m.i)));
  let cur = modes.find((m) => m.name === "Hg(1)").i, playing = !reduced, phase = 0, last = null, visible = false;
  const viewer = mountViewer($("vib-view"), [{ coords_angstrom: vib.coords_angstrom, bonds: vib.bonds, pentagons: vib.pentagons }], { autoRotate: false });
  const AMP = 0.3;   // Å for the atom that moves most: exaggerated about 30 times
  const place = (s) => viewer.setCoords(vib.coords_angstrom.map((p, i) => { const d = modes[cur].displacement[i]; return [p[0] + s * AMP * d[0], p[1] + s * AMP * d[1], p[2] + s * AMP * d[2]]; }));
  const tick = (t) => {
    if (!playing || !visible) { last = null; return; }
    if (last !== null) phase += (2 * Math.PI * (t - last)) / 1000 / (400 / modes[cur].cm1);   // period 400/ν s: slowed 1.2 × 10¹³ times
    last = t;
    place(Math.sin(phase));
    requestAnimationFrame(tick);
  };
  const play = $("vib-play");
  const syncPlay = () => { play.textContent = playing ? "Pause" : "Play"; play.setAttribute("aria-pressed", playing); };
  play.addEventListener("click", () => { playing = !playing; syncPlay(); if (playing) requestAnimationFrame(tick); else place(0.8); });
  new IntersectionObserver((es) => { visible = es.some((e) => e.isIntersecting); if (visible && playing) requestAnimationFrame(tick); }).observe($("vib-view"));

  function select(i) {
    cur = i; sel.value = i;
    const m = modes[i];
    if (!playing) place(0.8);
    const what = WHAT[m.name] ? ` This is ${WHAT[m.name]}.` : "";
    const obs = m.exp_cm1
      ? `Seen in ${m.seen_in === "IR" ? "infrared absorption" : "Raman scattering"} at ${m.exp_cm1} cm⁻¹: the model is <b>${m.err > 0 ? "+" : "−"}${Math.abs(m.err).toFixed(1)} %</b> off.`
      : `Symmetry forbids it in both infrared and Raman spectra, so there is no direct measurement.`;
    $("vib-read").innerHTML = `<b>${sub(m)}</b>, ${m.deg === 1 ? "one mode" : `${m.deg} modes with the same frequency`}: ${Math.round(m.cm1)} cm⁻¹ in the model. ${obs}${what}`;
    ["plot-vib", "plot-spec"].forEach((id) => $(id)._chartDraw());
  }
  sel.addEventListener("change", () => select(+sel.value));
  const clickable = (node, rows) => {
    node.addEventListener("click", () => { const v = node.value; if (v && v.i !== undefined) select(v.i); });
    return node;
  };
  chart($("plot-vib"), (width, z) => {
    const band = [200, 1700].map((x) => ({ x, lo: 0.9 * x, hi: 1.1 * x }));
    const stiff = seen.slice(-4).map((m) => m.err), soft = seen.slice(0, 2).map((m) => m.err);
    const mae = mean(seen.map((m) => Math.abs(m.err)));
    return clickable(Plot.plot({
      width, ...frame(z, 300, { left: 64, top: 14 }),
      x: linAxis("Measured (cm⁻¹)", { domain: [200, 1700] }),
      y: linAxis("Tight-binding model (cm⁻¹)", { domain: [200, 1700], grid: true }),
      marks: [
        Plot.areaY(band, { x: "x", y1: "lo", y2: "hi", fill: "#E8EBF0", fillOpacity: 0.7 }),
        Plot.line(band, { x: "x", y: "x", stroke: "#8A93A6", strokeDasharray: "4,3" }),
        Plot.text(["± 10 %"], { x: 1660, y: 1660 * 0.9, dy: 12 * z.k, textAnchor: "end", fill: "#6B7488" }),
        Plot.dot(seen, { x: "exp_cm1", y: "cm1", r: 5 * z.k, fill: (m) => (m.seen_in === "IR" ? C.ir : C.raman), stroke: "#fff", strokeWidth: 1 }),
        Plot.dot(seen.filter((m) => m.i === cur), { x: "exp_cm1", y: "cm1", r: 9 * z.k, stroke: C.excited, strokeWidth: 2.2, fill: "none" }),
        Plot.text([`bond stretches: ${Math.min(...stiff).toFixed(0)}–${Math.max(...stiff).toFixed(0)} % too stiff`], { x: 1060, y: 1640, textAnchor: "end", fill: C.ink, fontWeight: 600 }),
        Plot.text([`whole-cage squash: ${Math.abs(Math.max(...soft)).toFixed(0)}–${Math.abs(Math.min(...soft)).toFixed(0)} % too soft`], { x: 470, y: 290, textAnchor: "start", fill: C.ink, fontWeight: 600 }),
        Plot.text([`14 measured modes, mean error ${mae.toFixed(1)} %`], { x: 1680, y: 520, textAnchor: "end", fill: "#4F596C" }),
        Plot.tip(seen, Plot.pointer({ x: "exp_cm1", y: "cm1", ...z.tip, title: (m) => `${m.name} (${m.seen_in}): model ${Math.round(m.cm1)}, measured ${m.exp_cm1} cm⁻¹, ${m.err > 0 ? "+" : "−"}${Math.abs(m.err).toFixed(1)} %\nclick to animate` })),
      ],
    }), seen);
  });
  chart($("plot-spec"), (width, z) => clickable(Plot.plot({
    width, ...frame(z, 120, { left: 54, top: 10, bottom: 38 }),
    x: linAxis("All 46 frequencies of the model (cm⁻¹)", { domain: [200, 1700] }),
    y: { domain: [0, 5.4], ticks: [1, 3, 5], tickFormat: (v) => String(v), label: null },
    marks: [
      Plot.ruleX(modes, { x: "cm1", y1: 0, y2: "deg", stroke: (m) => (m.seen_in === "IR" ? C.ir : m.seen_in === "Raman" ? C.raman : C.silent), strokeWidth: 2.4 * z.k }),
      Plot.dot(modes.filter((m) => m.i === cur), { x: "cm1", y: "deg", r: 5 * z.k, stroke: C.excited, strokeWidth: 2, fill: "none" }),
      Plot.ruleY([0]),
      Plot.tip(modes, Plot.pointerX({ x: "cm1", y: "deg", ...z.tip, title: (m) => `${m.name}: ${Math.round(m.cm1)} cm⁻¹, ${m.deg}-fold, ${m.seen_in ?? "not measurable"}\nclick to animate` })),
    ],
  }), modes));
  syncPlay();
  select(cur);
}
