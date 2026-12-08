// Shared chart helper on Observable Plot: one plot style for every page.
// Colors are matplotlib's defaults, so the charts match the PNG figures in the repo.
import * as Plot from "./vendor/plot.js";   // Observable Plot 0.6.17 + d3, bundled by tools/vendor.sh
export { Plot };

export const COL = {
  model: "#1f77b4", hist: "#ff7f0e", prod: "#2ca02c", red: "#d62728", purple: "#9467bd",
  exact: "#1C2230", gap: "#E8EBF0", out: "#F6E7E7", grid: "#E3E7EE",
};

// log-axis labels: only powers of ten, written 10⁻³
const SUP = { "-": "⁻", 0: "⁰", 1: "¹", 2: "²", 3: "³", 4: "⁴", 5: "⁵", 6: "⁶", 7: "⁷", 8: "⁸", 9: "⁹" };
export const pow10 = (v) => {
  const e = Math.log10(v);
  if (Math.abs(e - Math.round(e)) > 1e-9) return "";
  const k = Math.round(e);
  return k === 0 ? "1" : k === 1 ? "10" : "10" + String(k).split("").map((c) => SUP[c]).join("");
};

const fmt = (v) => (v == null || !isFinite(v) ? "–" : Math.abs(v) >= 1e-3 && Math.abs(v) < 1e4 ? (+v.toPrecision(4)).toString() : v.toExponential(2));

// layers: [{ y: number[] | {mean, lo, hi}, color, dash, label, dots, width, x }]
// shade: [{ from, to, fill }] vertical bands; vlines: x positions of thin dashed lines
export function chart(el, o) {
  const draw = () => {
    const talk = !!el.closest("#talk");               // on a slide: taller, larger text
    const k = talk ? +getComputedStyle(document.documentElement).getPropertyValue("--talk-k") || 1 : 1;
    const grow = talk ? Math.min(1.3, Math.max(1, innerHeight / k / 820)) : 1;
    const width = Math.max(260, el.clientWidth);
    const marks = [];
    for (const s of o.shade ?? []) marks.push(Plot.rectX([s], { x1: "from", x2: "to", fill: s.fill ?? COL.gap }));
    for (const v of o.vlines ?? []) marks.push(Plot.ruleX([v], { stroke: "#9AA3B5", strokeDasharray: "3,3", strokeWidth: 1 }));
    if (o.hline != null) marks.push(Plot.ruleY([o.hline], { stroke: "#9AA3B5", strokeWidth: 1 }));
    const wide = (o.x).map((x, i) => ({ x }));
    for (const L of o.layers) {
      const xs = L.x ?? o.x;
      const band = L.y && L.y.mean;
      const ys = band ? L.y.mean : L.y;
      // missing or (on a log axis) non-positive values become NaN, which Plot draws as gaps
      const ok = (v) => (v == null || (o.logY && v <= 0) ? NaN : v);
      const rows = xs.map((x, i) => ({ x, y: ok(ys[i]), lo: band ? ok(L.y.lo[i]) : NaN, hi: band ? ok(L.y.hi[i]) : NaN }));
      if (band && !L.noBand) marks.push(Plot.areaY(rows, { x: "x", y1: "lo", y2: "hi", fill: L.color, fillOpacity: 0.2, curve: L.curve ?? "linear" }));
      if (!L.dotsOnly) marks.push(Plot.lineY(rows, { x: "x", y: "y", stroke: L.color, strokeWidth: (L.width ?? 1.8) * k, strokeDasharray: L.dash, curve: L.curve ?? "linear" }));
      if (L.dots || L.dotsOnly) marks.push(Plot.dot(rows, { x: "x", y: "y", fill: L.color, r: (L.r ?? 2.6) * k, symbol: L.symbol ?? "circle" }));
      if (!L.x) ys.forEach((y, i) => (wide[i][L.label] = y));
    }
    marks.forEach((m) => (m.clip = "frame"));          // data marks stay inside the frame; tips may not
    const first = o.layers.find((L) => !L.x);
    if (first && o.tip !== false) {
      const ykey = first.label;
      marks.push(Plot.ruleX(wide, Plot.pointerX({ x: "x", stroke: "#9AA3B5", strokeWidth: 1 })));
      marks.push(Plot.tip(wide.filter((r) => r[ykey] != null && (!o.logY || r[ykey] > 0)), Plot.pointerX({
        x: "x", y: ykey, fontSize: (talk ? 15 : 12) * k, fontFamily: "Source Sans 3, sans-serif",
        title: (r) => [`${o.xName ?? "Δ"} = ${fmt(r.x)}`, ...o.layers.filter((L) => !L.x && r[L.label] != null).map((L) => `${L.label}: ${fmt(r[L.label])}`)].join("\n"),
      })));
    }
    // log axes: one tick per power of ten across the data
    let yTicks = o.yTicks, yDomain = o.yDomain;
    if (o.logY && !yTicks) {
      const vals = o.layers.flatMap((L) => (L.y.mean ? [...L.y.mean, ...L.y.lo, ...L.y.hi] : L.y)).filter((v) => v > 0);
      const lo = Math.floor(Math.log10(Math.min(...vals))), hi = Math.ceil(Math.log10(Math.max(...vals)));
      const step = hi - lo > 6 ? 2 : 1;                 // every other decade on tall ranges
      yTicks = Array.from({ length: Math.floor((hi - lo) / step) + 1 }, (_, k) => 10 ** (hi - k * step));
      yDomain ??= [10 ** lo, 10 ** hi];                // whole decades, so every tick is inside
    }
    const svg = Plot.plot({
      width, height: Math.round(((talk ? o.talkHeight : undefined) ?? o.height ?? 280) * grow * k),
      marginLeft: Math.round(((o.marginLeft ?? 56) + (talk ? 10 : 0)) * k),
      marginBottom: Math.round((talk ? 48 : 42) * k), marginRight: Math.round(14 * k), marginTop: k === 1 ? undefined : Math.round(20 * k),
      style: { fontFamily: "Source Sans 3, sans-serif", fontSize: talk ? `${16 * k}px` : "13px", color: "#1C2230", background: "transparent" },
      x: { label: o.xLabel ?? "Δ / Ω", labelAnchor: "center", labelArrow: "none", domain: o.xDomain, grid: false },
      y: { label: o.yLabel, labelAnchor: "center", labelArrow: "none", type: o.logY ? "log" : "linear", domain: yDomain, grid: true, tickFormat: o.yTickFormat ?? (o.logY ? pow10 : undefined), ticks: yTicks },
      marks,
    });
    el.replaceChildren(svg);
  };
  draw();
  el._chartDraw = draw;                              // talk.js redraws after moving a figure
  let w = el.clientWidth;
  el._chartObserver?.disconnect();                   // one observer per element, even when redrawn often
  el._chartObserver = new ResizeObserver(() => { if (Math.abs(el.clientWidth - w) > 4) { w = el.clientWidth; draw(); } });
  el._chartObserver.observe(el);
  return { redraw: draw };
}
