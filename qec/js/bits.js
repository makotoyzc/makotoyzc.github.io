// Pauli strings as bits and Clifford gates as bit moves: the same rules as paulis.py and kl.py.
// A Pauli string on n qubits is 2n bits, x bits then z bits: X = (1|0), Z = (0|1), Y = (1|1).
// Signs and phases are dropped. A code with one logical qubit is an array of n - 1 such rows.

export const LETTERS = "IXZY";                       // index x + 2z
export const fromStr = (s) => { const n = s.length, r = new Uint8Array(2 * n); [...s].forEach((c, i) => { r[i] = +"XY".includes(c); r[n + i] = +"ZY".includes(c); }); return r; };
export const toStr = (r) => { const n = r.length / 2; let s = ""; for (let i = 0; i < n; i++) s += LETTERS[r[i] + 2 * r[n + i]]; return s; };
export const xor = (a, b) => a.map((v, k) => v ^ b[k]);
export const weight = (r) => { const n = r.length / 2; let w = 0; for (let i = 0; i < n; i++) w += r[i] | r[n + i]; return w; };
export function single(n, q, L) {                    // letter L on qubit q (0-based), I elsewhere
  const r = new Uint8Array(2 * n); r[q] = +"XY".includes(L); r[n + q] = +"ZY".includes(L); return r;
}
export function startCode(n) {                       // Z on qubits 2..n: qubit 1 holds the data
  return Array.from({ length: n - 1 }, (_, k) => { const r = new Uint8Array(2 * n); r[n + k + 1] = 1; return r; });
}
export function applyGate(M, g) {                    // g = { kind, a, b } with 0-based qubits
  const n = M[0].length / 2;
  return M.map((r0) => {
    const r = r0.slice();
    if (g.kind === "H") { const t = r[g.a]; r[g.a] = r[n + g.a]; r[n + g.a] = t; }
    else if (g.kind === "S") r[n + g.a] ^= r[g.a];
    else { r[g.b] ^= r[g.a]; r[n + g.a] ^= r[n + g.b]; }      // CNOT a -> b
    return r;
  });
}
export function canonical(M0) {                      // reduced row echelon form over GF(2)
  const M = M0.map((r) => r.slice()), cols = M[0].length;
  let next = 0;
  for (let c = 0; c < cols && next < M.length; c++) {
    const p = M.findIndex((r, i) => i >= next && r[c]);
    if (p < 0) continue;
    [M[next], M[p]] = [M[p], M[next]];
    for (let i = 0; i < M.length; i++) if (i !== next && M[i][c]) for (let k = 0; k < cols; k++) M[i][k] ^= M[next][k];
    next++;
  }
  return M;
}
export const symp = (a, b) => { const n = a.length / 2; let s = 0; for (let i = 0; i < n; i++) s ^= (a[i] & b[n + i]) ^ (a[n + i] & b[i]); return s; };
export function inGroup(Cc, d) {                     // Cc canonical: clear each pivot bit
  const r = d.slice();
  for (const row of Cc) { const piv = row.indexOf(1); if (r[piv]) for (let k = 0; k < r.length; k++) r[k] ^= row[k]; }
  return r.every((v) => v === 0);
}
export const syndrome = (code, e) => code.map((s) => symp(s, e));
export const synKey = (s) => s.reduce((k, b, i) => k | (b << i), 0);

// the decoder: each syndrome of a single-qubit error (or none) -> that error
export function decoder(code) {
  const n = code[0].length / 2, table = new Map([[0, new Uint8Array(2 * n)]]);
  for (let q = 0; q < n; q++) for (const L of "XYZ") {
    const e = single(n, q, L), k = synKey(syndrome(code, e));
    if (!table.has(k)) table.set(k, e);
  }
  return table;
}

// what an error that the checks miss does to the stored qubit: "I" (nothing), or "X", "Y", "Z"
export function logicalPart(Cc, r, LX, LZ) {
  if (inGroup(Cc, r)) return "I";
  const x = symp(r, LZ), z = symp(r, LX);            // anticommutes with Z-bar: has an X-bar part
  return x && z ? "Y" : x ? "X" : z ? "Z" : "?";
}

export function errorPairs(n, p, eta) {              // products E_a E_b and weights w_a w_b, a < b
  const px = p / (2 * (1 + eta)), pz = p * eta / (1 + eta);
  const E = [{ e: new Uint8Array(2 * n), w: 1 }];
  for (let q = 0; q < n; q++) for (const [L, w] of [["X", px], ["Y", px], ["Z", pz]]) E.push({ e: single(n, q, L), w });
  const out = [];
  for (let a = 0; a < E.length; a++) for (let b = a + 1; b < E.length; b++)
    out.push({ d: E[a].e.map((v, k) => v ^ E[b].e[k]), w: E[a].w * E[b].w });
  return out;
}
export function score(M, pairs) {
  const Cc = canonical(M);
  let K = 0, bad = 0;
  for (const { d, w } of pairs) if (Cc.every((row) => !symp(row, d)) && !inGroup(Cc, d)) { K += w; bad++; }
  return { K, bad };
}

// a code drawn as a grid of letters (rows of strings); extra rows get their own class
export function drawGrid(el, rows, { extra = [], mark = null } = {}) {
  const n = rows[0].length;
  el.style.gridTemplateColumns = `${extra.length ? "max-content " : ""}repeat(${n}, max-content)`;
  const cells = [];
  const head = (t, cls = "q") => { const d = document.createElement("div"); d.className = cls; d.textContent = t; cells.push(d); };
  if (extra.length) head("");
  for (let q = 1; q <= n; q++) head(q);
  const row = (s, tag, cls = "") => {
    if (extra.length) head(tag, "rt");
    [...s].forEach((c, q) => { const d = document.createElement("div"); d.className = `cell ${c} ${cls} ${mark && mark(s, q) ? "hit" : ""}`; d.textContent = c; cells.push(d); });
  };
  rows.forEach((s, i) => row(s, `S${i + 1}`));
  for (const [tag, s] of extra) row(s, tag, "logical");
  el.replaceChildren(...cells);
  el.setAttribute("aria-label", `Stabilizers: ${rows.join(", ")}.` + extra.map(([t, s]) => ` ${t}: ${s}.`).join(""));
}
export const label = (g) => (g.kind === "CNOT" ? `CNOT${g.a + 1}${g.b + 1}` : `${g.kind}${g.a + 1}`);
