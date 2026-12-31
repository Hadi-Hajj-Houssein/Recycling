// The pickup card and the actions on it, used by both users and companies.
import { h, api, stamp, mat, kg, time, day, plural, dialog, field, onSubmit, toast, button, moment, localValue, countUp, number, STATUS, $ } from "/assets/js/app.js";

const STEPS = ["requested", "accepted", "scheduled", "collected"];
const WHO = { user: "customer", company: "company", system: "EcoCollect" };
export const biggest = (p) => [...p.items].sort((a, b) => (b.collected_weight ?? b.weight) - (a.collected_weight ?? a.weight))[0]?.type || "paper";
export const isOpen = (p) => STEPS.slice(0, 3).includes(p.status);

function track(p) {
  if (!STEPS.includes(p.status)) return null;
  const at = STEPS.indexOf(p.status);
  return h("ol", { class: "track", "aria-label": "Progress" }, STEPS.map((s, i) => h("li", { "data-done": i <= at, "aria-current": i === at ? "step" : null }, STATUS[s])));
}
const fact = (label, value) => value && h("div", {}, h("dt", {}, label), h("dd", {}, value));
export const timeField = (label, value, extra = {}) => field(label, "at", { type: "datetime-local", value: value ? localValue(new Date(value)) : "", min: localValue(new Date(Date.now() + 45 * 60000)), max: localValue(new Date(Date.now() + 179 * 864e5)), ...extra });
export const iso = (local) => new Date(local).toISOString();

function form(title, fields, submitLabel, send, kind = "btn-main") {
  const f = h("form", { class: "stack", method: "post" }, fields, h("div", { class: "actions" }, h("button", { class: "btn " + kind, type: "submit" }, submitLabel)));
  const d = dialog(title, f);
  onSubmit(f, async (data) => { await send(data); d.close(); });
  return d;
}

export function pickupCard(p, role, done) {
  const post = async (action, body, message) => { const saved = await api(`/pickups/${p.id}/${action}`, { body }); if (message) toast(message); await done(); return saved; };
  const reason = (title, action, label, message) => form(title, [field("Reason", "reason", { type: "textarea", maxlength: 300, minLength: 3, hint: role === "user" ? "The company will see this." : "The customer will see this." })], label, (d) => post(action, { reason: d.get("reason") }, message), "btn-bad");
  const cancel = () => reason(`Cancel pickup #${p.id}?`, "cancel", "Cancel this pickup", role === "user" ? "Pickup cancelled. Your items are back on your list." : "Pickup cancelled.");
  const acts = [];
  if (role === "user" && isOpen(p)) acts.push(
    button("Cancel pickup", cancel, "btn-quiet"),
    button("Ask for another time", () => form("Ask for another time", [h("p", { class: "muted" }, "The company will need to accept the new time."), timeField("New time", p.scheduled_at || p.preferred_at)], "Send new time", (d) => post("reschedule", { at: iso(d.get("at")) }, "New time sent to the company."))));
  if (role === "company" && p.status === "requested") acts.push(
    button("Decline", () => reason(`Decline request #${p.id}?`, "decline", "Decline request", "Request declined."), "btn-line"),
    button("Accept", () => form(`Accept request #${p.id}`, [h("p", {}, "The customer asked for ", h("strong", {}, time(p.preferred_at)), "."), timeField("Pickup time", new Date(p.preferred_at) > new Date() ? p.preferred_at : "", { optional: true, hint: "Leave it empty to accept now and set the time later." })], "Accept request",
      async (d) => { const at = d.get("at"); await post("accept", at ? { at: iso(at) } : {}, at ? "Accepted and scheduled." : "Accepted. Set a time when you're ready."); }), "btn-main"));
  if (role === "company" && ["accepted", "scheduled"].includes(p.status)) acts.push(
    button("Cancel pickup", cancel, "btn-quiet"),
    button(p.status === "accepted" ? "Set a time" : "Change time", () => form(p.status === "accepted" ? "Set the pickup time" : "Change the pickup time", [timeField("Pickup time", p.scheduled_at || p.preferred_at)], "Save time", (d) => post("reschedule", { at: iso(d.get("at")) }, "Time saved. The customer was told."))),
    button("Mark collected", () => collect(p, post), "btn-main"));
  const when = p.status === "collected" ? day(p.collected_at) : p.scheduled_at ? time(p.scheduled_at) : `Asked for ${time(p.preferred_at)}`;
  return h("article", { class: "sheet pickup", id: `pickup-${p.id}`, "data-status": p.status, "aria-label": `Pickup ${p.id}` },
    h("div", { class: "row between" }, h("div", {}, h("h2", { class: "when break" }, role === "user" ? p.company.name : p.customer), h("p", {}, when)), stamp(p.status)),
    track(p),
    p.reason && h("p", { class: "note break" }, h("strong", {}, `${STATUS[p.status]}: `), p.reason),
    h("ul", { class: "row plain" }, p.items.map((i) => h("li", { class: "break" }, mat(i.type), h("span", { class: "muted small" }, ` ${i.name}, ${kg(i.collected_weight ?? i.weight)}`)))),
    h("dl", { class: "facts" }, fact("Weight", kg(p.weight)), fact("Area", p.area), fact("Address", p.address), fact("Phone", role === "user" ? p.company.phone && h("a", { href: `tel:${p.company.phone.replace(/[^+\d]/g, "")}` }, p.company.phone) : p.phone && h("a", { href: `tel:${p.phone.replace(/[^+\d]/g, "")}` }, p.phone)), fact("Notes", p.notes), p.points ? fact("Ecopoints", number(p.points)) : null),
    role === "company" && p.status === "requested" && h("p", { class: "muted small" }, "You'll see the address and phone number after you accept."),
    h("div", { class: "row between" }, h("details", { class: "small" }, h("summary", {}, "What happened so far"), h("ul", { class: "plain", style: "padding:.5rem 0 0 1rem" }, p.events.map((e) => h("li", { class: "break" }, `${time(e.at)}: ${STATUS[e.status].toLowerCase()} by the ${WHO[e.actor]}${e.note ? `. ${e.note}` : ""}`)))), h("div", { class: "actions" }, acts)));
}

