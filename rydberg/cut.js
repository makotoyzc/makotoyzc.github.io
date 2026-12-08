// Cut the chain anywhere: drag the cut between two atoms and compare the Schmidt
// decomposition of the exact state with that of the transformer's state sqrt(q).
import { schmidt, profile } from "./js/rydberg_schmidt.js";
import { solve } from "./solver.js";
import { chart, COL } from "../assets/plot.js";

const NS = "http://www.w3.org/2000/svg";
const VIOLET = "#5B34D6", INK = "#1C2230";

export function mountCut(root, { ch, setTag, peak }) {   // peak: largest exact half-chain S over all Δ
  const N = ch.N, K = 10;                            // Schmidt weights shown
  const svg = root.querySelector("svg"), read = root.querySelector("[data-read]");
  const slider = root.querySelector("[data-delta]"), out = root.querySelector("[data-dv]"), tag = root.querySelector(".tag");
  const W = root.clientWidth < 600 ? 600 : 960, x0 = 40, dx = (W - 2 * x0) / (N - 1), y = 52;   // phones: bigger atoms
  svg.setAttribute("viewBox", `0 0 ${W} 112`);
  const el = (tag, a = {}, parent = svg, text) => {
    const e = document.createElementNS(NS, tag);
    for (const k in a) e.setAttribute(k, a[k]);
    if (text != null) e.textContent = text;
    parent.appendChild(e);
    return e;
  };
  const sides = [el("rect", { y: 14, height: 76, rx: 6, fill: "#E4EEF7" }), el("rect", { y: 14, height: 76, rx: 6, fill: "#F1ECFC" })];
  const dots = [];
  for (let i = 0; i < N; i++) {
    const cx = x0 + i * dx;
    el("circle", { cx, cy: y, r: 13, fill: "#fff", stroke: "#B8C0CE", "stroke-width": 1.2 });
    dots.push(el("circle", { cx, cy: y, r: 13, fill: VIOLET, opacity: 0 }));
    el("text", { x: cx, y: 106, "text-anchor": "middle", "font-family": "Source Sans 3, sans-serif", "font-size": 13, fill: "#4F596C" }, svg, i + 1);
  }
  const handle = el("g", { class: "cut-handle", tabindex: 0, role: "slider", "aria-label": "Position of the cut", "aria-valuemin": 1, "aria-valuemax": N - 1 });
  el("line", { y1: 4, y2: 96, stroke: INK, "stroke-width": 2, "stroke-dasharray": "6 4" }, handle);
  el("rect", { x: -9, y: 0, width: 18, height: 100, fill: "transparent" }, handle);
  el("circle", { cy: 4, r: 7, fill: INK }, handle);

  let cut = Math.floor(N / 2), d = +slider.value, st = null, req = 0;
  const pE = { el: root.querySelector("[data-plot-l]") }, pS = { el: root.querySelector("[data-plot-s]") };

  function place() {
    const xc = x0 + (cut - 0.5) * dx;
    handle.setAttribute("transform", `translate(${xc},0)`);
    handle.setAttribute("aria-valuenow", cut);
    handle.setAttribute("aria-valuetext", `${cut} atoms on the left`);
    sides[0].setAttribute("x", x0 - 24); sides[0].setAttribute("width", xc - (x0 - 24) - 6);
    sides[1].setAttribute("x", xc + 6); sides[1].setAttribute("width", W - x0 + 24 - xc - 6);
  }

  function render() {
    place();
    if (!st) return;
    const se = schmidt(ch, st.psiE, cut), sm = schmidt(ch, st.psiM, cut);
    const ks = Array.from({ length: K }, (_, k) => k + 1);
    const pad = (a) => ks.map((_, k) => (k < a.length && a[k] > 1e-12 ? a[k] : null));
    chart(pE.el, { x: ks, logY: true, xLabel: "k", xName: "k", height: 230, talkHeight: 190, yLabel: "Schmidt weight λₖ²", marginLeft: 52,
      layers: [{ y: pad(se.lambda2), color: COL.exact, dash: "4,3", dots: true, label: "exact" },
               { y: pad(sm.lambda2), color: COL.model, dotsOnly: true, r: 3.5, label: "transformer" }] });
    const cuts = Array.from({ length: N - 1 }, (_, k) => k + 1);
    const top = 1.1 * Math.max(...st.profE, ...st.profM);
    chart(pS.el, { x: cuts, xLabel: "atoms left of the cut", xName: "cut", height: 230, talkHeight: 190, yLabel: "S (nats)", marginLeft: 52, vlines: [cut], yDomain: [0, top],
      layers: [{ y: Array.from(st.profE), color: COL.exact, dash: "4,3", label: "exact" },
               { y: Array.from(st.profM), color: COL.model, dotsOnly: true, r: 3.5, label: "transformer" }] });
    // same yardstick as the Python check: the error over the peak of S across all Δ
    const diff = Math.abs(sm.S - se.S), ref = peak ?? Math.max(...st.profE);
    read.textContent = `Cut after atom ${cut}: entanglement S = ${se.S.toFixed(4)} exact, ${sm.S.toFixed(4)} transformer, `
      + `a difference of ${diff.toFixed(4)} nats (${(100 * diff / ref).toFixed(1)} % of the ${ref.toFixed(2)} peak of S over all Δ). `
      + `Largest Schmidt weight ${se.lambda2[0].toFixed(4)} exact, ${sm.lambda2[0].toFixed(4)} transformer.`;
  }

  async function load() {
    const my = ++req;
    out.textContent = `Δ = ${d.toFixed(2)}`; setTag(tag, d);
    const r = await solve(d);
    if (my !== req) return;
    const psiE = Float64Array.from(r.p, Math.sqrt), psiM = Float64Array.from(r.q, Math.sqrt);
    const n = new Array(N).fill(0);
    ch.states.forEach((s, k) => { for (let i = 0; i < N; i++) if ((s >> i) & 1) n[i] += r.p[k]; });
    dots.forEach((c, i) => c.setAttribute("opacity", n[i].toFixed(3)));
    st = { psiE, psiM, profE: profile(ch, psiE), profM: profile(ch, psiM) };
    render();
  }

  // drag anywhere on the chain, or use the arrow keys on the cut
  const toCut = (ev) => {
    const r = svg.getBoundingClientRect(), xv = ((ev.clientX - r.left) / r.width) * W;
    const c = Math.min(N - 1, Math.max(1, Math.round((xv - x0) / dx + 0.5)));
    if (c !== cut) { cut = c; render(); }
  };
  let dragging = false;
  svg.addEventListener("pointerdown", (e) => { dragging = true; svg.setPointerCapture(e.pointerId); toCut(e); });
  svg.addEventListener("pointermove", (e) => dragging && toCut(e));
  svg.addEventListener("pointerup", () => (dragging = false));
  svg.addEventListener("pointercancel", () => (dragging = false));
  handle.addEventListener("keydown", (e) => {
    const step = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key];
    if (step) { e.preventDefault(); cut = Math.min(N - 1, Math.max(1, cut + step)); render(); }
  });
  let timer = 0;
  slider.addEventListener("input", () => {
    d = Math.round(+slider.value * 20) / 20; out.textContent = `Δ = ${d.toFixed(2)}`; setTag(tag, d);
    clearTimeout(timer); timer = setTimeout(load, 120);
  });
  place();
  new IntersectionObserver(([e], obs) => { if (e.isIntersecting) { obs.disconnect(); load(); } }, { rootMargin: "300px" }).observe(root);
}
