// The C60 page: three 3D views, the cut-and-splice demo and four charts.
// Every number comes from data/*.json, written by Fullerene_GA/export_web.py.
import { mountViewer } from "./js/c60_viewer.js";
import { Plot, COL, pow10 } from "../assets/plot.js";

const get = (f) => fetch(`data/${f}`).then((r) => r.json());
const $ = (id) => document.getElementById(id);
const [ga, S, gallery, path] = await Promise.all(
  ["ga_history.json", "searches.json", "gallery.json", "anneal_path.json"].map(get));
const E60 = S.c60_energy_eV_per_atom;
const C = { ms: COL.model, an: COL.hist, ga: COL.prod, target: COL.red, ink: COL.exact, off: "#C9CED8", ring: "#9AA3B5" };
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

// ---------- small helpers ----------
const minus = (s) => s.replace("-", "−");
const n0 = (v) => Math.round(v).toLocaleString("en-US");
const eV = (v, d = 3) => minus(v.toFixed(d));
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
const rings = (r) => `${plural(r["5"], "pentagon")}, ${plural(r["6"], "hexagon")}, ${plural(r["7"], "heptagon")}`;
const above = (dE) => (dE < 5e-4 ? "equal to C₆₀" : `${dE.toFixed(3)} above C₆₀`);
const CLASS = { ring: "ring", flat: "flat piece", chain: "chain", bowl: "curved piece", fragments: "fragments", cage: "cage" };

// a slider that steps through frames, with a Play button
function stepper(slider, button, count, show, ms) {
  slider.max = count - 1;
  let timer = null;
  const stop = () => { clearInterval(timer); timer = null; button.textContent = "Play"; };
  button.addEventListener("click", () => {
    if (timer) return stop();
    if (+slider.value >= count - 1) slider.value = 0;
    button.textContent = "Pause";
    show(+slider.value);
    timer = setInterval(() => {
      if (+slider.value >= count - 1) return stop();
      slider.value = +slider.value + 1;
      show(+slider.value);
    }, ms);
  });
  slider.addEventListener("input", () => { stop(); show(+slider.value); });
}

// charts: drawn at the element's width, redrawn when it changes
const STYLE = { fontFamily: "Source Sans 3, sans-serif", fontSize: "13px", color: COL.exact, background: "transparent" };
function chart(el, make) {
  const draw = () => el.replaceChildren(make(Math.max(260, el.clientWidth)));
  draw();
  let w = el.clientWidth;
  new ResizeObserver(() => { if (Math.abs(el.clientWidth - w) > 4) { w = el.clientWidth; draw(); } }).observe(el);
}
const logX = (label, domain) => ({ type: "log", label, domain, labelAnchor: "center", labelArrow: "none", tickFormat: pow10, ticks: decades(domain) });
const decades = ([a, b]) => { const t = []; for (let k = Math.ceil(Math.log10(a)); k <= Math.floor(Math.log10(b)); k++) t.push(10 ** k); return t; };

// ---------- Figure 1: the GA run folding into C60 ----------
{
  const F = ga.frames, viewer = mountViewer($("c60"), F);
  const show = (k) => {
    const f = F[k], dE = f.energy_eV_per_atom - E60;
    viewer.setFrame(k);
    $("ga-mating").textContent = n0(f.mating);
    $("ga-read").innerHTML = `Binding energy <b>${eV(f.energy_eV_per_atom)}</b> eV per atom, ${above(dE)}. `
      + `Rings: ${rings(f.ring_counts)}.`;
  };
  stepper($("ga-frame"), $("ga-play"), F.length, show, 700);
  $("ga-frame").value = F.length - 1;      // open on the finished cage; Play starts from the first mating
  show(F.length - 1);
  let turning = !reduced;
  const spin = $("ga-spin");
  const sync = () => { spin.textContent = turning ? "Stop turning" : "Turn"; spin.setAttribute("aria-pressed", turning); };
  spin.addEventListener("click", () => { turning = !turning; viewer.setAutoRotate(turning); sync(); });
  viewer.setAutoRotate(turning);
  sync();
}

// ---------- Figure 2: where random relaxations end ----------
chart($("plot-relax"), (width) => {
  const gaps = S.multistart.c60.energy.map((e) => e - E60);
  return Plot.plot({
    width, height: 230, style: STYLE, marginLeft: 48, marginBottom: 42,
    x: { label: "Energy above C₆₀ (eV per atom)", domain: [-0.03, 1.45], labelAnchor: "center", labelArrow: "none" },
    y: { label: "Random starts", grid: true, labelAnchor: "center", labelArrow: "none" },
    marks: [
      Plot.rectY(gaps, Plot.binX({ y: "count" }, { x: (d) => d, thresholds: 40, fill: C.ms, inset: 0.5, tip: true })),
      Plot.ruleX([0], { stroke: C.target, strokeDasharray: "4,3", strokeWidth: 1.5 }),
      Plot.text(["C₆₀"], { x: 0, frameAnchor: "top", dx: 6, dy: 4, textAnchor: "start", fill: C.target }),
      Plot.ruleY([0]),
    ],
  });
});

