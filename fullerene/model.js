// The C₆₀ page, energy-model study: isomer energies in three models (Figure 12), C₂₀ across
// functionals (Figure 13), and the electronic-temperature test (Figure 14). Numbers come from
// data/model_isomers.json and data/model_smearing.json (Fullerene_GA/export_web.py, Step 9).
import { Plot, C, get, $, chart, logAxis, linAxis, frame, fx, n0, median, mean } from "./js/common.js";

const [iso, sm] = await Promise.all(["model_isomers.json", "model_smearing.json"].map(get));
const S = Object.fromEntries(iso.structures.map((s) => [s.name, s]));
const MODELS = [{ k: "tb", name: "our tight binding", c: C.tb, sym: "circle" }, { k: "xtb", name: "GFN2-xTB", c: C.xtb, sym: "square" }, { k: "pbe", name: "PBE (DFT)", c: C.pbe, sym: "diamond" }];

// ---------- Figure 12: C₆₀ structures, three models ----------
chart($("plot-iso"), (width, z) => {
  const rowsDef = [
    { name: "C60 Stone-Wales", label: "Stone–Wales defect", short: "Stone–Wales" },
    { name: "C60 GA seed 3", label: "GA seed 3: fused pentagons", short: "GA seed 3" },
    { name: "C60 GA seed 2", label: "GA seed 2: open sheet", short: "GA seed 2" },
    { name: "C60 best anneal", label: "best anneal: open bowl", short: "best anneal" },
    { name: "C60 best random", label: "best random relaxation", short: "best random" },
  ];
  const narrow = width < 560;
  if (narrow) rowsDef.forEach((r) => (r.label = r.short));
  const pts = rowsDef.flatMap((r) => MODELS.filter((m) => S[r.name][m.k] != null).map((m) => ({ row: r.label, e: S[r.name][m.k], m })));
  const cage = rowsDef.slice(0, 2).map((r) => { const s = S[r.name], avg = (s.xtb + s.pbe) / 2; return 100 * (avg - s.tb) / avg; });
  const open = rowsDef.slice(2).map((r) => S[r.name].xtb - S[r.name].tb);
  return Plot.plot({
    width, ...frame(z, 300, { left: narrow ? 84 : 170, right: 18 }),
    x: logAxis("Energy above C₆₀ Ih (eV per cluster)", [1, 70], { ticks: [1, 2, 5, 10, 20, 50], tickFormat: (v) => String(v) }),
    y: { label: null, domain: rowsDef.map((r) => r.label), padding: 0.4 },
    marks: [
      Plot.ruleY(rowsDef.map((r) => r.label), { stroke: "#EEF0F4" }),
      Plot.ruleX([1, 70], { stroke: "#D9DEE6" }),
      Plot.dot(pts, { x: "e", y: "row", r: 5.5 * z.k, fill: (d) => d.m.c, symbol: (d) => d.m.sym, stroke: "#fff", strokeWidth: 1 }),
      Plot.text([`cages: TB ${Math.min(...cage).toFixed(0)}–${Math.max(...cage).toFixed(0)} % low`], { x: 3.2, y: () => rowsDef[1].label, dy: 20 * z.k, textAnchor: "start", fill: C.ink, fontWeight: 600 }),
      Plot.text([`open: TB ${Math.min(...open).toFixed(1)}–${Math.max(...open).toFixed(1)} eV low`], { x: 33, y: () => rowsDef[4].label, dy: -22 * z.k, textAnchor: "end", fill: C.ink, fontWeight: 600 }),
      Plot.tip(pts, Plot.pointer({ x: "e", y: "row", ...z.tip, title: (d) => `${d.row}\n${d.m.name}: +${d.e.toFixed(2)} eV` })),
    ],
  });
});