function collect(p, post) {
  const total = h("strong", { class: "num" }, kg(p.weight));
  const f = h("form", { class: "stack", method: "post" }, h("p", { class: "muted" }, "Enter what the scale shows. The customer's Ecopoints come from these weights. Use 0 for anything you didn't take."),
    p.items.map((i) => { const x = field(`${i.name} (kg)`, `w${i.id}`, { type: "number", value: i.weight, min: "0", max: "1000", step: "0.01", inputmode: "decimal", hint: i.photo ? null : `The customer wrote ${kg(i.weight)}` }); return i.photo ? h("div", { class: "row", style: "flex-wrap:nowrap" }, h("img", { class: "thumb", src: i.photo, alt: `Photo of ${i.name}` }), h("div", { style: "flex:1;min-width:0" }, x)) : x; }),
    h("p", { "aria-live": "polite" }, "Total: ", total), h("div", { class: "actions" }, h("button", { type: "submit", class: "btn btn-main" }, "Confirm collection")));
  const weights = () => Object.fromEntries(p.items.map((i) => [i.id, Number(f.elements[`w${i.id}`].value)]));
  f.addEventListener("input", () => { total.textContent = kg(Object.values(weights()).reduce((a, b) => a + b, 0)); });
  const d = dialog(`Collect pickup #${p.id}`, f);
  onSubmit(f, async () => {
    const saved = await post("collect", { weights: weights() }); d.close();
    const sum = h("span", {}); moment(biggest(p), "Collected", [sum, " on its way to a second life"], "The customer has been told, and their Ecopoints were added.", null);
    countUp(sum, saved.weight, (n) => kg(n));
  });
}

/** Shows the celebration once for each newly collected pickup. */
export function celebrate(pickups) {
  let seen = []; try { seen = JSON.parse(localStorage.getItem("ecocollect-seen") || "[]"); } catch { /* storage is blocked */ }
  const fresh = pickups.find((p) => p.status === "collected" && p.points && !seen.includes(p.id) && Date.now() - new Date(p.collected_at) < 7 * 864e5);
  if (!fresh) return;
  try { localStorage.setItem("ecocollect-seen", JSON.stringify([...seen, fresh.id].slice(-50))); } catch { return; }
  const n = h("span", {}); moment(biggest(fresh), "Collected", [n, " Ecopoints for you"], `${fresh.company.name} collected ${kg(fresh.weight)}.`, h("a", { class: "btn btn-main", href: "/impact.html" }, "See your impact")); countUp(n, fresh.points);
}
export { plural };
