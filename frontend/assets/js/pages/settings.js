import { start, h, add, api, heading, field, onSubmit, toast, button, busy } from "/assets/js/app.js";
import { section, save, shared } from "/assets/js/account.js";
start(async (view, me) => {
  let spot = { latitude: me.latitude, longitude: me.longitude };
  const form = h("form", { class: "stack narrow", method: "post" }, field("Username", "username", { value: me.username, minLength: 3, maxlength: 30, hint: "This is the name on the leaderboard." }),
    h("div", { class: "grid2" }, field("First name", "first_name", { value: me.first_name, optional: true, maxlength: 80, autocomplete: "given-name" }), field("Last name", "last_name", { value: me.last_name, optional: true, maxlength: 80, autocomplete: "family-name" })),
    field("Phone", "phone_number", { type: "tel", value: me.phone_number, optional: true, autocomplete: "tel", pattern: "\\+?[0-9 \\(\\)\\-]{6,20}", title: "Enter a valid phone number." }),
    field("Pickup address", "location", { value: me.location, optional: true, maxlength: 255, autocomplete: "street-address", hint: "Filled in for you when you request a pickup." }), field("Area", "area", { value: me.area, optional: true, maxlength: 120, hint: "For example Hamra or Jounieh. Used to show companies near you." }),
    h("div", { class: "row" }, button("Use my location", (e) => busy(e.currentTarget, locate))), save("Save profile"));
  async function locate() {
    if (!navigator.geolocation) { toast("This browser can't share a location. Type your address instead.", true); return; }
    let at; try { at = await new Promise((ok, no) => navigator.geolocation.getCurrentPosition(ok, no, { timeout: 15000 })); } catch (e) { toast(e.code === 1 ? "Location is blocked. Allow it in your browser, or type your address." : "We couldn't find your location. Type your address instead.", true); return; }
    const found = await api("/geo/reverse", { body: { latitude: at.coords.latitude, longitude: at.coords.longitude } });
    spot = { latitude: at.coords.latitude, longitude: at.coords.longitude };
    if (found.location) form.elements.location.value = found.location.slice(0, 255); if (found.area) form.elements.area.value = found.area;
    toast("Check the address, then save.");
  }
  onSubmit(form, async (f) => { await api("/me/user", { method: "PUT", body: { ...Object.fromEntries(f), ...spot } }); toast("Profile saved."); });
  add(view, heading("Settings"), section("Profile", "Companies see your name when you request a pickup, and your address and phone after they accept.", form), ...shared(me));
});