// ---------- Figure 13: C₂₀, every isomer wins somewhere ----------
chart($("plot-c20"), (width, z) => {
  const F = iso.c20_functionals_def2tzvp;
  const rowsDef = [
    ...["LDA", "PBE", "r2SCAN", "B3LYP", "PBE0"].map((k) => ({ label: `${k}, def2-TZVP`, short: `${k}, TZVP`, ring: F[k].ring, bowl: F[k].bowl })),
    { label: "PBE, def2-SVP", short: "PBE, SVP", ring: iso.c20_pbe_def2svp.ring, bowl: iso.c20_pbe_def2svp.bowl },
    { label: "our tight binding", short: "our TB", ring: S["C20 ring"].tb, bowl: S["C20 bowl"].tb },
    { label: "GFN2-xTB", short: "GFN2-xTB", ring: S["C20 ring"].xtb, bowl: S["C20 bowl"].xtb },
  ];
  const narrow = width < 560;
  if (narrow) rowsDef.forEach((r) => (r.label = r.short));
  const ISO = [{ k: "ring", c: C.an, sym: "circle" }, { k: "bowl", c: C.ms, sym: "square" }, { k: "cage", c: C.target, sym: "diamond" }];
  const pts = rowsDef.flatMap((r) => ISO.map((s) => ({ row: r.label, k: s.k, e: s.k === "cage" ? 0 : r[s.k], c: s.c, sym: s.sym })));
  const win = rowsDef.map((r) => { const best = [["ring", r.ring], ["bowl", r.bowl], ["cage", 0]].sort((a, b) => a[1] - b[1])[0]; return { row: r.label, k: best[0], e: best[1] }; });
  return Plot.plot({
    width, ...frame(z, 340, { left: narrow ? 86 : 136, right: narrow ? 46 : 70 }),
    x: linAxis(narrow ? "Relative to the cage (eV)" : "Energy relative to the cage (eV per cluster); lowest = most stable", { domain: [-2.6, 3.6], ticks: [-2, -1, 0, 1, 2, 3], tickFormat: (v) => fx(v, 0) }),
    y: { label: null, domain: rowsDef.map((r) => r.label), padding: 0.4 },
    marks: [
      Plot.ruleY(rowsDef.map((r) => r.label), { stroke: "#EEF0F4" }),
      Plot.ruleX([0], { stroke: C.target, strokeOpacity: 0.4 }),
      Plot.dot(win, { x: "e", y: "row", r: 10 * z.k, stroke: C.ink, strokeWidth: 1.4, fill: "none" }),
      Plot.dot(pts, { x: "e", y: "row", r: 5 * z.k, fill: "c", symbol: "sym", stroke: "#fff", strokeWidth: 1 }),
      Plot.text(win, { x: 3.6, y: "row", text: (d) => (narrow ? d.k : `${d.k} lowest`), textAnchor: "start", dx: 8 * z.k, fill: C.ink, fontWeight: 600 }),
      Plot.tip(pts, Plot.pointer({ x: "e", y: "row", ...z.tip, title: (d) => `${d.row}\n${d.k}: ${d.k === "cage" ? "0 (reference)" : `${d.e > 0 ? "+" : "−"}${Math.abs(d.e).toFixed(2)} eV`}` })),
    ],
  });
});

// ---------- Figure 14: an electronic temperature does not fix the search ----------
chart($("plot-smear"), (width, z) => {
  const col = { 0: C.ink, 0.1: C.xtb, 0.3: C.pbe };
  const runs = sm.runs.map((r) => {
    const s = [...r.above_c60_eV_per_atom].sort((a, b) => a - b);
    return { kT: r.kT_eV, s, med: median(s), calls: median(r.calls), fail: r.line_search_failures };
  });
  const rows = runs.flatMap((r) => r.s.map((x, i) => ({ kT: r.kT, x, y: (i + 1) / r.s.length })));
  const base = sm.runs[0].above_c60_eV_per_atom, r3 = sm.runs.find((r) => r.kT_eV === 0.3);
  const d3 = r3.above_c60_eV_per_atom.map((v, i) => v - base[i]), lower = d3.filter((v) => v < 0).length;
  const more = 100 * (median(r3.calls) / median(sm.runs[0].calls) - 1);
  const fails = runs.reduce((s, r) => s + r.fail, 0), total = runs.reduce((s, r) => s + r.s.length, 0);
  const narrow = width < 560;
  return Plot.plot({
    width, ...frame(z, 300, { left: 60 }),
    x: linAxis(narrow ? "Final energy above C₆₀ (eV/atom)" : "Final energy above C₆₀ (eV per atom), always scored at kT = 0", { domain: [0.68, 1.25] }),
    y: linAxis("Share of starts at or below", { domain: [0, 1], grid: true, tickFormat: (v) => `${Math.round(100 * v)} %` }),
    marks: [
      Plot.ruleY([0.5], { stroke: "#B8C0CE", strokeDasharray: "4,3" }),
      Plot.line(rows, { x: "x", y: "y", z: "kT", stroke: (d) => col[d.kT], strokeWidth: 1.8 * z.k, curve: "step-after" }),
      Plot.dot(runs, { x: "med", y: 0.5, r: 4.5 * z.k, fill: (d) => col[d.kT], stroke: "#fff" }),
      Plot.text([`kT = 0.3 eV: lower in ${lower} of 360 starts, by ${Math.abs(median(d3)).toFixed(3)} at the median, for ${more.toFixed(0)} % more calls`], { x: 1.245, y: 0.36, textAnchor: "end", fill: C.pbe, fontWeight: 600, lineWidth: 20 }),
      Plot.text([`${fails} failed line searches in all ${n0(total)} runs, even at kT = 0`], { x: 1.245, y: 0.12, textAnchor: "end", fill: C.ink, fontWeight: 600, lineWidth: 20 }),
      Plot.text([`even the best of all ${n0(total)} ends ${Math.min(...runs.map((r) => r.s[0])).toFixed(2)} eV per atom above C₆₀`], { x: 0.69, y: 0.95, textAnchor: "start", fill: "#4F596C", lineWidth: narrow ? 16 : 40 }),
      Plot.tip(runs, Plot.pointer({ x: "med", y: () => 0.5, ...z.tip, title: (d) => `kT = ${d.kT} eV\nmedian ${d.med.toFixed(3)} above C₆₀\nmedian calls ${n0(d.calls)}\nline-search failures ${d.fail}` })),
    ],
  });
});
