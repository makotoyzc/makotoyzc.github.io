// The blockade, hands on: click atoms to excite them. A neighbor of an excited atom
// cannot be excited; the page says which atom blocks it.
const NS = "http://www.w3.org/2000/svg";
const VIOLET = "#5B34D6", SOFT_V = "#E9E3FB", GREY = "#7884A0";

export function mountBlockade(root, N = 11) {
  const svg = root.querySelector("svg"), read = root.querySelector("[data-read]");
  const x0 = 34, dx = (640 - 2 * x0) / (N - 1), y = 78;
  svg.setAttribute("viewBox", "0 0 640 150"); svg.style.maxWidth = "52rem";
  const el = (tag, a = {}, parent = svg, text) => {
    const e = document.createElementNS(NS, tag);
    for (const k in a) e.setAttribute(k, a[k]);
    if (text != null) e.textContent = text;
    parent.appendChild(e);
    return e;
  };
  const halos = el("g"), beams = el("g"), atomsG = el("g");
  const x = new Array(N).fill(0);
  x[Math.floor(N / 2)] = 1;
  const atoms = [];
  for (let i = 0; i < N; i++) {
    const cx = x0 + i * dx;
    el("line", { x1: cx, y1: 24, x2: cx, y2: 132, stroke: "#E3E7EE", "stroke-width": 9, "stroke-linecap": "round" }, beams);
    const outer = el("g", { class: "atom", transform: `translate(${cx},${y})`, tabindex: 0, role: "button" }, atomsG);
    const g = el("g", {}, outer);                               // the part that shakes
    el("circle", { r: 22, fill: "transparent" }, g);          // bigger click target
    const halo = el("circle", { r: 18, fill: "rgba(91,52,214,0.18)" }, g);
    const dot = el("circle", { r: 7 }, g);
    el("text", { y: 66, "text-anchor": "middle", "font-family": "Source Sans 3, sans-serif", "font-size": 12, fill: "#4F596C" }, g, i + 1);
    atoms.push({ g: outer, inner: g, halo, dot, cx });
  }
  const fmt = (n) => n.toLocaleString("en-US");
  const fib = [1, 2]; while (fib.length <= N) fib.push(fib.at(-1) + fib.at(-2));   // allowed strings of n atoms = fib[n]

  function render(msg) {
    halos.replaceChildren();
    for (let i = 0; i < N; i++) if (x[i]) {
      el("circle", { cx: atoms[i].cx, cy: y, r: dx * 1.3, fill: "rgba(91,52,214,0.05)", stroke: VIOLET, "stroke-dasharray": "5 5", "stroke-width": 1.2 }, halos);
    }
    atoms.forEach((a, i) => {
      const blocked = !x[i] && (x[i - 1] || x[i + 1]);
      a.halo.setAttribute("opacity", x[i] ? 1 : 0);
      a.dot.setAttribute("r", x[i] ? 10 : 7);
      a.dot.setAttribute("fill", x[i] ? VIOLET : blocked ? SOFT_V : "#fff");
      a.dot.setAttribute("stroke", x[i] ? VIOLET : blocked ? "#B9A8F0" : GREY);
      a.dot.setAttribute("stroke-width", 1.5);
      a.g.setAttribute("aria-pressed", x[i] ? "true" : "false");
      a.g.setAttribute("aria-label", `Atom ${i + 1}, ${x[i] ? "excited" : blocked ? "blocked" : "not excited"}`);
    });
    const n = x.reduce((s, v) => s + v, 0);
    read.textContent = msg ?? `${n} of ${N} atoms excited, written ${x.join("")}. With the blockade, ${N} atoms have ${fmt(fib[N])} allowed photos instead of ${fmt(2 ** N)}.`;
  }

  function toggle(i) {
    if (!x[i] && (x[i - 1] || x[i + 1])) {
      const j = x[i - 1] ? i - 1 : i + 1;
      const a = atoms[i].inner;
      a.classList.remove("shake"); void a.getBBox(); a.classList.add("shake");
      render(`Atom ${i + 1} is inside the blockade radius of atom ${j + 1}, so the laser cannot excite it.`);
      return;
    }
    x[i] ^= 1;
    render();
  }
  atoms.forEach((a, i) => {
    a.g.addEventListener("click", () => toggle(i));
    a.g.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(i); } });
  });
  root.querySelector("[data-clear]").addEventListener("click", () => { x.fill(0); render(); });
  root.querySelector("[data-dense]").addEventListener("click", () => { x.forEach((_, i) => (x[i] = i % 2 === 0 ? 1 : 0)); render(); });
  render();
}
