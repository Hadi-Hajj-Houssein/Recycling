import { start, h, add, api, heading, empty, link, countUp, kg, number, MATERIALS, mat } from "/assets/js/app.js";
import { bars } from "/assets/js/chart.js";
start(async (view) => {
  const d = await api("/impact"), rows = Object.keys(MATERIALS).map((m) => d.rows.find((r) => r.material === m)).filter((r) => r.weight > 0);
  const how = h("section", { class: "sheet stack" }, h("h2", {}, "How we calculate this"), h("p", {}, "Weight collected (kg) × factor = CO2e avoided (kg). CO2e means all greenhouse gases, counted as carbon dioxide. The factor is the saving when recycled material replaces new material."),
    h("div", { class: "table-wrap", tabindex: "0", role: "region", "aria-label": "Factors table" }, h("table", {}, h("thead", {}, h("tr", {}, h("th", { scope: "col" }, "Material"), h("th", { scope: "col", class: "n" }, "Factor"), h("th", { scope: "col", class: "n" }, "Your weight"), h("th", { scope: "col", class: "n" }, "CO2e avoided"))), h("tbody", {}, Object.keys(MATERIALS).map((m) => { const r = d.rows.find((x) => x.material === m); return h("tr", {}, h("td", {}, mat(m)), h("td", { class: "n" }, r.factor ?? "Not counted"), h("td", { class: "n" }, kg(r.weight)), h("td", { class: "n" }, r.co2e === null ? "Not counted" : kg(r.co2e))); })))),
    h("p", { class: "small muted" }, "Source: ", h("a", { href: d.source.url, rel: "noopener" }, d.source.name), ". The source gives tonnes per US short ton, so we divide by 0.907. It describes average conditions in the United States, so treat your result as an estimate. The source has no recycling factor for organic waste, so it isn't counted."));
  add(view, heading("Impact", "From real collections only, weighed by the company."));
  if (!rows.length) { add(view, empty("glass", "Your impact starts with a pickup", "After a company collects and weighs your items, you'll see the result here.", link("/Recyclables.html", "Request a pickup")), how); return; }
  const a = h("b", {}), b = h("b", {}); countUp(a, d.co2e_kg, (n) => `${number(n, 1)} kg`); countUp(b, d.total_kg, (n) => `${number(n, 1)} kg`);
  add(view, h("div", { class: "figures" }, h("div", {}, a, h("span", {}, "of CO2e avoided, estimated")), h("div", {}, b, h("span", {}, "of material collected"))), h("section", { class: "sheet stack" }, h("h2", {}, "Collected by material"), bars(rows.map((r) => ({ material: r.material, value: r.weight })))), how);
});
