// The carbon tight-binding model of Xu, Wang, Chan and Ho (1992), the same model and
// parameters as Fullerene_GA/carbon_tb.py, run in the browser. One call builds the 4N × 4N
// Hamiltonian, diagonalizes it, fills the lowest 2N levels with two electrons each, and adds
// the repulsion. It also splits the total energy into one share per atom.
//
//   E_tot = 2 Σ_occ ε_n + Σ_i f(x_i),   x_i = Σ_j φ(r_ij)

const ES = -2.99, EP = 3.71;
const VSS = -5.0, VSP = 4.7, VPPS = 5.5, VPPP = -1.55;               // at r = R0
const R0 = 1.536329, N_S = 2.0, NC_S = 6.5, RC_S = 2.18;              // hopping s(r)
const PHI0 = 8.18555, M_P = 3.30304, MC_P = 8.6655, DC_P = 2.1052, D0_P = 1.64;   // repulsion φ(r)
const C = [-2.5909765118191, 0.5721151498619, -1.7896349903996e-3, 2.3539221516757e-5, -1.24251169551587e-7];
const R1 = 2.45, D1 = 2.57, RM = 2.6;
const X_LIN = 100;                   // our change: f continues as its tangent line beyond x = 100 eV
export const E_ATOM = 2 * ES + 2 * EP + C[0];   // free atom, s² p²

// g(r) = a0 (r_ref/r)^p exp{p[-(r/rc)^pc + (r_ref/rc)^pc]} below r1, then a cubic that
// reaches 0 with zero slope at RM, then 0 (the paper's rule)
function radial(a0, rref, p, rc, pc, r1) {
  const smooth = (r) => {
    const g = a0 * (rref / r) ** p * Math.exp(p * (-((r / rc) ** pc) + (rref / rc) ** pc));
    return [g, (-p * g / r) * (1 + pc * (r / rc) ** pc)];
  };
  const [g1, dg1] = smooth(r1), L = RM - r1;
  const a = L * L, b = L ** 3, c = 2 * L, d = 3 * L * L, e = -g1 - dg1 * L, f = -dg1, det = a * d - b * c;
  const c2 = (e * d - b * f) / det, c3 = (a * f - e * c) / det;
  return (r) => {
    if (r < r1) return smooth(r)[0];
    if (r < RM) { const x = r - r1; return g1 + dg1 * x + c2 * x * x + c3 * x * x * x; }
    return 0;
  };
}
const sR = radial(1.0, R0, N_S, RC_S, NC_S, R1);
const phiR = radial(PHI0, D0_P, M_P, DC_P, MC_P, D1);
const poly = (x) => C[0] + x * (C[1] + x * (C[2] + x * (C[3] + x * C[4])));
const dpoly = (x) => C[1] + x * (2 * C[2] + x * (3 * C[3] + x * 4 * C[4]));
const fRep = (x) => (x <= X_LIN ? poly(x) : poly(X_LIN) + dpoly(X_LIN) * (x - X_LIN));

