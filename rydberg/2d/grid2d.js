// The 2D subpage of the Rydberg project: photos on the 5 x 5 array (exact and drawn by the
// transformer) and the scores against the exact answer. Data: ../data/grid2d.json, written by
// Rydberg_Snapshots/check10_score.py.
import { Plot, COL, pow10 } from "../../assets/plot.js";
import { sizing } from "../../qec/js/chartkit.js";

const D = await fetch(new URL("../data/grid2d.json", import.meta.url)).then((r) => r.json());
const $ = (id) => document.getElementById(id);
const VIOLET = "#5B34D6", OFF = "#C2C9D6", INK = "#1C2230";
const rows = D.deltas.map((d, i) => ({ d, s: D.split[i], KL: D.KL[i], F: D.F[i], hKL: D.hist_KL[i], hF: D.hist_F[i], M2: D.M2[i], M2m: D.M2_model[i] }));
const [w0, w1] = D.window;

// ---------- Figure 1: photos ----------
{
  const NS = "http://www.w3.org/2000/svg", L = D.L, cell = 13, pad = 3, size = L * cell + 2 * pad;
  const photo = (bits) => {
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", `0 0 ${size} ${size}`);
    svg.setAttribute("class", "g2-photo");
    bits.forEach((b, i) => {
      const c = document.createElementNS(NS, "circle");
      c.setAttribute("cx", pad + cell * (i % L) + cell / 2);
      c.setAttribute("cy", pad + cell * Math.floor(i / L) + cell / 2);
      c.setAttribute("r", b ? 5 : 3.2);
      c.setAttribute("fill", b ? VIOLET : "#fff");
      c.setAttribute("stroke", b ? VIOLET : OFF);
      c.setAttribute("stroke-width", b ? 0 : 1.2);
      svg.append(c);
    });
    return svg;
  };
  const box = $("g2-photos");
  const label = { "-1": "Δ = −1: disordered", "0.3": "Δ = 0.3: no training photos here", "3": "Δ = 3: checkerboard" };
  for (const d of ["-1", "0.3", "3"].filter((k) => k in D.photos)) {
    const v = D.photos[d];
    const col = document.createElement("div");
    col.className = "g2-col";
    const h = document.createElement("p"); h.className = "plot-title"; h.textContent = label[d] ?? `Δ = ${d}`;
    col.append(h);
    for (const [who, list] of [["exact", v.exact], ["transformer", v.model]]) {
      const lab = document.createElement("p"); lab.className = "g2-who"; lab.textContent = who === "exact" ? "Exact ground state" : "Drawn by the transformer";
      const strip = document.createElement("div"); strip.className = "g2-strip";
      list.forEach((b) => strip.append(photo(b)));
      col.append(lab, strip);
    }
    box.append(col);
  }
}

// ---------- charts ----------
function chart(el, make) {
  const draw = () => el.replaceChildren(make(Math.max(260, el.clientWidth), sizing(el)));
  draw();
  let w = el.clientWidth;
  new ResizeObserver(() => { if (Math.abs(el.clientWidth - w) > 4) { w = el.clientWidth; draw(); } }).observe(el);
}
const ax = (label, o = {}) => ({ label, labelAnchor: "center", labelArrow: "none", ...o });
const frame = (z, h, left = 54) => ({ height: z.h(h), style: z.style, marginLeft: z.m(left), marginBottom: z.m(42), marginRight: z.m(14), marginTop: z.m(20) });
const shade = () => Plot.rectX([{}], { x1: w0 - 0.05, x2: w1 + 0.05, fill: "#ECEAF7" });

// Figure 2: KL against Delta
chart($("plot-g2kl"), (width, z) => {
  const win = rows.filter((r) => r.s === "window"), worst = win.reduce((a, b) => (b.KL > a.KL ? b : a));
  return Plot.plot({
    width, ...frame(z, 280),
    x: ax("Detuning Δ / Ω", { domain: [-1.1, 5.1] }),
    y: { type: "log", label: "KL from the exact answer", labelAnchor: "center", labelArrow: "none", grid: true, tickFormat: pow10, domain: [5e-5, 3], ticks: [1e-4, 1e-3, 1e-2, 1e-1, 1] },
    marks: [
      shade(),
      Plot.text(["no training photos"], { x: (w0 + w1) / 2, frameAnchor: "top", dy: 4 * z.k, fill: VIOLET, fontWeight: 600 }),
      Plot.dot(rows.filter((r) => r.hKL != null), { x: "d", y: "hKL", symbol: "square", r: 3.5 * z.k, fill: COL.hist }),
      Plot.line(rows, { x: "d", y: "KL", stroke: COL.model, strokeWidth: 1.8 * z.k, clip: true }),
      Plot.dot(rows, { x: "d", y: "KL", r: 2.4 * z.k, fill: COL.model, clip: true }),
      Plot.text([`worst without photos: ${worst.KL.toFixed(3)} at Δ = ${worst.d.toFixed(1)}`], { x: w1 + 0.2, y: 0.012, textAnchor: "start", fill: INK, fontWeight: 600, lineWidth: width < 560 ? 11 : 40 }),
      Plot.tip(rows, Plot.pointerX({ x: "d", y: "KL", ...z.tip, title: (r) => `Δ = ${r.d.toFixed(1)} (${r.s === "train" ? "trained" : r.s === "window" ? "no photos" : r.s === "points" ? "held out" : "past the training range"})\ntransformer KL ${r.KL.toFixed(4)}, F ${r.F.toFixed(4)}` + (r.hKL != null ? `\nhistogram KL ${r.hKL.toFixed(4)}` : "") })),
    ],
  });
});

// Figure 3: the checkerboard order parameter
chart($("plot-g2m"), (width, z) => Plot.plot({
  width, ...frame(z, 260),
  x: ax("Detuning Δ / Ω", { domain: [-1.1, 5.1] }),
  y: ax("⟨M²⟩, checkerboard order", { grid: true }),
  marks: [
    shade(),
    Plot.line(rows, { x: "d", y: "M2", stroke: INK, strokeWidth: 1.6 * z.k }),
    Plot.dot(rows, { x: "d", y: "M2m", r: 3 * z.k, fill: COL.model }),
    Plot.tip(rows, Plot.pointerX({ x: "d", y: "M2", ...z.tip, title: (r) => `Δ = ${r.d.toFixed(1)}\nexact ${r.M2.toFixed(4)}, transformer ${r.M2m.toFixed(4)}` })),
  ],
}));
