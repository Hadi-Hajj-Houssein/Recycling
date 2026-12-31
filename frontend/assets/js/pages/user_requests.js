import { start, h, add, api, heading, load, empty, setCount } from "/assets/js/app.js";
import { pickupCard } from "/assets/js/pickup.js";
import { notices } from "/assets/js/company.js";
start(async (view, me) => {
  const list = h("div", { class: "stack" });
  const refresh = () => load(list, () => api("/pickups"), (all) => { const w = all.filter((p) => p.status === "requested").reverse(); setCount(w.length); return w.length ? w.map((p) => pickupCard(p, "company", refresh)) : empty("paper", "No requests waiting", "When a customer chooses your company, the request appears here."); });
  add(view, heading("Requests", "Oldest first. Accept with a time, or decline with a reason the customer will see."), ...notices(me), list); refresh();
});