// Symmetric eigenproblem: Householder reduction to tridiagonal form, then the implicit QL
// method (tred2 and tql2 from EISPACK, as in the public-domain JAMA library). A is n × n,
// given as rows; returns eigenvalues in ascending order and the eigenvectors as columns of V.
export function eigh(A) {
  const n = A.length, V = A.map((r) => Float64Array.from(r)), d = new Float64Array(n), e = new Float64Array(n);
  for (let j = 0; j < n; j++) d[j] = V[n - 1][j];
  for (let i = n - 1; i > 0; i--) {
    let scale = 0, h = 0;
    for (let k = 0; k < i; k++) scale += Math.abs(d[k]);
    if (scale === 0) {
      e[i] = d[i - 1];
      for (let j = 0; j < i; j++) { d[j] = V[i - 1][j]; V[i][j] = 0; V[j][i] = 0; }
    } else {
      for (let k = 0; k < i; k++) { d[k] /= scale; h += d[k] * d[k]; }
      let f = d[i - 1], g = Math.sqrt(h);
      if (f > 0) g = -g;
      e[i] = scale * g; h -= f * g; d[i - 1] = f - g;
      for (let j = 0; j < i; j++) e[j] = 0;
      for (let j = 0; j < i; j++) {
        f = d[j]; V[j][i] = f; g = e[j] + V[j][j] * f;
        for (let k = j + 1; k <= i - 1; k++) { g += V[k][j] * d[k]; e[k] += V[k][j] * f; }
        e[j] = g;
      }
      f = 0;
      for (let j = 0; j < i; j++) { e[j] /= h; f += e[j] * d[j]; }
      const hh = f / (h + h);
      for (let j = 0; j < i; j++) e[j] -= hh * d[j];
      for (let j = 0; j < i; j++) {
        f = d[j]; g = e[j];
        for (let k = j; k <= i - 1; k++) V[k][j] -= f * e[k] + g * d[k];
        d[j] = V[i - 1][j]; V[i][j] = 0;
      }
    }
    d[i] = h;
  }
  for (let i = 0; i < n - 1; i++) {
    V[n - 1][i] = V[i][i]; V[i][i] = 1;
    const h = d[i + 1];
    if (h !== 0) {
      for (let k = 0; k <= i; k++) d[k] = V[k][i + 1] / h;
      for (let j = 0; j <= i; j++) {
        let g = 0;
        for (let k = 0; k <= i; k++) g += V[k][i + 1] * V[k][j];
        for (let k = 0; k <= i; k++) V[k][j] -= g * d[k];
      }
    }
    for (let k = 0; k <= i; k++) V[k][i + 1] = 0;
  }
  for (let j = 0; j < n; j++) { d[j] = V[n - 1][j]; V[n - 1][j] = 0; }
  V[n - 1][n - 1] = 1; e[0] = 0;
  // tql2
  for (let i = 1; i < n; i++) e[i - 1] = e[i];
  e[n - 1] = 0;
  let f = 0, tst1 = 0;
  const eps = 2 ** -52;
  for (let l = 0; l < n; l++) {
    tst1 = Math.max(tst1, Math.abs(d[l]) + Math.abs(e[l]));
    let m = l;
    while (m < n) { if (Math.abs(e[m]) <= eps * tst1) break; m++; }
    if (m > l) {
      do {
        let g = d[l], p = (d[l + 1] - g) / (2 * e[l]), r = Math.hypot(p, 1);
        if (p < 0) r = -r;
        d[l] = e[l] / (p + r); d[l + 1] = e[l] * (p + r);
        const dl1 = d[l + 1];
        let h = g - d[l];
        for (let i = l + 2; i < n; i++) d[i] -= h;
        f += h;
        p = d[m];
        let c = 1, c2 = c, c3 = c, el1 = e[l + 1], s = 0, s2 = 0;
        for (let i = m - 1; i >= l; i--) {
          c3 = c2; c2 = c; s2 = s;
          g = c * e[i]; h = c * p; r = Math.hypot(p, e[i]);
          e[i + 1] = s * r; s = e[i] / r; c = p / r;
          p = c * d[i] - s * g;
          d[i + 1] = h + s * (c * g + s * d[i]);
          for (let k = 0; k < n; k++) { h = V[k][i + 1]; V[k][i + 1] = s * V[k][i] + c * h; V[k][i] = c * V[k][i] - s * h; }
        }
        p = (-s * s2 * c3 * el1 * e[l]) / dl1;
        e[l] = s * p; d[l] = c * p;
      } while (Math.abs(e[l]) > eps * tst1);
    }
    d[l] += f; e[l] = 0;
  }
  // sort ascending
  for (let i = 0; i < n - 1; i++) {
    let k = i, p = d[i];
    for (let j = i + 1; j < n; j++) if (d[j] < p) { k = j; p = d[j]; }
    if (k !== i) {
      d[k] = d[i]; d[i] = p;
      for (let j = 0; j < n; j++) { const t = V[j][i]; V[j][i] = V[j][k]; V[j][k] = t; }
    }
  }
  return { values: d, vectors: V };
}

