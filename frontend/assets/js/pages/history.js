import { start, h, api, heading, empty, link, field, MATERIALS, STATUS, mat, kg, day, stamp, plural, button } from "/assets/js/app.js";
import { pickupCard } from "/assets/js/pickup.js";

start(async function run(view) {
  view.replaceChildren();
  const [pickups, items] = await Promise.all([api("/pickups"), api("/items")]);
  const old = items.filter((i) => i.status === "collected" && !i.pickup_id);
  view.append(heading("History", "Every pickup you asked for, and what happened to it."));
  if (!pickups.length && !old.length) { view.append(empty("glass", "No history yet", "Your pickups will be listed here from the first request.", link("/Recyclables.html", "Request a pickup"))); return; }
  const f = { q: field("Search", "q", { type: "search", optional: true, placeholder: "Item or company" }), material: field("Material", "material", { options: [["", "All"], ...Object.entries(MATERIALS)], optional: true }), status: field("Status", "status", { options: [["", "All"], ...["requested", "accepted", "scheduled", "collected", "declined", "cancelled"].map((s) => [s, STATUS[s]])], optional: true }), from: field("From", "from", { type: "date", optional: true }), to: field("To", "to", { type: "date", optional: true }) };
  for (const x of Object.values(f)) x.querySelector(".muted")?.remove();
  const results = h("div", { class: "stack", "aria-live": "polite" }), v = (k) => f[k].querySelector(".input").value;
  const draw = () => {
    const q = v("q").trim().toLowerCase(), from = v("from") && new Date(v("from") + "T00:00"), to = v("to") && new Date(v("to") + "T23:59:59");
    const found = pickups.filter((p) => { const d = new Date(p.collected_at || p.scheduled_at || p.created_at); return (!q || [p.company.name, ...p.items.map((i) => i.name)].some((t) => t.toLowerCase().includes(q))) && (!v("material") || p.items.some((i) => i.type === v("material"))) && (!v("status") || p.status === v("status")) && (!from || d >= from) && (!to || d <= to); });
    results.replaceChildren(h("p", { class: "muted" }, plural(found.length, "pickup")), ...found.map((p) => pickupCard(p, "user", () => run(view))), ...(found.length ? [] : [empty("paper", "Nothing matches", "Try a wider date range or fewer filters.", button("Clear filters", () => { for (const x of Object.values(f)) x.querySelector(".input").value = ""; draw(); }))]));
  };
  view.append(h("div", { class: "filters", oninput: draw }, Object.values(f)), results);
  if (old.length) view.append(h("section", { class: "stack" }, h("h2", {}, "Marked collected earlier"), h("p", { class: "muted" }, "From before companies confirmed weights, so these have no Ecopoints."), h("ul", { class: "list" }, old.map((i) => h("li", { class: "sheet row between" }, h("span", { class: "break" }, i.name), mat(i.type), h("span", {}, kg(i.weight)), h("span", { class: "muted" }, day(i.date)), stamp("collected"))))));
  draw();
});
