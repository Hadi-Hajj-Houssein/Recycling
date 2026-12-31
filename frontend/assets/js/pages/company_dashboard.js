import { start, h, fill, api, heading, link, countUp, kg, empty, plural, number, setCount } from "/assets/js/app.js";
import { pickupCard } from "/assets/js/pickup.js";
import { notices } from "/assets/js/company.js";
start(async function run(view, me) {
  const [d, pickups] = await Promise.all([api("/dashboard"), api("/pickups")]);
  const by = (s) => pickups.filter((p) => p.status === s), waiting = by("requested"), today = new Date().toDateString();
  const next = by("scheduled").sort((a, b) => new Date(a.scheduled_at) - new Date(b.scheduled_at)), now = next.filter((p) => new Date(p.scheduled_at).toDateString() === today || new Date(p.scheduled_at) < new Date());
  const big = h("b", {}); countUp(big, d.collected_kg, (n) => `${number(n, n < 100 ? 1 : 0)} kg`); setCount(waiting.length);
  const fig = (n, t) => h("div", {}, h("b", {}, number(n)), h("span", {}, t));
  fill(view, heading(me.name, plural(now.length, "pickup") + " to do today."), ...notices(me),
    h("div", { class: "figures" }, h("div", {}, big, h("span", {}, "collected and weighed")), fig(waiting.length, waiting.length === 1 ? "request to answer" : "requests to answer"), fig(by("accepted").length, "accepted, need a time"), fig(next.length, "scheduled")),
    h("section", { class: "stack" }, h("div", { class: "row between" }, h("h2", {}, "Answer first"), waiting.length > 1 && link("/user_requests.html", `All ${waiting.length} requests`, "btn-quiet")),
      waiting.length ? pickupCard(waiting.at(-1), "company", () => run(view, me)) : empty("paper", "No requests waiting", "New requests show up here and under the bell.")),
    h("section", { class: "stack" }, h("div", { class: "row between" }, h("h2", {}, "Next pickup"), next.length > 1 && link("/company_calendar.html", "Open calendar", "btn-quiet")), next.length ? pickupCard(next[0], "company", () => run(view, me)) : h("p", { class: "muted" }, "Nothing scheduled.")));
});
