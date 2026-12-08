// Live photo stream: the trained transformer draws one Rydberg-chain photo per row.
// Violet = excited (Rydberg) atom, grey ring = atom in its ground state.
import { samplePhoto, condition } from "../rydberg/js/rydberg_model.js";

const EXC = "#5B34D6";

export function phaseName(d) {
  if (d < 0.35) return "disordered";
  if (d <= 0.95) return "transition region";
  return "ordered, 1010…101";
}

export function photoStream(canvas, model, opts = {}) {
  const rows = opts.rows ?? 12;
  const every = opts.every ?? 140;                 // ms between new photos
  const [lo, hi, period] = opts.sweep ?? [-1, 3, 26000];
  const ctx = canvas.getContext("2d");
  let delta = opts.delta ?? 0.6, sweeping = opts.sweeping ?? true;
  let shots = [], last = 0, t0 = performance.now(), running = false, visible = true, raf = 0;
  let condCache = { d: NaN, c: null };

  function size() {
    const dpr = window.devicePixelRatio || 1, w = canvas.clientWidth;
    const h = Math.round(w * (opts.aspect ?? 0.36));
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    canvas.style.height = h + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function sweepDelta(now) {
    const u = ((now - t0) % period) / period;          // triangle wave lo -> hi -> lo
    const tri = u < 0.5 ? 2 * u : 2 - 2 * u;
    return lo + (hi - lo) * (0.5 - 0.5 * Math.cos(Math.PI * tri));
  }

  function newShot(d) {
    if (condCache.d !== d) condCache = { d, c: condition(model, d) };
    const { x } = samplePhoto(model, d, Math.random, condCache.c);
    shots.unshift({ x, d, born: performance.now() });
    if (shots.length > rows + 1) shots.pop();
  }

  function draw(now) {
    const W = canvas.clientWidth, H = canvas.clientHeight, N = model.N;
    if (W < 60 || H < 10) return;                   // hidden (e.g. behind the talk slides)
    const z = canvas.closest("#talk") ? +getComputedStyle(document.documentElement).getPropertyValue("--talk-k") || 1 : 1;
    const labelW = W > 520 * z ? 70 * z : 0;
    const padX = 18 * z, rowH = H / rows;
    const dx = (W - 2 * padX - labelW) / N;
    const r = Math.min(dx, rowH) * 0.3;
    ctx.clearRect(0, 0, W, H);
    const age = shots.length ? Math.min(1, (now - shots[0].born) / every) : 1;
    const shift = (1 - (1 - age) ** 3) * rowH - rowH;   // new row slides in from the top
    ctx.font = `${12 * z}px 'Source Sans 3', sans-serif`;
    ctx.textBaseline = "middle";
    shots.forEach((s, k) => {
      const y = shift + (k + 0.5) * rowH;
      if (y < -rowH || y > H + rowH) return;
      const fade = k === 0 ? age : 1;
      for (let i = 0; i < N; i++) {
        const x = padX + (i + 0.5) * dx;
        if (s.x[i]) {
          const g = ctx.createRadialGradient(x, y, 0, x, y, r * 2.4);
          g.addColorStop(0, `rgba(91,52,214,${0.35 * fade})`);
          g.addColorStop(1, "rgba(91,52,214,0)");
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.arc(x, y, r * 2.4, 0, 2 * Math.PI); ctx.fill();
          ctx.globalAlpha = fade;
          ctx.fillStyle = EXC;
          ctx.beginPath(); ctx.arc(x, y, r, 0, 2 * Math.PI); ctx.fill();
          ctx.globalAlpha = 1;
        } else {
          ctx.strokeStyle = `rgba(120,132,152,${0.55 * fade})`;
          ctx.lineWidth = 1.2;
          ctx.beginPath(); ctx.arc(x, y, r * 0.55, 0, 2 * Math.PI); ctx.stroke();
        }
      }
      if (labelW) {
        ctx.fillStyle = `rgba(79,89,108,${fade})`;
        ctx.fillText(`Δ = ${s.d.toFixed(2)}`, W - labelW + 4 * z, y);
      }
    });
  }

  function frame(now) {
    if (!running) return;
    const d = sweeping ? sweepDelta(now) : delta;
    if (now - last >= every) { newShot(+d.toFixed(3)); last = now; opts.onShot?.(d); }
    draw(now);
    raf = requestAnimationFrame(frame);
  }

  function start() { if (!running && visible) { running = true; raf = requestAnimationFrame(frame); } }
  function stop() { running = false; cancelAnimationFrame(raf); }

  // a still stack, for reduced motion: one photo per Delta from lo to hi
  function still() {
    shots = [];
    for (let k = rows - 1; k >= 0; k--) newShot(+(lo + (hi - lo) * k / (rows - 1)).toFixed(2));
    shots.forEach((s) => (s.born = 0));
    draw(performance.now());
  }

  size();
  new ResizeObserver(() => { size(); draw(performance.now()); }).observe(canvas);
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let autoplay = opts.autoplay !== false && !reduce;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; visible && autoplay ? start() : stop(); })
    .observe(canvas);
  if (!autoplay) still();
  else for (let k = 0; k < rows; k++) newShot(sweeping ? lo : delta), (shots[0].born = 0);

  return {
    start() { autoplay = true; start(); },
    stop() { autoplay = false; stop(); },
    still,
    get running() { return running; },
    setDelta(d) { delta = d; sweeping = false; },
    setSweep(on) { sweeping = on; if (on) t0 = performance.now() - period * 0.0; },
    get delta() { return sweeping ? sweepDelta(performance.now()) : delta; },
    reduced: reduce,
    setModel(m) {                                    // switch chain length: refill with the new model
      model = m; condCache = { d: NaN, c: null }; shots = [];
      const d = sweeping ? sweepDelta(performance.now()) : delta;
      for (let k = 0; k < rows; k++) newShot(+d.toFixed(3)), (shots[0].born = 0);
      draw(performance.now());
    },
  };
}
