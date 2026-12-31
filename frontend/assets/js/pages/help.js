import { $, api, onSubmit, h } from "/assets/js/app.js";
const form = $("form");
api("/session").then((s) => s.role && api("/me")).then((me) => { if (!me) return; form.elements.email.value ||= me.email; if (me.role !== "admin") form.elements.name.value ||= me.name; const a = $("#account"); a.textContent = "My account"; a.href = me.role === "company" ? "/company_dashboard.html" : me.role === "admin" ? "/admin.html" : "/dashboard.html"; }).catch(() => {});
onSubmit(form, async (f) => { const r = await api("/contact", { body: Object.fromEntries(f) }); const done = h("div", { class: "note note-good", role: "status", tabindex: "-1" }, h("strong", {}, r.message), " We'll answer by email."); form.replaceWith(done); done.focus(); });
