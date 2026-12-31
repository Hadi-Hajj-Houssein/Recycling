import { start, h, add, fill, api, heading, link, field, kg, plural } from "/assets/js/app.js";
import { report } from "/assets/js/report.js";
import { pickupCard } from "/assets/js/pickup.js";
start(async (view) => {
  add(view, heading("Collected", "Everything your company collected, by month and material."), ...report("Your reports fill in after your first collection.", link("/user_requests.html", "See requests")));
  const done = (await api("/pickups")).filter((p) => !["requested", "accepted", "scheduled"].includes(p.status));
  if (!done.length) return;
  const q = field("Search finished pickups", "q", { type: "search", optional: true, placeholder: "Customer, item or area" }), list = h("div", { class: "stack", "aria-live": "polite" });
  const draw = () => { const t = q.querySelector("input").value.trim().toLowerCase(), f = done.filter((p) => !t || [p.customer, p.area, ...p.items.map((i) => i.name)].some((x) => x.toLowerCase().includes(t))); fill(list, h("p", { class: "muted" }, plural(f.length, "pickup")), ...f.slice(0, 50).map((p) => pickupCard(p, "company", () => location.reload()))); };
  q.addEventListener("input", draw); draw(); add(view, h("section", { class: "stack" }, h("h2", {}, "Finished pickups"), h("div", { class: "filters" }, q), list));
});
