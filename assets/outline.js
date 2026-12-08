// The page outline. On a wide screen it sits at the left; on a narrow one a Contents button
// opens it. As you scroll, the link for the section on screen is marked.
const nav = document.querySelector(".outline");
if (nav) {
  const btn = nav.querySelector(".outline-toggle");
  const narrow = matchMedia("(max-width: 74.99rem)");
  const setOpen = (o) => { nav.classList.toggle("open", o); btn.setAttribute("aria-expanded", o); };
  btn.addEventListener("click", () => setOpen(!nav.classList.contains("open")));
  nav.addEventListener("click", (e) => { if (e.target.closest("a") && narrow.matches) setOpen(false); });

  const links = [...nav.querySelectorAll("ol a")];
  const heads = links.map((a) => document.getElementById(a.hash.slice(1)));
  let raf = 0;
  const mark = () => {
    raf = 0;
    if (document.body.classList.contains("talking")) return;
    let k = 0;
    heads.forEach((h, i) => { if (h && h.getBoundingClientRect().top <= innerHeight * 0.3) k = i; });
    links.forEach((a, i) => (i === k ? a.setAttribute("aria-current", "location") : a.removeAttribute("aria-current")));
  };
  addEventListener("scroll", () => { raf ||= requestAnimationFrame(mark); }, { passive: true });
  addEventListener("resize", mark);
  mark();
}
