// A quantum circuit drawn as SVG: one wire per qubit (data on qubit 1), gates left to right.
// Used by the circuit builder (Figure 6) and the live agent (Figure 8).
const SVGNS = "http://www.w3.org/2000/svg", INK = "#1C2230", SOFT = "#4F596C", VIOLET = "#5B34D6";
const SUB = "₀₁₂₃₄₅₆₇₈₉";
const el = (tag, attrs, parent, text = null) => {
  const e = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (text !== null) e.textContent = text;
  parent.append(e);
  return e;
};

// seq: [{kind, a, b}]; hot: index of a gate to draw in violet; ctrl: wire of a pending CNOT
// control; onWire(q): makes each wire a click target, with label(q) for screen readers.
export function drawCircuit(svg, n, seq, { hot = -1, ctrl = null, onWire = null, label = null, minCols = 12, DX = 50, DY = 42 } = {}) {
  const X0 = 92, Y0 = 34, wireY = (q) => Y0 + q * DY;
  const cols = Math.max(minCols, seq.length + 2), W = X0 + cols * DX + 10, H = Y0 + (n - 1) * DY + 30;
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.style.minWidth = `${Math.min(W, 1100) * 0.62}px`;
  svg.replaceChildren();
  for (let q = 0; q < n; q++) {
    const y = wireY(q);
    el("text", { x: 8, y: y + 1, "dominant-baseline": "middle", "font-size": 14, fill: SOFT, "font-weight": 600 }, svg, `q${SUB[q + 1]}`);
    el("text", { x: 36, y: y + 1, "dominant-baseline": "middle", "font-size": 15, fill: INK }, svg, q ? "|0⟩" : "|ψ⟩");
    el("line", { x1: 66, y1: y, x2: W - 6, y2: y, stroke: q === 0 ? INK : "#8F98AA", "stroke-width": 1.5 }, svg);
  }
  seq.forEach((g, i) => {
    const x = X0 + i * DX + DX / 2, col = i === hot ? VIOLET : INK;
    if (g.kind === "CNOT") {
      el("line", { x1: x, y1: wireY(g.a), x2: x, y2: wireY(g.b), stroke: col, "stroke-width": 1.8 }, svg);
      el("circle", { cx: x, cy: wireY(g.a), r: 5.5, fill: col }, svg);
      el("circle", { cx: x, cy: wireY(g.b), r: 12, fill: "#fff", stroke: col, "stroke-width": 1.8 }, svg);
      el("line", { x1: x - 12, y1: wireY(g.b), x2: x + 12, y2: wireY(g.b), stroke: col, "stroke-width": 1.8 }, svg);
      el("line", { x1: x, y1: wireY(g.b) - 12, x2: x, y2: wireY(g.b) + 12, stroke: col, "stroke-width": 1.8 }, svg);
    } else {
      el("rect", { x: x - 15, y: wireY(g.a) - 15, width: 30, height: 30, rx: 3, fill: i === hot ? "#E9E3FB" : "#fff", stroke: col, "stroke-width": 1.8 }, svg);
      el("text", { x, y: wireY(g.a) + 1, "text-anchor": "middle", "dominant-baseline": "middle", "font-size": 16, "font-weight": 700, fill: col }, svg, g.kind);
    }
  });
  if (ctrl !== null) {
    const x = X0 + seq.length * DX + DX / 2;
    el("circle", { cx: x, cy: wireY(ctrl), r: 6, fill: VIOLET }, svg);
    el("text", { x: x + 12, y: wireY(ctrl) - 10, "font-size": 12, fill: VIOLET }, svg, "control");
  }
  if (onWire) for (let q = 0; q < n; q++) {
    const r = el("rect", { x: 60, y: wireY(q) - DY / 2, width: W - 60, height: DY, fill: "transparent", class: "wire-hit", tabindex: 0, role: "button", "aria-label": label ? label(q) : `Qubit ${q + 1}` }, svg);
    r.addEventListener("click", () => onWire(q));
    r.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onWire(q); } });
  }
}
