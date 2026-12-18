// Figure 6: inside the trained agent. The page runs the real policy network (weights from
// data/step5_n5_c_A_bonus1_s0.pt, exported by export_web.py) on the current code and shows
// how likely it is to play each move. Click a cell to make a move yourself.
import * as B from "./js/bits.js";
import { drawCircuit } from "./js/circuit.js";

const $ = (id) => document.getElementById(id);
const SUP = { "-": "⁻", 0: "⁰", 1: "¹", 2: "²", 3: "³", 4: "⁴", 5: "⁵", 6: "⁶", 7: "⁷", 8: "⁸", 9: "⁹" };
const pow = (x) => "10" + String(Math.round(Math.log10(x))).split("").map((c) => SUP[c]).join("");
const pol = await fetch("data/policy_n5.json").then((r) => r.json());
const n = pol.n, T = pol.T_max;
const f32 = (b64) => { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return new Float32Array(u.buffer); };
const L = pol.layers.map((l) => ({ W: f32(l.W), b: f32(l.b), out: l.shape[0], inp: l.shape[1] }));
const dense = (l, x, relu) => {
  const y = new Float32Array(l.out);
  for (let o = 0; o < l.out; o++) { let s = l.b[o]; const off = o * l.inp; for (let i = 0; i < l.inp; i++) s += l.W[off + i] * x[i]; y[o] = relu && s < 0 ? 0 : s; }
  return y;
};
// the actions, in the order of paulis.actions(5) plus STOP
const ACT = pol.actions.map((s) => (s === "STOP" ? { kind: "STOP" } : s.startsWith("CNOT") ? { kind: "CNOT", a: +s[4] - 1, b: +s[5] - 1 } : { kind: s[0], a: +s[1] - 1 }));
function forward(code, t) {
  const x = new Float32Array(L[0].inp);
  let k = 0;
  for (const row of code) for (const v of row) x[k++] = v;
  x[k] = (T - t) / T;
  const h = dense(L[1], dense(L[0], x, true), true);
  const logits = dense(L[2], h, false), v = dense(L[3], h, false)[0];
  const m = Math.max(...logits), e = logits.map((z) => Math.exp(z - m)), s = e.reduce((a, b) => a + b, 0);
  return { logits, v, p: Array.from(e, (z) => z / s) };
}

const pairs = B.errorPairs(n, pol.p, pol.eta), K0 = B.score(B.startCode(n), pairs).K;
const codeOf = (seq) => { let M = B.startCode(n); for (const g of seq) M = B.applyGate(M, g); return B.canonical(M); };

// check the page's forward pass against PyTorch along the agent's own game
{
  let seq = [], worst = 0;
  pol.greedy.forEach((st, t) => {
    const { logits } = forward(codeOf(seq), t);
    st.logits.forEach((z, i) => { worst = Math.max(worst, Math.abs(z - logits[i])); });
    const a = ACT[pol.actions.indexOf(st.action)];
    if (a.kind !== "STOP") seq.push(a);
  });
  window.__policyCheck = { maxLogitDiff: worst, steps: pol.greedy.length };
}