// ---------- Figure 3: one anneal, frame by frame ----------
{
  const F = path.frames, viewer = mountViewer($("an-view"), F, { autoRotate: false });
  const show = (k) => {
    const f = F[k], dE = f.energy_eV_per_atom - E60;
    viewer.setFrame(k);
    $("an-step").textContent = n0(f.md_step);
    $("an-read").innerHTML = f.relaxed
      ? `Relaxed after ${n0(path.md_steps)} MD steps: <b>${eV(f.energy_eV_per_atom)}</b> eV per atom, ${above(dE)}. Rings: ${rings(f.ring_counts)}.`
      : `Thermostat <b>${n0(f.temperature_kelvin)} K</b>. Energy ${eV(f.energy_eV_per_atom)} eV per atom, ${above(dE)}. Rings: ${rings(f.ring_counts)}.`;
  };
  stepper($("an-frame"), $("an-play"), F.length, show, 120);
  show(0);
}

// ---------- Figure 4: annealing, final energies per schedule ----------
function annealChart(el, N) {
  const A = S.anneal[`c${N}`], M = S.multistart[`c${N}`];
  const target = N === 20 ? S.c20_isomers_eV_per_atom.bowl : E60;
  const name = N === 20 ? "bowl" : "C₆₀";
  const runs = A.energy.map((e, i) => ({ x: A.calls[i], y: e - target, tip: `${n0(A.md_steps[i])} MD steps: ${CLASS[A.class[i]] ?? A.class[i]}, ${(e - target).toFixed(3)} above the ${name}` }));
  const starts = M.energy.map((e, i) => ({ x: M.calls[i], y: e - target, tip: `one random relaxation: ${(e - target).toFixed(3)} above the ${name}` }));
  const med = [...new Set(A.md_steps)].map((L) => {
    const sel = runs.filter((_, i) => A.md_steps[i] === L).map((r) => r.y).sort((a, b) => a - b);
    const calls = A.calls.filter((_, i) => A.md_steps[i] === L);
    return { x: calls.reduce((s, c) => s + c, 0) / calls.length, y: (sel[(sel.length - 1) >> 1] + sel[sel.length >> 1]) / 2, tip: `${n0(L)} MD steps: median ${((sel[(sel.length - 1) >> 1] + sel[sel.length >> 1]) / 2).toFixed(3)} above the ${name}` };
  });
  const ring = S.c20_isomers_eV_per_atom.ring - target;
  chart(el, (width) => Plot.plot({
    width, height: 300, style: STYLE, marginLeft: 46, marginBottom: 42,
    x: logX("Energy and force calls per run", N === 20 ? [80, 1e5] : [300, 2e5]),
    y: { label: "eV per atom above the target", grid: true, labelAnchor: "center", labelArrow: "none", domain: N === 20 ? [-0.03, 1.0] : [-0.04, 1.25] },
    marks: [
      Plot.ruleY([0], { stroke: C.target, strokeDasharray: "4,3", strokeWidth: 1.5 }),
      N === 20 ? Plot.ruleY([ring], { stroke: C.ring, strokeDasharray: "4,3" }) : null,
      N === 20 ? Plot.text(["ring"], { y: ring, frameAnchor: "left", dx: 4, dy: 8, textAnchor: "start", fill: "#6B7488" }) : null,
      Plot.dot(starts, { x: "x", y: "y", r: 1.6, fill: C.ink, fillOpacity: 0.25 }),
      Plot.dot(runs, { x: "x", y: "y", r: 3, fill: C.an, fillOpacity: 0.55 }),
      Plot.dot(med, { x: "x", y: "y", r: 5, symbol: "square", fill: C.an, stroke: C.ink, strokeWidth: 1 }),
      Plot.tip([...runs, ...med, ...starts], Plot.pointer({ x: "x", y: "y", title: "tip", fontSize: 12, fontFamily: STYLE.fontFamily })),
    ],
  }));
}
annealChart($("plot-an20"), 20);
annealChart($("plot-an60"), 60);