// Hamiltonian, ordered (atom, orbital) with orbitals s, px, py, pz
export function hamiltonian(R) {
  const N = R.length, n = 4 * N, H = Array.from({ length: n }, () => new Float64Array(n));
  for (let i = 0; i < N; i++) { H[4 * i][4 * i] = ES; for (let a = 1; a < 4; a++) H[4 * i + a][4 * i + a] = EP; }
  for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
    const dx = R[j][0] - R[i][0], dy = R[j][1] - R[i][1], dz = R[j][2] - R[i][2], r = Math.hypot(dx, dy, dz);
    if (r >= RM) continue;
    const s = sR(r), u = [dx / r, dy / r, dz / r];
    const B = [[VSS, u[0] * VSP, u[1] * VSP, u[2] * VSP], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
    for (let a = 0; a < 3; a++) {
      B[a + 1][0] = -u[a] * VSP;
      for (let b = 0; b < 3; b++) B[a + 1][b + 1] = u[a] * u[b] * (VPPS - VPPP) + (a === b ? VPPP : 0);
    }
    for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) {
      const v = B[a][b] * s;
      H[4 * i + a][4 * j + b] = v;
      H[4 * j + b][4 * i + a] = v;
    }
  }
  return H;
}

// x_i = Σ_j φ(r_ij), the argument of the repulsion f for each atom
export function repX(R) {
  const N = R.length, x = new Float64Array(N);
  for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
    const r = Math.hypot(R[j][0] - R[i][0], R[j][1] - R[i][1], R[j][2] - R[i][2]);
    if (r < RM) { const p = phiR(r); x[i] += p; x[j] += p; }
  }
  return x;
}

// Everything at once. levels: all 4N one-electron energies (eV); E: total energy (eV);
// perAtom: binding energy of each atom (eV), whose mean is the binding energy per atom.
// The band share of atom i is Σ_{α on i} (ρH)_αα with ρ = 2 Σ_occ v vᵀ, so the shares add up
// exactly to the band energy; the repulsion share is f(x_i).
export function solve(R) {
  const N = R.length, n = 4 * N, nocc = 2 * N;
  const H = hamiltonian(R), { values, vectors: V } = eigh(H);
  let band = 0;
  for (let k = 0; k < nocc; k++) band += 2 * values[k];
  const x = repX(R), rep = Array.from(x, fRep);
  // W = H V_occ, then (ρH)_αα = 2 Σ_occ V[α][k] W[α][k]
  const perAtom = new Float64Array(N);
  for (let al = 0; al < n; al++) {
    const Hrow = H[al];
    let diag = 0;
    for (let k = 0; k < nocc; k++) {
      let w = 0;
      for (let b = 0; b < n; b++) { const h = Hrow[b]; if (h !== 0) w += h * V[b][k]; }
      diag += V[al][k] * w;
    }
    perAtom[al >> 2] += 2 * diag;
  }
  let E = band;
  for (let i = 0; i < N; i++) { E += rep[i]; perAtom[i] += rep[i] - E_ATOM; }
  return { levels: values, vectors: V, E, binding: E / N - E_ATOM, band, rep: rep.reduce((s, v) => s + v, 0), perAtom, x, nocc };
}

// Degenerate levels grouped: [{ e, deg, first }] with first = index of the lowest member
export function groupLevels(levels, tol = 2e-3) {
  const out = [];
  for (let k = 0; k < levels.length; k++) {
    const last = out.at(-1);
    if (last && levels[k] - last.e < tol) { last.deg++; last.sum += levels[k]; continue; }
    out.push({ e: levels[k], deg: 1, first: k, sum: levels[k] });
  }
  for (const g of out) g.e = g.sum / g.deg;
  return out;
}

// One orbital drawn on the atoms: for each atom its s coefficient and its p coefficient along
// the radius from the cluster's center (the π part on a cage), and the π share of the orbital
export function orbitalOnAtoms(R, V, k) {
  const N = R.length, c = [0, 1, 2].map((a) => R.reduce((s, p) => s + p[a], 0) / N);
  const s = new Float64Array(N), pr = new Float64Array(N);
  let pi = 0;
  for (let i = 0; i < N; i++) {
    const d = [R[i][0] - c[0], R[i][1] - c[1], R[i][2] - c[2]], r = Math.hypot(...d) || 1;
    s[i] = V[4 * i][k];
    pr[i] = (V[4 * i + 1][k] * d[0] + V[4 * i + 2][k] * d[1] + V[4 * i + 3][k] * d[2]) / r;
    pi += pr[i] * pr[i];
  }
  return { s, pr, pi };
}
