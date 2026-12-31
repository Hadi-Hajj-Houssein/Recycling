import { start, h, fill, api, heading, link, countUp, kg, number, empty, plural, material } from "/assets/js/app.js";
import { pickupCard, isOpen, celebrate } from "/assets/js/pickup.js";

start(async function run(view, me) {
  const [d, pickups] = await Promise.all([api("/dashboard"), api("/pickups")]);
  const open = pickups.filter(isOpen).sort((a, b) => new Date(a.scheduled_at || a.preferred_at) - new Date(b.scheduled_at || b.preferred_at));
  const fig = (value, label, format) => { const b = h("b", {}); countUp(b, value, format); return h("div", {}, b, h("span", {}, label)); };
  const isNew = !d.logged && !pickups.length;
  fill(view, 
    heading(`Hello, ${me.name}`, isNew ? "Three steps to your first pickup." : null, link("/Recyclables.html?add", "Log an item")),
    isNew ? h("ol", { class: "plain cols three" }, [["plastic", "Log what you have", "Add your bottles, boxes, cans or old electronics, with a rough weight."], ["paper", "Choose a company", "See who collects your materials in your area, and pick a time."], ["metal", "Hand it over", "The company weighs it. You get 10 Ecopoints for every kilogram."]]
      .map(([m, t, x], i) => h("li", { class: "sheet fold stack" }, h("div", { style: "width:4.5rem" }, material(m)), h("h2", {}, `${i + 1}. ${t}`), h("p", { class: "muted" }, x))))
      : h("div", { class: "figures" }, fig(d.collected_kg, "collected from you, weighed by companies", (n) => kg(Math.round(n * 10) / 10)), fig(d.points, "Ecopoints"), fig(d.logged, "items waiting on your list"), fig(d.co2e_kg, "CO2e avoided, estimated", (n) => `${number(n, 1)} kg`)),
    d.logged > 0 && h("div", { class: "note row between" }, h("p", {}, `${plural(d.logged, "item is", "items are")} ready. Choose a company to collect ${d.logged === 1 ? "it" : "them"}.`), link("/Recyclables.html", "Request a pickup", "btn-line")),
    !isNew && h("section", { class: "stack" }, h("div", { class: "row between" }, h("h2", {}, open.length ? "Next pickup" : "Pickups"), open.length > 1 && link("/pickups.html", `All ${open.length} pickups`, "btn-quiet")),
      open.length ? pickupCard(open[0], "user", () => run(view, me)) : empty("paper", "No pickup planned", "Log your recyclables, choose a company and pick a time.", link("/Recyclables.html", "Go to my items", "btn-line"))));
  celebrate(pickups);
});