// ---- the figure ----
let seq = [], stopped = false, mine = [], timer = null;
const grid = $("pol-grid");
const cells = new Map();                 // action index -> button
{
  const add = (node) => grid.append(node);
  const head = (t, cls = "ph") => { const d = document.createElement("div"); d.className = cls; d.textContent = t; add(d); };
  head(""); for (let q = 1; q <= n; q++) head(`q${"₀₁₂₃₄₅"[q]}`);
  const cell = (i) => {
    const b = document.createElement("button");
    b.type = "button"; b.className = "pc";
    b.addEventListener("click", () => { stopPlay(); play(i, true); });
    cells.set(i, b); add(b);
  };
  const blank = () => { const d = document.createElement("div"); d.className = "pc none"; add(d); };
  head("H", "pr"); for (let q = 0; q < n; q++) cell(ACT.findIndex((a) => a.kind === "H" && a.a === q));
  head("S", "pr"); for (let q = 0; q < n; q++) cell(ACT.findIndex((a) => a.kind === "S" && a.a === q));
  for (let c = 0; c < n; c++) {
    head(c === 0 ? "CNOT from q₁" : `from q${"₀₁₂₃₄₅"[c + 1]}`, "pr");
    for (let t = 0; t < n; t++) (c === t ? blank() : cell(ACT.findIndex((a) => a.kind === "CNOT" && a.a === c && a.b === t)));
  }
  head("STOP", "pr"); cell(ACT.findIndex((a) => a.kind === "STOP"));
}
const done = () => { const K = B.score(codeOf(seq), pairs).K; return stopped || K === 0 || seq.length + (stopped ? 1 : 0) >= T; };
function show() {
  const code = codeOf(seq), { K } = B.score(code, pairs), t = seq.length + (stopped ? 1 : 0);
  drawCircuit($("pol-svg"), n, seq, { hot: seq.length - 1, minCols: 12 });
  B.drawGrid($("pol-code"), code.map(B.toStr));
  $("pol-meter").style.width = `${((100 * K) / K0).toFixed(1)}%`;
  const over = done();
  const { p, v } = forward(code, t);
  let best = 0;
  p.forEach((x, i) => { if (x > p[best]) best = i; });
  cells.forEach((b, i) => {
    const x = p[i], a = Math.max(0, Math.min(1, (Math.log10(Math.max(x, 1e-12)) + 8) / 8));   // log shading, 10⁻⁸ to 1
    b.style.background = over ? "#F1F3F6" : `rgba(91, 52, 214, ${(0.03 + 0.97 * a ** 1.6).toFixed(3)})`;
    b.style.color = !over && a > 0.72 ? "#fff" : "#1C2230";
    b.textContent = over ? "" : x >= 0.995 ? "99+" : x >= 0.01 ? `${Math.round(100 * x)} %` : x >= 1e-8 ? pow(x) : "";
    b.classList.toggle("best", !over && i === best);
    b.disabled = over;
    b.setAttribute("aria-label", `${pol.actions[i]}: probability ${(100 * x).toFixed(1)} %`);
  });
  const name = pol.actions[best];
  const lastMine = mine.length && mine[mine.length - 1] === seq.length - 1;
  let msg = `<b>Gate ${seq.length} of at most ${T}</b> · K = ${K === 0 ? "0" : K.toPrecision(3)} (${((100 * K) / K0).toFixed(1)} % of the start). `;
  if (K === 0) msg += `<span class="ok">A perfect code after ${seq.length} gates${mine.length ? `, ${mine.length} of them yours` : ""}.</span>`;
  else if (stopped) msg += "Stopped.";
  else if (seq.length >= T) msg += "Out of gates.";
  else msg += `${lastMine ? "You moved. " : ""}The network puts <b>${p[best] > 0.999 ? "over 99.9" : (100 * p[best]).toFixed(p[best] > 0.995 ? 1 : 0)} %</b> on <b>${name}</b>. Its critic expects <b>${v.toFixed(2)}</b> more reward`
    + (v > 0.9 ? ", so it expects to finish the code and earn the +1 bonus." : ": it does not expect to finish from here.");
  $("pol-read").innerHTML = msg;
  $("pol-circ").innerHTML = seq.length ? `Circuit: ${seq.map((g, i) => (mine.includes(i) ? `<span class="mine">${B.label(g)}</span>` : `<b>${B.label(g)}</b>`)).join(" · ")}` : "Circuit: no gates yet.";
  $("pol-step").disabled = over;
  $("pol-play").disabled = over && !timer;
}
function play(i, byUser = false) {
  if (done()) return;
  const a = ACT[i];
  if (a.kind === "STOP") stopped = true; else { seq.push(a); if (byUser) mine.push(seq.length - 1); }
  show();
}
const agentMove = () => { const code = codeOf(seq), { p } = forward(code, seq.length); let best = 0; p.forEach((x, i) => { if (x > p[best]) best = i; }); play(best); };
const stopPlay = () => { clearInterval(timer); timer = null; $("pol-play").textContent = "Let the agent finish"; };
$("pol-step").addEventListener("click", () => { stopPlay(); agentMove(); });
$("pol-play").addEventListener("click", () => {
  if (timer) return stopPlay();
  $("pol-play").textContent = "Pause";
  timer = setInterval(() => { if (done()) { stopPlay(); return show(); } agentMove(); if (done()) { stopPlay(); show(); } }, matchMedia("(prefers-reduced-motion: reduce)").matches ? 200 : 900);
});
$("pol-reset").addEventListener("click", () => { stopPlay(); seq = []; stopped = false; mine = []; show(); });
show();
