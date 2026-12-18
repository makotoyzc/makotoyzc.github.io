// The page outline.
// Wide screen: hidden at the left edge. Move the mouse to the left edge (or click the
// Contents tab) and it slides in; move away and it slides out. "Pin" keeps it open and
// moves the page over; the choice is remembered on this device.
// Narrow screen: a Contents button opens it in place.
// As you scroll, the link for the section on screen is marked.
const nav = document.querySelector(".outline");
if (nav) {
  const body = document.body;
  const btn = nav.querySelector(".outline-toggle");
  const narrow = matchMedia("(max-width: 74.99rem)");
  const setOpen = (o) => { nav.classList.toggle("open", o); btn.setAttribute("aria-expanded", o); };
  btn.addEventListener("click", () => setOpen(!nav.classList.contains("open")));
  nav.addEventListener("click", (e) => { if (e.target.closest("a") && narrow.matches) setOpen(false); });

  // ---- wide screen: edge strip, tab, pin ----
  const KEY = "outline-pinned";
  const head = document.createElement("div");
  head.className = "outline-head";
  head.innerHTML = '<span>On this page</span><button class="outline-pin" type="button" aria-pressed="false" title="Keep the contents open">Pin</button>';
  nav.prepend(head);
  const pin = head.querySelector("button");

  const tab = document.createElement("button");
  tab.className = "outline-tab";
  tab.type = "button";
  tab.setAttribute("aria-expanded", "false");
  tab.innerHTML = '<span aria-hidden="true">☰</span> Contents';
  const edge = document.createElement("div");
  edge.className = "outline-edge";
  edge.setAttribute("aria-hidden", "true");
  body.append(edge, tab);

  let timer = 0;
  const peek = (on) => {
    clearTimeout(timer);
    body.classList.toggle("outline-peek", on);
    tab.setAttribute("aria-expanded", on || body.classList.contains("outline-pinned"));
  };
  const setPinned = (on) => {
    body.classList.toggle("outline-pinned", on);
    pin.setAttribute("aria-pressed", on);
    pin.textContent = on ? "Unpin" : "Pin";
    try { localStorage.setItem(KEY, on ? "1" : "0"); } catch (e) { /* private mode */ }
    if (!on) peek(false);
  };
  let saved = null;
  try { saved = localStorage.getItem(KEY); } catch (e) { /* private mode */ }
  setPinned(saved === "1");

  edge.addEventListener("mouseenter", () => peek(true));
  tab.addEventListener("mouseenter", () => peek(true));
  tab.addEventListener("click", () => peek(!body.classList.contains("outline-peek")));
  nav.addEventListener("mouseenter", () => clearTimeout(timer));
  nav.addEventListener("mouseleave", () => { timer = setTimeout(() => peek(false), 350); });
  pin.addEventListener("click", () => setPinned(!body.classList.contains("outline-pinned")));
  addEventListener("keydown", (e) => { if (e.key === "Escape" && body.classList.contains("outline-peek")) { peek(false); tab.focus(); } });
  // a click on the page closes a peeking outline (touch screens have no mouse-leave)
  document.addEventListener("pointerdown", (e) => {
    if (body.classList.contains("outline-peek") && !nav.contains(e.target) && !tab.contains(e.target)) peek(false);
  });

  // ---- mark the section on screen ----
  const links = [...nav.querySelectorAll("ol a")];
  const heads = links.map((a) => document.getElementById(a.hash.slice(1)));
  let raf = 0;
  const mark = () => {
    raf = 0;
    if (body.classList.contains("talking")) return;
    let k = 0;
    heads.forEach((h, i) => { if (h && h.getBoundingClientRect().top <= innerHeight * 0.3) k = i; });
    links.forEach((a, i) => (i === k ? a.setAttribute("aria-current", "location") : a.removeAttribute("aria-current")));
  };
  addEventListener("scroll", () => { raf ||= requestAnimationFrame(mark); }, { passive: true });
  addEventListener("resize", mark);
  mark();
}
