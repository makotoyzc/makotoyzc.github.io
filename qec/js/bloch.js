// A Bloch sphere on a canvas. The state is a unit vector (x, y, z); |0> is up (+z).
// Gates and Pauli errors are rotations of that vector, animated with Rodrigues' formula.
const INK = "#1C2230", SOFT = "#4F596C", RULE = "#C9D0DB", ARROW = "#5B34D6";
const FONT = "'Source Sans 3', 'Source Sans Pro', Arial, sans-serif";

export const AXIS = { X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1], H: [Math.SQRT1_2, 0, Math.SQRT1_2] };
export const ANGLE = { X: Math.PI, Y: Math.PI, Z: Math.PI, H: Math.PI, S: Math.PI / 2 };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(...a); return a.map((v) => v / l); };
export function rotate(v, k, t) {                     // v rotated by angle t about unit axis k
  const c = Math.cos(t), s = Math.sin(t), kv = cross(k, v), d = dot(k, v) * (1 - c);
  return [0, 1, 2].map((i) => v[i] * c + kv[i] * s + k[i] * d);
}
export const pauli = (v, L) => (L === "X" ? [v[0], -v[1], -v[2]] : L === "Y" ? [-v[0], v[1], -v[2]] : L === "Z" ? [-v[0], -v[1], v[2]] : v.slice());
export function fromAngles(theta, phi) { return [Math.sin(theta) * Math.cos(phi), Math.sin(theta) * Math.sin(phi), Math.cos(theta)]; }

