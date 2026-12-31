import { start, h, add, api, heading, load, empty, link } from "/assets/js/app.js";
import { pickupCard } from "/assets/js/pickup.js";
import { notices } from "/assets/js/company.js";
start(async (view, me) => {
  const list = h("div", { class: "stack-lg" });
  const refresh = () => load(list, () => api("/pickups"), (all) => {
    const need = all.filter((p) => p.status === "accepted"), set = all.filter((p) => p.status === "scheduled").sort((a, b) => new Date(a.scheduled_at) - new Date(b.scheduled_at));
    const part = (t, x) => x.length ? h("section", { class: "stack" }, h("h2", {}, t), x.map((p) => pickupCard(p, "company", refresh))) : null;
    return need.length || set.length ? [part("Needs a time", need), part("Scheduled", set)] : empty("metal", "No pickups under way", "Accept a request and it moves here.", link("/user_requests.html", "See requests"));
  });
  add(view, heading("Pickups", "Accepted pickups, soonest first. Mark each one collected with its real weight."), ...notices(me), list);
  await refresh(); document.getElementById(location.hash.slice(1))?.scrollIntoView();
});
