import { start, h, add, api, heading, empty, link, countUp, number, kg, day } from "/assets/js/app.js";
start(async (view) => {
  const d = await api("/points"), total = h("b", {}); countUp(total, d.total);
  add(view, heading("Ecopoints", `You get ${d.per_kg} points for every kilogram a company collects and weighs.`));
  if (!d.entries.length) { add(view, empty("metal", "No points yet", "Points arrive when a company confirms your first collection.", link("/Recyclables.html", "Request a pickup"))); return; }
  add(view, h("div", { class: "figures" }, h("div", {}, total, h("span", {}, "Ecopoints in total")), h("div", {}, h("b", {}, number(d.entries.length)), h("span", {}, d.entries.length === 1 ? "collection" : "collections"))),
    h("section", { class: "sheet stack" }, h("h2", {}, "Where they came from"), h("div", { class: "table-wrap", tabindex: "0", role: "region", "aria-label": "Ecopoints table" }, h("table", {}, h("thead", {}, h("tr", {}, ["Date", "Company"].map((t) => h("th", { scope: "col" }, t)), ["Weight", "Points"].map((t) => h("th", { scope: "col", class: "n" }, t)))), h("tbody", {}, d.entries.map((e) => h("tr", {}, h("td", {}, day(e.at)), h("td", { class: "break" }, e.company), h("td", { class: "n" }, kg(e.weight)), h("td", { class: "n" }, `+${number(e.points)}`))))))),
    h("p", { class: "muted small" }, "Ecopoints show your progress. They have no cash value."));
});