// ---------- Figure 5: cut and splice, live ----------
{
  const F = ga.frames, selA = $("cut-a"), selB = $("cut-b");
  for (const sel of [selA, selB]) {
    sel.replaceChildren(...F.map((f, k) => new Option(`mating ${n0(f.mating)}, ${(f.energy_eV_per_atom - E60).toFixed(3)} above`, k)));
  }
  const pick = (m, fallback) => { const k = F.findIndex((f) => f.mating === m); return k >= 0 ? k : fallback; };
  selA.value = pick(1064, F.length - 6);
  selB.value = pick(1766, F.length - 3);

  // a uniformly random rotation, from a random unit quaternion
  const randomRotation = () => {
    const [u1, u2, u3] = [Math.random(), Math.random(), Math.random()];
    const [x, y, z, w] = [Math.sqrt(1 - u1) * Math.sin(2 * Math.PI * u2), Math.sqrt(1 - u1) * Math.cos(2 * Math.PI * u2),
      Math.sqrt(u1) * Math.sin(2 * Math.PI * u3), Math.sqrt(u1) * Math.cos(2 * Math.PI * u3)];
    return [[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
            [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
            [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]];
  };
  const turn = (P) => {
    const n = P.length, c = [0, 1, 2].map((a) => P.reduce((s, p) => s + p[a], 0) / n), Q = randomRotation();
    return P.map((p) => Q.map((row) => row.reduce((s, q, a) => s + q * (p[a] - c[a]), 0)));
  };
  const bondsOf = (P) => {
    const out = [];
    for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) {
      if (Math.hypot(P[i][0] - P[j][0], P[i][1] - P[j][1], P[i][2] - P[j][2]) < ga.bond_cutoff_angstrom) out.push([i, j]);
    }
    return out;
  };

  // Same rule as ga.cut_splice, with the cut plane horizontal on screen (normal = y):
  // keep A above the plane and B below it, then slide both by d until the child has N atoms.
  const cutSplice = (fa, fb) => {
    const A = turn(fa.coords_angstrom), B = turn(fb.coords_angstrom), N = A.length;
    const a = A.map((p) => p[1]), b = B.map((p) => p[1]);
    const t = [...a.map((v) => -v), ...b].sort((x, y) => x - y);
    const d = 0.5 * (t[N - 1] + t[N]);
    const keepA = a.map((v) => v > -d), keepB = b.map((v) => v < d);
    const idxA = [], idxB = [], child = [];
    A.forEach((p, i) => { if (keepA[i]) { idxA[i] = child.length; child.push([p[0], p[1] + d, p[2]]); } });
    const nA = child.length;
    B.forEach((p, i) => { if (keepB[i]) { idxB[i] = child.length; child.push([p[0], p[1] - d, p[2]]); } });
    if (child.length !== N) throw new Error(`cut and splice made ${child.length} atoms, not ${N}`);
    // pentagons that lie wholly in one kept half stay pentagons in the child
    const carry = (pents, keep, idx) => pents.filter((r) => r.every((i) => keep[i])).map((r) => r.map((i) => idx[i]));
    const pentagons = [...carry(fa.pentagons, keepA, idxA), ...carry(fb.pentagons, keepB, idxB)];
    let seam = Infinity;
    for (let i = 0; i < nA; i++) for (let j = nA; j < N; j++) {
      seam = Math.min(seam, Math.hypot(child[i][0] - child[j][0], child[i][1] - child[j][1], child[i][2] - child[j][2]));
    }
    const colors = child.map((_, i) => (i < nA ? C.ms : C.an));
    return {
      parentA: { coords_angstrom: A, bonds: fa.bonds, pentagons: fa.pentagons, colors: keepA.map((k) => (k ? C.ms : C.off)) },
      parentB: { coords_angstrom: B, bonds: fb.bonds, pentagons: fb.pentagons, colors: keepB.map((k) => (k ? C.an : C.off)) },
      child: { coords_angstrom: child, bonds: bondsOf(child), pentagons, colors },
      nA, nB: N - nA, d, seam,
    };
  };

  let views = null;
  const make = () => {
    const r = cutSplice(F[+selA.value], F[+selB.value]);
    if (!views) {
      views = [mountViewer($("cut-va"), [r.parentA], { autoRotate: false }),
               mountViewer($("cut-vb"), [r.parentB], { autoRotate: false }),
               mountViewer($("cut-vc"), [r.child], { autoRotate: false })];
    } else {
      views[0].setFrames([r.parentA]); views[1].setFrames([r.parentB]); views[2].setFrames([r.child]);
    }
    const slide = 2 * Math.abs(r.d) < 0.005 ? "were not moved"
      : `were ${r.d > 0 ? "slid apart" : "pushed together"} by ${(2 * Math.abs(r.d)).toFixed(2)} Å`;
    $("cut-read").innerHTML = `Child: <b>${r.nA}</b> atoms from A and <b>${r.nB}</b> from B. To make 60, the halves ${slide}. `
      + `Closest pair across the seam: ${r.seam.toFixed(2)} Å (a carbon bond is about 1.4 Å).`;
  };
  $("cut-go").addEventListener("click", make);
  selA.addEventListener("change", make);
  selB.addEventListener("change", make);
  make();
}

// ---------- Figure 6: the three searches at equal cost ----------
chart($("plot-compare"), (width) => {
  const FLOOR = 1e-3;
  let cum = 0, best = Infinity;
  const ms = S.multistart.c60.energy.map((e, i) => {
    cum += S.multistart.c60.calls[i]; best = Math.min(best, e - E60);
    return { x: cum, y: best, tip: `random multistart: best of ${i + 1} starts, ${best.toFixed(3)} above C₆₀` };
  });
  const A = S.anneal.c60;
  const an = A.energy.map((e, i) => ({ x: A.calls[i], y: e - E60, tip: `one anneal, ${n0(A.md_steps[i])} MD steps: ${(e - E60).toFixed(3)} above C₆₀` }));
  const med = [...new Set(A.md_steps)].map((L) => {
    const ys = an.filter((_, i) => A.md_steps[i] === L).map((r) => r.y).sort((a, b) => a - b);
    const m = (ys[(ys.length - 1) >> 1] + ys[ys.length >> 1]) / 2;
    return { x: an.find((_, i) => A.md_steps[i] === L).x, y: m, tip: `anneals of ${n0(L)} MD steps: median ${m.toFixed(3)} above C₆₀` };
  });
  const gaRows = S.ga.flatMap((g) => g.calls.map((c, i) => ({
    seed: g.seed, x: c, y: Math.max(g.above_c60[i], 0),
    tip: g.above_c60[i] < FLOOR ? `GA seed ${g.seed}: found C₆₀ at mating ${n0(g.mating[i])}`
      : `GA seed ${g.seed}, mating ${n0(g.mating[i])}: ${g.above_c60[i].toFixed(3)} above C₆₀`,
  })));
  const found = S.ga.filter((g) => g.found).map((g) => ({ x: g.calls_total, y: 0 }));
  const ends = S.ga.filter((g) => !g.found).map((g) => ({ x: g.calls_total, y: g.above_c60.at(-1), label: `seed ${g.seed}` }));
  return Plot.plot({
    width, height: Math.min(440, Math.max(300, width * 0.55)), style: STYLE, marginLeft: 52, marginBottom: 42, marginRight: 52,
    x: logX("Energy and force calls spent", [500, 5e6]),
    y: { label: "Best energy above C₆₀ (eV per atom)", domain: [0, 1.1], grid: true, labelAnchor: "center", labelArrow: "none" },
    marks: [
      Plot.line(ms, { x: "x", y: "y", stroke: C.ms, strokeWidth: 2, curve: "step-after" }),
      Plot.dot(an, { x: "x", y: "y", r: 3, fill: C.an, fillOpacity: 0.5 }),
      Plot.dot(med, { x: "x", y: "y", r: 5, symbol: "square", fill: C.an, stroke: C.ink, strokeWidth: 1 }),
      Plot.line(gaRows, { x: "x", y: "y", z: "seed", stroke: C.ga, strokeWidth: 1.6, curve: "step-after" }),
      Plot.ruleY([0]),
      Plot.dot(found, { x: "x", y: "y", symbol: "star", r: 7, fill: C.ga, clip: false }),
      Plot.text(ends, { x: "x", y: "y", text: "label", dx: 5, textAnchor: "start", fill: C.ga }),
      Plot.tip([...ms, ...an, ...med, ...gaRows], Plot.pointer({ x: "x", y: "y", title: "tip", fontSize: 12, fontFamily: STYLE.fontFamily })),
    ],
  });
});

// ---------- Figure 7: what each search ends with ----------
{
  const items = gallery.items, viewer = mountViewer($("end-view"), items, { autoRotate: false });
  const box = $("end-pick");
  const buttons = items.map((it, k) => {
    const b = document.createElement("button");
    b.type = "button"; b.textContent = it.label;
    b.addEventListener("click", () => show(k));
    box.append(b);
    return b;
  });
  const show = (k) => {
    const it = items[k];
    viewer.setFrame(k);
    buttons.forEach((b, i) => b.setAttribute("aria-pressed", i === k));
    const two = it.two_bonded_atoms ? `${plural(it.two_bonded_atoms, "atom")} with only two bonds (edges and chains)` : "every atom has three bonds";
    const fused = it.fused_pentagon_pairs ? `, ${plural(it.fused_pentagon_pairs, "pair")} of touching pentagons` : "";
    const dE = it.above_c60_eV_per_atom;
    $("end-read").innerHTML = `<b>${dE < 5e-4 ? "Equal to C₆₀" : `${dE.toFixed(3)} eV per atom above C₆₀`}</b>. ${rings(it.ring_counts)}; ${two}${fused}.`;
  };
  show(0);
}
