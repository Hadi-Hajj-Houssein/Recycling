// Charts drawn from saved collections. Colors were checked for color blindness; every chart also has a table.
import { h, MATERIALS, kg, number } from "/assets/js/app.js";
const NS = "http://www.w3.org/2000/svg";
const s = (tag, props = {}, ...kids) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(props)) if (k.startsWith("on")) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v); e.append(...kids); return e; };
const key = (m) => h("span", { class: "key", style: `background:var(--${m})` });
export const monthName = (m) => new Date(m + "-15").toLocaleDateString("en-GB", { month: "short", year: "numeric" });

export function bars(rows, format = kg) {
  const top = Math.max(...rows.map((r) => r.value), 0.0001);
  return h("ul", { class: "hbars" }, rows.map((r) => h("li", {}, h("span", {}, r.label || MATERIALS[r.material]), h("i", { style: `width:${r.value / top * 100}%;background:var(--${r.material})` }), h("b", {}, format(r.value)))));
}

const nice = (max) => { const p = 10 ** Math.floor(Math.log10(max || 1)); return [1, 2, 2.5, 5, 10].map((k) => k * p).find((x) => x >= max); };

/** Collected weight for each month, split by material. Point at, tap or tab to a month for its numbers. */
export function months(data) {
  const last = data.slice(-12), names = Object.keys(MATERIALS).filter((m) => last.some((d) => d.by_material[m] > 0));
  const box = h("div", { class: "chart" }), tip = h("div", { class: "tip", hidden: true });
  const draw = () => {
    const W = Math.max(260, box.clientWidth), H = 260, left = 44, bottom = 26, topPad = 22, max = nice(Math.max(...last.map((d) => d.total))), y = (v) => H - bottom - v / max * (H - bottom - topPad), slot = (W - left) / Math.max(last.length, 4), w = Math.min(24, slot * .6);
    const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, role: "group", "aria-label": "Collected weight by month, in kilograms" });
    for (const t of [0, .5, 1]) { svg.append(s("line", { class: "grid", x1: left, x2: W, y1: y(max * t), y2: y(max * t) }), s("text", { x: left - 8, y: y(max * t) + 4, "text-anchor": "end" }, number(max * t, 1))); }
    last.forEach((d, i) => {
      const x = left + slot * i + (slot - w) / 2; let sum = 0;
      const parts = names.filter((m) => d.by_material[m] > 0), show = () => { tip.replaceChildren(h("strong", {}, monthName(d.month)), ...parts.map((m) => h("div", {}, key(m), `${MATERIALS[m]}: ${kg(d.by_material[m])}`)), h("div", {}, `Total: ${kg(d.total)}`)); tip.hidden = false; tip.style.left = `${Math.min(Math.max(0, x / W * box.clientWidth - 40), box.clientWidth - tip.offsetWidth)}px`; tip.style.top = "0"; }, hide = () => { tip.hidden = true; };
      const g = s("g", { tabindex: "0", role: "img", "aria-label": `${monthName(d.month)}: ${kg(d.total)}`, onpointerenter: show, onpointerleave: hide, onfocus: show, onblur: hide });
      parts.forEach((m, j) => { const y0 = y(sum), y1 = y(sum += d.by_material[m]), gap = j ? 2 : 0, hgt = Math.max(1, y0 - y1 - gap), r = j === parts.length - 1 ? Math.min(4, hgt) : 0; g.append(s("path", { d: `M${x} ${y1 + hgt}V${y1 + r}q0 ${-r} ${r} ${-r}H${x + w - r}q${r} 0 ${r} ${r}V${y1 + hgt}z`, style: `fill:var(--${m})` })); });
      g.append(s("rect", { class: "hit", x: left + slot * i + 2, y: 2, width: slot - 4, height: H - bottom, fill: "transparent" }));
      svg.append(g); if (slot > 46 || i % Math.ceil(46 / slot) === 0) svg.append(s("text", { x: x + w / 2, y: H - 6, "text-anchor": "middle" }, new Date(d.month + "-15").toLocaleDateString("en-GB", { month: "short" })));
      if (d.total === Math.max(...last.map((q) => q.total))) svg.append(s("text", { x: x + w / 2, y: y(d.total) - 6, "text-anchor": "middle", style: "fill:var(--ink);font-weight:600" }, kg(d.total)));
    });
    box.replaceChildren(svg, tip);
  };
  let width = 0; new ResizeObserver(() => { if (box.clientWidth !== width) { width = box.clientWidth; draw(); } }).observe(box);
  return h("div", { class: "stack" }, names.length > 1 && h("ul", { class: "legend" }, names.map((m) => h("li", {}, key(m), MATERIALS[m]))), box);
}
export function monthTable(data) {
  const names = Object.keys(MATERIALS).filter((m) => data.some((d) => d.by_material[m] > 0));
  return h("div", { class: "table-wrap", tabindex: "0", role: "region", "aria-label": "Collected weight table" }, h("table", {}, h("caption", { class: "sr" }, "Collected weight by month and material, in kilograms"), h("thead", {}, h("tr", {}, h("th", { scope: "col" }, "Month"), names.map((m) => h("th", { scope: "col", class: "n" }, MATERIALS[m])), h("th", { scope: "col", class: "n" }, "Total (kg)"))),
    h("tbody", {}, [...data].reverse().map((d) => h("tr", {}, h("th", { scope: "row" }, monthName(d.month)), names.map((m) => h("td", { class: "n" }, number(d.by_material[m], 2))), h("td", { class: "n" }, number(d.total, 2)))))));
}
