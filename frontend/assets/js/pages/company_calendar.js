import { start, h, add, fill, api, heading, button, dialog, empty, plural, time } from "/assets/js/app.js";
import { pickupCard } from "/assets/js/pickup.js";
start(async (view) => {
  let pickups = []; const now = new Date(), cur = new Date(now.getFullYear(), now.getMonth(), 1), box = h("div", { class: "stack" }), title = h("h2", { "aria-live": "polite" });
  const refresh = async () => { pickups = (await api("/pickups")).filter((p) => p.status === "scheduled").sort((a, b) => new Date(a.scheduled_at) - new Date(b.scheduled_at)); draw(); };
  const open = (p) => { const d = dialog(`Pickup #${p.id}`, pickupCard(p, "company", async () => { d.close(); await refresh(); })); };
  const move = (n) => { if (n) cur.setMonth(cur.getMonth() + n); else cur.setFullYear(now.getFullYear(), now.getMonth(), 1); draw(); };
  const hour = (v) => new Date(v).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  function draw() {
    title.textContent = cur.toLocaleDateString("en-GB", { month: "long", year: "numeric" });
    const first = new Date(cur), cells = []; first.setDate(1 - (first.getDay() + 6) % 7);
    for (let i = 0; i < 42; i++) {
      const d = new Date(first); d.setDate(first.getDate() + i); if (i >= 35 && d.getMonth() !== cur.getMonth()) break;
      const on = pickups.filter((p) => new Date(p.scheduled_at).toDateString() === d.toDateString());
      cells.push(h("div", { class: [d.getMonth() !== cur.getMonth() && "out", d.toDateString() === now.toDateString() && "today"].filter(Boolean).join(" ") }, h("span", { class: "small" }, d.getDate()), on.map((p) => h("button", { type: "button", onclick: () => open(p), "aria-label": `${time(p.scheduled_at)}, ${p.customer}, ${p.area}` }, `${hour(p.scheduled_at)} ${p.customer}`))));
    }
    const month = pickups.filter((p) => { const d = new Date(p.scheduled_at); return d.getMonth() === cur.getMonth() && d.getFullYear() === cur.getFullYear(); });
    fill(box, h("p", { class: "muted" }, plural(month.length, "pickup") + " this month"), h("div", { class: "cal cal-grid" }, ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => h("div", { class: "dow" }, d)), cells),
      h("div", { class: "cal-agenda" }, month.length ? h("ul", { class: "list" }, month.map((p) => h("li", {}, h("button", { type: "button", class: "sheet", style: "width:100%;border:0;text-align:left", onclick: () => open(p) }, h("strong", {}, time(p.scheduled_at)), h("div", { class: "break" }, `${p.customer}, ${p.area}`))))) : empty("paper", "Nothing this month", "Scheduled pickups appear on their day.")));
  }
  add(view, heading("Calendar", "Your scheduled pickups."), h("div", { class: "row between" }, title, h("div", { class: "row" }, button("Previous", () => move(-1)), button("Today", () => move(0)), button("Next", () => move(1)))), box); await refresh();
});