export function bloch(canvas, { drag = true, labels = true, ghost = null, color = ARROW } = {}) {
  const ctx = canvas.getContext("2d");
  let az = -0.42, el = 0.32, v = [0, 0, 1], trail = [], W = 0, H = 0, R = 0, cx = 0, cy = 0;
  let anim = null;
  const cam = () => [Math.cos(el) * Math.cos(az), Math.cos(el) * Math.sin(az), Math.sin(el)];
  const proj = (p) => {                              // screen x, y and depth (> 0 is in front)
    const c = cam(), r = norm(cross([0, 0, 1], c)), u = cross(c, r);
    return [cx + R * dot(p, r), cy - R * dot(p, u), dot(p, c)];
  };
  function size() {
    const dpr = window.devicePixelRatio || 1, w = canvas.clientWidth || 240;
    W = w; H = w; canvas.width = Math.round(w * dpr); canvas.height = Math.round(w * dpr);
    canvas.style.height = `${w}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    R = w * 0.36; cx = w / 2; cy = w / 2 + w * 0.01;
    draw();
  }
  function circle3(f, n = 96) { const pts = []; for (let i = 0; i <= n; i++) pts.push(proj(f(2 * Math.PI * i / n))); return pts; }
  function stroke(pts, front, style, width, dash) {
    ctx.strokeStyle = style; ctx.lineWidth = width; ctx.setLineDash(dash || []);
    ctx.beginPath();
    let on = false;
    for (const p of pts) { const vis = front ? p[2] >= 0 : p[2] < 0; if (vis) { on ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]); on = true; } else on = false; }
    ctx.stroke(); ctx.setLineDash([]);
  }
  function arrow(to, col, width, dashed = false) {
    const o = proj([0, 0, 0]), p = proj(to), back = p[2] < -0.05;
    ctx.globalAlpha = back ? 0.55 : 1;
    ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = width; ctx.setLineDash(dashed ? [4, 3] : []);
    ctx.beginPath(); ctx.moveTo(o[0], o[1]); ctx.lineTo(p[0], p[1]); ctx.stroke(); ctx.setLineDash([]);
    if (!dashed) { ctx.beginPath(); ctx.arc(p[0], p[1], width + 2.2, 0, 2 * Math.PI); ctx.fill(); }
    ctx.globalAlpha = 1;
  }
  function draw() {
    ctx.clearRect(0, 0, W, H);
    // sphere body
    const g = ctx.createRadialGradient(cx - R * 0.35, cy - R * 0.4, R * 0.1, cx, cy, R);
    g.addColorStop(0, "#FFFFFF"); g.addColorStop(1, "#E8ECF2");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 2 * Math.PI); ctx.fill();
    ctx.strokeStyle = "#AEB6C4"; ctx.lineWidth = 1.2; ctx.stroke();
    const eq = circle3((t) => [Math.cos(t), Math.sin(t), 0]), mer = circle3((t) => [Math.sin(t), 0, Math.cos(t)]), mer2 = circle3((t) => [0, Math.sin(t), Math.cos(t)]);
    for (const c of [eq, mer, mer2]) stroke(c, false, RULE, 1, [3, 3]);
    // axes
    for (const a of [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) {
      const p = proj(a), m = proj(a.map((x) => -x));
      ctx.strokeStyle = "#B8C0CE"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(m[0], m[1]); ctx.lineTo(p[0], p[1]); ctx.stroke();
    }
    if (ghost) arrow(ghost, "#9AA3B5", 1.5, true);
    // trail of the last move
    if (trail.length > 1) {
      ctx.strokeStyle = color; ctx.globalAlpha = 0.35; ctx.lineWidth = 2; ctx.beginPath();
      trail.forEach((q, i) => { const p = proj(q); i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]); });
      ctx.stroke(); ctx.globalAlpha = 1;
    }
    for (const c of [eq, mer, mer2]) stroke(c, true, c === eq ? "#8F98AA" : RULE, c === eq ? 1.2 : 1);
    arrow(v, color, 2.6);
    if (labels) {
      ctx.font = `600 ${Math.max(11, W * 0.05)}px ${FONT}`; ctx.fillStyle = SOFT; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      const lab = [[[0, 0, 1.2], "|0⟩"], [[0, 0, -1.2], "|1⟩"], [[1.28, 0, 0], "|+⟩"], [[0, 1.24, 0], "|+i⟩"]];
      for (const [p, t] of lab) { const s = proj(p); ctx.globalAlpha = s[2] < -0.3 ? 0.45 : 1; ctx.fillText(t, s[0], s[1]); }
      ctx.globalAlpha = 1;
    }
  }
  if (drag) {
    let last = null;
    canvas.style.touchAction = "none"; canvas.style.cursor = "grab";
    canvas.addEventListener("pointerdown", (e) => { last = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); canvas.style.cursor = "grabbing"; });
    canvas.addEventListener("pointermove", (e) => {
      if (!last) return;
      az -= (e.clientX - last[0]) * 0.01; el = Math.max(-1.2, Math.min(1.2, el + (e.clientY - last[1]) * 0.01));
      last = [e.clientX, e.clientY]; draw();
    });
    const up = () => { last = null; canvas.style.cursor = "grab"; };
    canvas.addEventListener("pointerup", up); canvas.addEventListener("pointercancel", up);
  }
  new ResizeObserver(size).observe(canvas);
  size();

  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  return {
    get state() { return v.slice(); },
    set(nv) { if (anim) cancelAnimationFrame(anim); anim = null; v = nv.slice(); trail = []; draw(); },
    setGhost(g2) { ghost = g2; draw(); },
    // rotate the state by angle t about axis k over ms milliseconds; resolves when done
    turn(k, t, ms = 550) {
      if (anim) { cancelAnimationFrame(anim); anim = null; }
      const v0 = v.slice(), kk = norm(k), t0 = performance.now();
      trail = [v0];
      if (reduce || ms <= 0) { v = rotate(v0, kk, t); trail = []; draw(); return Promise.resolve(); }
      return new Promise((res) => {
        const step = (now) => {
          const f = Math.min(1, (now - t0) / ms), e = f < 0.5 ? 2 * f * f : 1 - 2 * (1 - f) * (1 - f);
          v = rotate(v0, kk, t * e); trail.push(v.slice());
          draw();
          if (f < 1) anim = requestAnimationFrame(step); else { anim = null; res(); }
        };
        anim = requestAnimationFrame(step);
      });
    },
    clearTrail() { trail = []; draw(); },
    redraw: draw,
  };
}
