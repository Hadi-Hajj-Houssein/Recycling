// Notices that every company page may need to show.
import { h, link } from "/assets/js/app.js";
export function notices(me) {
  const out = [];
  if (me.approval === "pending") out.push(h("div", { class: "note" }, h("strong", {}, "Your company is waiting for approval. "), "We check every new company before customers can see it. You'll get a message here when it's done."));
  if (["rejected", "suspended"].includes(me.approval)) out.push(h("div", { class: "note row between" }, h("p", {}, h("strong", {}, me.approval === "rejected" ? "Your company was not approved. " : "Your company is suspended. "), "Contact us if you think this is a mistake."), link("/help.html#contact", "Contact us", "btn-line")));
  if (!me.materials.length || !me.areas.length) out.push(h("div", { class: "note row between" }, h("p", {}, h("strong", {}, me.materials.length ? "Add the areas you serve. " : "Add the materials you accept. "), me.materials.length ? "Customers filter companies by area." : "Customers can't find you until you do."), link("/company_settings.html", "Complete profile", "btn-line")));
  return out;
}
