import { start, h, add, api, heading, load, empty, link } from "/assets/js/app.js";
import { pickupCard, isOpen, celebrate } from "/assets/js/pickup.js";

start(async (view) => {
  const list = h("div", { class: "stack-lg" });
  const refresh = () => load(list, () => api("/pickups"), (all) => {
    const open = all.filter(isOpen), recent = all.filter((p) => !isOpen(p)).slice(0, 3);
    return [open.length ? h("section", { class: "stack", "aria-label": "Under way" }, open.map((p) => pickupCard(p, "user", refresh))) : empty("metal", "No pickup under way", "Tick the items you want collected, choose a company and pick a time.", link("/Recyclables.html", "Go to my items")),
      recent.length ? h("section", { class: "stack" }, h("div", { class: "row between" }, h("h2", {}, "Recently finished"), link("/history.html", "Full history", "btn-quiet")), recent.map((p) => pickupCard(p, "user", refresh))) : null];
  });
  add(view, heading("Pickups", "Follow each pickup from request to collection."), list);
  await refresh(); document.getElementById(location.hash.slice(1))?.scrollIntoView();
  celebrate(await api("/pickups"));
});
