import { start, h, add, api, heading, field, materialPicker, onSubmit, toast, checkbox, stamp, button } from "/assets/js/app.js";
import { section, save, shared } from "/assets/js/account.js";
const DAYS = { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday" };
start(async (view, me) => {
  const areas = [...me.areas], chips = h("ul", { class: "row plain" }), addArea = field("Service areas", "new_area", { optional: true, maxlength: 80, hint: "Type an area, then press Add. Customers use these to find you." }), input = addArea.querySelector("input");
  addArea.querySelector(".muted").remove();
  const draw = () => chips.replaceChildren(...areas.map((a) => h("li", {}, h("button", { type: "button", class: "btn btn-line", "aria-label": `Remove ${a}`, onclick() { areas.splice(areas.indexOf(a), 1); draw(); input.focus(); } }, a, h("span", { "aria-hidden": "true" }, "×")))));
  const push = () => { const a = input.value.trim(); if (a && areas.length < 30 && !areas.some((x) => x.toLowerCase() === a.toLowerCase())) areas.push(a); input.value = ""; draw(); input.focus(); };
  input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); push(); } }); draw();
  const hours = h("fieldset", { class: "stack" }, h("legend", { class: "label" }, "Opening hours"), Object.entries(DAYS).map(([k, n]) => {
    const o = me.opening_hours[k], times = h("span", { class: "row", hidden: !o }, h("input", { class: "input", type: "time", name: `${k}_open`, value: o?.open || "09:00", "aria-label": `${n} opens`, style: "width:8.5rem" }), "to", h("input", { class: "input", type: "time", name: `${k}_close`, value: o?.close || "17:00", "aria-label": `${n} closes`, style: "width:8.5rem" }));
    return h("div", { class: "row", style: "min-height:2.9rem" }, h("div", { style: "width:8.5rem" }, checkbox(n, `${k}_on`, Boolean(o), { onchange(e) { times.hidden = !e.target.checked; } })), times);
  }));
  const form = h("form", { class: "stack narrow", method: "post" }, field("Company name", "company_name", { value: me.company_name, minLength: 3, maxlength: 120, autocomplete: "organization" }),
    field("What you do", "description", { type: "textarea", value: me.description, optional: true, maxlength: 1000 }), materialPicker("materials", me.materials, { type: "checkbox", legend: "Materials you accept" }),
    h("div", { class: "row", style: "align-items:start" }, h("div", { style: "flex:1 1 14rem" }, addArea), button("Add", push, "btn-line", { style: "margin-top:1.8rem" })), chips,
    h("div", { class: "grid2" }, field("Phone", "phone_number", { type: "tel", value: me.phone_number, optional: true, autocomplete: "tel", pattern: "\\+?[0-9 \\(\\)\\-]{6,20}", title: "Enter a valid phone number." }), field("Address", "address", { value: me.address, optional: true, maxlength: 255, autocomplete: "street-address" })), hours, save("Save profile"));
  onSubmit(form, async (f) => {
    if (input.value.trim()) push();
    const opening_hours = {}; for (const k of Object.keys(DAYS)) if (f.get(`${k}_on`)) opening_hours[k] = { open: f.get(`${k}_open`), close: f.get(`${k}_close`) };
    await api("/me/company", { method: "PUT", body: { company_name: f.get("company_name"), description: f.get("description"), materials: f.getAll("materials"), areas, phone_number: f.get("phone_number"), address: f.get("address"), opening_hours } });
    toast("Profile saved.");
  });
  add(view, heading("Settings", null, stamp(me.approval, me.approval === "pending" ? "Waiting for approval" : null)), section("Company profile", "Customers see this when they choose a company.", form), ...shared(me));
});
