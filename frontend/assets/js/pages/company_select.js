import { start, h, add, fill, api, heading, empty, link, field, MATERIALS, mat, kg, plural, button, dialog, onSubmit, moment, time } from "/assets/js/app.js";
import { timeField, iso, biggest } from "/assets/js/pickup.js";

const DAYS = { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday" }, KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

start(async (view, me) => {
  const [companies, all] = await Promise.all([api("/companies"), api("/items")]);
  let ids = []; try { ids = JSON.parse(sessionStorage.getItem("ecocollect-pick") || "[]"); } catch { /* nothing chosen */ }
  const items = all.filter((i) => ids.includes(i.id) && i.status === "pending"), needed = [...new Set(items.map((i) => i.type))];
  const areas = [...new Set(companies.flatMap((c) => c.areas))].sort((a, b) => a.localeCompare(b));
  const mine = areas.find((a) => a.toLowerCase() === (me.area || "").toLowerCase()) || "";
  const search = field("Search by name", "q", { type: "search", optional: true }), area = field("Area", "area", { options: [["", "All areas"], ...areas.map((a) => [a, a])], value: mine, optional: true }), material = field("Accepts", "material", { options: [["", "Any material"], ...Object.entries(MATERIALS)], optional: true });
  for (const f of [search, area, material]) f.querySelector("label .muted")?.remove();
  const results = h("div", { class: "stack", "aria-live": "polite" });
  const value = (f) => f.querySelector(".input").value;
  function draw() {
    const q = value(search).trim().toLowerCase(), a = value(area), m = value(material);
    const found = companies.filter((c) => (!q || c.name.toLowerCase().includes(q)) && (!a || c.areas.includes(a)) && (!m || c.materials.includes(m)) );
    found.sort((x, y) => fits(y) - fits(x));
    fill(results, h("p", { class: "muted" }, plural(found.length, "company", "companies")), ...found.map(card),
      ...(found.length ? [] : [companies.length ? empty("glass", "No company matches", "Try another area, or clear the filters to see everyone.", button("Clear filters", () => { for (const f of [search, area, material]) f.querySelector(".input").value = ""; draw(); })) : empty("glass", "No companies yet", "No collection company is listed yet. Your items stay safely on your list until one joins.", link("/Recyclables.html", "Back to my items", "btn-line"))]));
  }
  const missing = (c) => needed.filter((m) => !c.materials.includes(m)), fits = (c) => needed.length - missing(c).length;
  function card(c) {
    const no = missing(c), hours = Object.entries(DAYS).filter(([k]) => c.opening_hours[k]);
    return h("article", { class: "sheet stack", "data-company": c.id }, h("div", { class: "row between" }, h("h2", { class: "break" }, c.name), items.length ? (no.length ? h("p", { class: "muted small" }, `Doesn't take ${no.map((m) => MATERIALS[m].toLowerCase()).join(" or ")}`) : button("Choose", () => request(c), "btn-main", { "aria-label": `Choose ${c.name}` })) : null),
      c.description && h("p", { class: "break" }, c.description), h("div", { class: "row" }, c.materials.map(mat)),
      h("dl", { class: "facts" }, h("div", {}, h("dt", {}, "Areas"), h("dd", {}, c.areas.join(", ") || "Ask the company")), c.phone && h("div", {}, h("dt", {}, "Phone"), h("dd", {}, h("a", { href: `tel:${c.phone.replace(/[^+\d]/g, "")}` }, c.phone))), c.address && h("div", {}, h("dt", {}, "Address"), h("dd", {}, c.address))),
      hours.length ? h("details", { class: "small" }, h("summary", {}, "Opening hours"), h("ul", { class: "plain", style: "padding-top:.5rem" }, hours.map(([k, n]) => h("li", { class: "num" }, `${n}: ${c.opening_hours[k].open} to ${c.opening_hours[k].close}`)))) : null);
  }
  add(view, heading("Companies", items.length ? null : "See who collects near you and what they take. To request a pickup, choose your items first.", items.length ? null : link("/Recyclables.html", "Choose items")),
    items.length ? h("div", { class: "note row between" }, h("p", {}, h("strong", {}, `${plural(items.length, "item")}, ${kg(items.reduce((s, i) => s + i.weight, 0))}: `), items.map((i) => i.name).join(", ")), link("/Recyclables.html", "Change", "btn-quiet")) : null,
    companies.length ? h("div", { class: "filters", oninput: draw }, search, area, material) : null, results);
  draw();

  function request(c) {
    const warn = h("p", { class: "note small", hidden: true });
    const f = h("form", { class: "stack", method: "post" }, h("p", { class: "muted" }, "The company will confirm, or suggest another time. They see your address and phone only after they accept."),
      timeField("When suits you?", null), warn, field("Street and building", "address", { value: me.location, maxlength: 255, minLength: 5, autocomplete: "street-address" }),
      h("div", { class: "grid2" }, c.areas.length ? field("Area", "area", { options: [["", "Choose"], ...c.areas.map((a) => [a, a])], value: c.areas.find((a) => a === value(area)) || "" }) : field("Area", "area", { value: me.area, maxlength: 120 }), field("Phone", "phone", { type: "tel", value: me.phone_number, autocomplete: "tel", pattern: "\\+?[0-9 \\(\\)\\-]{6,20}", title: "Enter a valid phone number." })),
      field("Notes for the driver", "notes", { type: "textarea", optional: true, maxlength: 500 }), h("div", { class: "actions" }, h("button", { class: "btn btn-main", type: "submit" }, "Request pickup")));
    f.addEventListener("input", () => { const at = f.elements.at.value; if (!at || !Object.keys(c.opening_hours).length) return; const o = c.opening_hours[KEYS[new Date(at).getDay()]], t = at.slice(11, 16); warn.hidden = Boolean(o && t >= o.open && t <= o.close); warn.textContent = o ? `${c.name} is open from ${o.open} to ${o.close} that day. They may suggest another time.` : `${c.name} is closed that day. They may suggest another time.`; });
    const d = dialog(`Pickup by ${c.name}`, f);
    onSubmit(f, async (x) => {
      const p = await api("/pickups", { body: { company_id: c.id, item_ids: items.map((i) => i.id), preferred_at: iso(x.get("at")), address: x.get("address"), area: x.get("area"), phone: x.get("phone"), notes: x.get("notes") } });
      sessionStorage.removeItem("ecocollect-pick"); d.close();
      moment(biggest(p), "Requested", `${c.name} has your request`, `You asked for ${time(p.preferred_at)}. We'll tell you when they answer.`, link("/pickups.html", "See my pickups"), "paper").addEventListener("close", () => { location.href = "/pickups.html"; });
    });
  }
});
