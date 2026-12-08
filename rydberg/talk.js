// Talk mode (rydberg/#talk): the page as slides. Each slide states one claim; a slide
// with data-fig borrows that live figure from the page (moved in, put back on leaving),
// so the talk and the page always show the same figures. Slides marked data-backup come
// after the end of the talk.
import { prefetch } from "./solver.js";

const GRID = Array.from({ length: 81 }, (_, k) => Math.round((-1 + 0.05 * k) * 100) / 100);

export function initTalk() {
  const root = document.getElementById("talk");
  const box = root.querySelector(".slides"), slides = [...root.querySelectorAll(".slide")];
  const nMain = slides.filter((s) => !s.hasAttribute("data-backup")).length;
  const count = root.querySelector("[data-count]"), bar = root.querySelector(".bar i");
  const bPrev = root.querySelector("[data-prev]"), bNext = root.querySelector("[data-next]");
  let cur = -1, moved = null;                       // moved = { fig, mark }

  // Footer: which part of the talk this is (data-part on the slide), and a clock that starts
  // when you leave the title slide and resets when you come back to it. T hides the clock.
  const parts = root.querySelectorAll(".talk-parts [data-part]"), clock = root.querySelector("[data-time]");
  let t0 = 0, tick = 0;
  const showTime = () => {
    const sec = Math.floor((Date.now() - t0) / 1000);
    clock.textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
    clock.classList.toggle("late", sec >= 270);     // 4:30 here is about 4:50 with the title slide
  };
  const stopClock = () => { clearInterval(tick); t0 = 0; clock.textContent = ""; clock.classList.remove("late"); };

  // Like browser zoom: a bigger screen shows the same 1280 × 720 layout, only larger. Every
  // size on the slides is in rem, and the charts and canvases read --talk-k for theirs.
  const html = document.documentElement;
  const fit = () => {
    const k = Math.min(2, Math.max(1, Math.min(innerWidth / 1280, innerHeight / 720)));
    html.style.setProperty("--talk-k", k);
    html.style.fontSize = k === 1 ? "" : `${100 * k}%`;
  };
  const unfit = () => { html.style.removeProperty("--talk-k"); html.style.fontSize = ""; };

  const redraw = (fig) => fig.querySelectorAll(".plot").forEach((p) => p._chartDraw?.());
  const putBack = () => { if (moved) { moved.mark.replaceWith(moved.fig); redraw(moved.fig); moved = null; } };

  function show(i) {
    i = Math.max(0, Math.min(slides.length - 1, i));
    putBack();
    slides.forEach((s, k) => (s.hidden = k !== i));
    const s = slides[i], fig = s.dataset.fig && document.getElementById(s.dataset.fig);
    if (fig) {
      const mark = document.createComment("talk");
      fig.replaceWith(mark);
      s.appendChild(fig);
      redraw(fig);
      moved = { fig, mark };
    }
    cur = i;
    count.textContent = i < nMain ? `${i + 1} / ${nMain}` : `Backup ${i - nMain + 1}`;
    bar.style.width = `${(100 * Math.min(i + 1, nMain)) / nMain}%`;
    parts.forEach((p) => p.classList.toggle("on", p.dataset.part === s.dataset.part));
    root.querySelector(".talk-parts").hidden = i >= nMain;
    if (i === 0) stopClock();
    else if (!t0) { t0 = Date.now(); showTime(); tick = setInterval(showTime, 1000); }
    bPrev.disabled = i === 0;
    bNext.disabled = i === slides.length - 1;
    history.replaceState(null, "", `#talk-${i + 1}`);
    box.scrollTop = 0;
    s.focus({ preventScroll: true });
  }

  function open(i) {
    if (cur < 0) {
      document.body.classList.add("talking");
      fit();
      root.hidden = false;
      prefetch(GRID);                               // warm the exact solutions for the sweeps
    }
    show(i);
  }

  function close() {
    if (cur < 0) return;
    const fig = moved?.fig;
    unfit();
    stopClock();
    putBack();
    root.hidden = true;
    document.body.classList.remove("talking");
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    history.replaceState(null, "", location.pathname + location.search);
    cur = -1;
    requestAnimationFrame(() => (fig ?? document.querySelector("main")).scrollIntoView({ block: fig ? "center" : "start" }));
  }

  function full() {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else document.documentElement.requestFullscreen?.().catch(() => {});
  }

  bPrev.addEventListener("click", () => show(cur - 1));
  bNext.addEventListener("click", () => show(cur + 1));
  root.querySelector("[data-full]").addEventListener("click", full);
  root.querySelector("[data-exit]").addEventListener("click", close);

  // keys: arrows and PageUp/PageDown (what a clicker sends) move; a slider keeps its arrows
  document.addEventListener("keydown", (e) => {
    if (cur < 0 || e.metaKey || e.ctrlKey || e.altKey) return;
    const t = e.target, tag = t.tagName, role = t.getAttribute?.("role");
    const field = tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA" || role === "slider";
    const pressable = tag === "BUTTON" || tag === "A" || role === "button";
    let go = 0;
    if (e.key === "PageDown") go = 1;
    else if (e.key === "PageUp") go = -1;
    else if (e.key === "ArrowRight" && !field) go = 1;
    else if (e.key === "ArrowLeft" && !field) go = -1;
    else if (e.key === " " && !field && !pressable) go = e.shiftKey ? -1 : 1;
    else if (e.key === "Home" && !field) go = -cur;
    else if (e.key === "End" && !field) go = nMain - 1 - cur;
    else if (e.key === "Escape") { e.preventDefault(); close(); return; }
    else if ((e.key === "f" || e.key === "F") && !field) { full(); return; }
    else if ((e.key === "t" || e.key === "T") && !field) { clock.hidden = !clock.hidden; return; }
    if (go) { e.preventDefault(); show(cur + go); }
  });
  // after dragging a slider, give the arrow keys back to the slides
  root.addEventListener("pointerup", (e) => {
    if (e.target.matches?.('input[type="range"]')) setTimeout(() => e.target.blur(), 0);
  });

  addEventListener("resize", () => { if (cur >= 0) { fit(); if (moved) redraw(moved.fig); } });

  const fromHash = () => {
    const m = location.hash.match(/^#talk(?:-(\d+))?$/);
    if (m) open(m[1] ? +m[1] - 1 : 0);
    else close();
  };
  window.addEventListener("hashchange", fromHash);
  fromHash();
}
