// Chart sizing shared by the page's charts. On a talk slide (#talk) a chart is taller and its
// text larger, scaled by --talk-k, as on the Rydberg page (assets/plot.js does the same).
export const BASE = { fontFamily: "Source Sans 3, sans-serif", fontSize: "13px", color: "#1C2230", background: "transparent" };
export function sizing(el) {
  const talk = !!el.closest("#talk"), k = talk ? +getComputedStyle(document.documentElement).getPropertyValue("--talk-k") || 1 : 1;
  const grow = talk ? Math.min(1.3, Math.max(1, innerHeight / k / 820)) : 1;
  return {
    talk, k,
    style: { ...BASE, fontSize: talk ? `${16 * k}px` : "13px" },
    tip: { fontFamily: BASE.fontFamily, fontSize: (talk ? 15 : 12) * k },
    h: (v) => Math.round(v * grow * k),
    m: (v) => Math.round(v * k),
  };
}
