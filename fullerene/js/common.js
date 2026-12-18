// Shared by the C₆₀ page's scripts: data loading (each file fetched once), chart helpers on
// Observable Plot with the QEC page's sizing (../../qec/js/chartkit.js), number formats, and
// a few colors.
import { Plot, COL, pow10 } from "../../assets/plot.js";
import { sizing } from "../../qec/js/chartkit.js";
export { Plot, COL, pow10, sizing };

const cache = new Map();
export const get = (f) => {
  if (!cache.has(f)) cache.set(f, fetch(new URL(`../data/${f}`, import.meta.url)).then((r) => r.json()));
  return cache.get(f);
};
export const $ = (id) => document.getElementById(id);
export const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

// colors: the three searches, the target, and the three energy models
export const C = { ms: COL.model, an: COL.hist, ga: COL.prod, target: COL.red, ink: COL.exact, off: "#C9CED8", soft: "#8A93A6",
  tb: COL.model, xtb: COL.hist, pbe: COL.prod, ir: COL.model, raman: COL.hist, silent: "#B8C0CE", excited: "#5B34D6" };

// numbers
export const minus = (s) => String(s).replace(/^-/, "−");
export const n0 = (v) => Math.round(v).toLocaleString("en-US");
export const fx = (v, d = 3) => minus((+v).toFixed(d));
export const signed = (v, d = 2) => (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(d);
export const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
export const median = (a) => { const s = [...a].sort((x, y) => x - y), n = s.length; return n % 2 ? s[n >> 1] : (s[n / 2 - 1] + s[n / 2]) / 2; };
export const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;

// a chart: drawn at the element's width now, and again when the width changes; el._chartDraw
// redraws it on demand (a figure's controls call it)
export function chart(el, make) {
  const draw = () => {
    const node = make(Math.max(260, el.clientWidth), sizing(el));
    el.replaceChildren(node);
    el.dispatchEvent(new CustomEvent("drawn", { detail: node }));
  };
  draw();
  el._chartDraw = draw;
  let w = el.clientWidth;
  new ResizeObserver(() => { if (Math.abs(el.clientWidth - w) > 4) { w = el.clientWidth; draw(); } }).observe(el);
  return draw;
}
const decades = ([a, b]) => { const t = []; for (let k = Math.ceil(Math.log10(a) - 1e-9); k <= Math.floor(Math.log10(b) + 1e-9); k++) t.push(10 ** k); return t; };
export const logAxis = (label, domain, o = {}) => ({ type: "log", label, domain, labelAnchor: "center", labelArrow: "none", tickFormat: pow10, ticks: decades(domain), ...o });
export const linAxis = (label, o = {}) => ({ label, labelAnchor: "center", labelArrow: "none", ...o });
export const frame = (z, height, o = {}) => ({ height: z.h(height), style: z.style, marginLeft: z.m(o.left ?? 52), marginBottom: z.m(o.bottom ?? 42), marginRight: z.m(o.right ?? 14), marginTop: z.m(o.top ?? 20) });

// simple cycles of 3 to 7 atoms in the bond graph, each once (as structures.rings in Python)
export function rings(nAtoms, bonds, sizes = [5, 6, 7]) {
  const nbr = Array.from({ length: nAtoms }, () => []);
  for (const [a, b] of bonds) { nbr[a].push(b); nbr[b].push(a); }
  const nmax = Math.max(...sizes), found = Object.fromEntries(sizes.map((s) => [s, new Map()]));
  const walk = (path) => {
    for (const b of nbr[path.at(-1)]) {
      if (b === path[0] && found[path.length]) found[path.length].set([...path].sort((x, y) => x - y).join(","), [...path]);
      else if (b > path[0] && !path.includes(b) && path.length < nmax) walk([...path, b]);
    }
  };
  for (let a = 0; a < nAtoms; a++) walk([a]);
  return Object.fromEntries(sizes.map((s) => [s, [...found[s].values()]]));
}
export const degrees = (nAtoms, bonds) => { const d = new Array(nAtoms).fill(0); for (const [a, b] of bonds) { d[a]++; d[b]++; } return d; };

// a set of buttons that pick one item; returns a function that marks the chosen one
export function choices(box, labels, onPick) {
  const buttons = labels.map((label, k) => {
    const b = document.createElement("button");
    b.type = "button"; b.textContent = label;
    b.addEventListener("click", () => onPick(k));
    box.append(b);
    return b;
  });
  return (k) => buttons.forEach((b, i) => b.setAttribute("aria-pressed", i === k));
}

// run f when el first comes near the screen
export function whenNear(el, f) {
  const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); f(); } }, { rootMargin: "400px" });
  io.observe(el);
}
