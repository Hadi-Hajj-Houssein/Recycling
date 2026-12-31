// Log in, sign up, verify, forgot and reset. The forms are in the pages; this connects them.
import { $, h, api, onSubmit, HOME, toast, showPassword, button, busy } from "/assets/js/app.js";
const form = $("form[data-form]"), kind = form?.dataset.form, query = new URLSearchParams(location.search);
document.querySelectorAll(".pass input").forEach((i) => i.after(showPassword(i)));
const note = (text) => { const n = $("#note"); n.textContent = text; n.hidden = false; };
const remember = (email) => { try { sessionStorage.setItem("ecocollect-email", email); } catch { /* the person types it again */ } };
const recall = () => { try { return sessionStorage.getItem("ecocollect-email") || ""; } catch { return ""; } };
// Only our own pages, never another site.
const next = (role) => { const n = query.get("next") || ""; return /^\/[A-Za-z_-]+\.html$/.test(n) ? n : HOME[role]; };

if (kind === "login") {
  if (query.has("verified")) note("Your email is verified. Log in to begin.");
  if (query.has("reset")) note("Your password is changed. Log in with the new one.");
  if (query.has("next")) note("Please log in to continue.");
  form.elements.email.value = recall();
  onSubmit(form, async (f) => {
    try { const r = await api("/login", { body: { email: f.get("email"), password: f.get("password"), remember: f.has("remember") } }); location.href = next(r.role); }
    catch (e) { if (e.code === "verify_email") { remember(f.get("email")); await api("/verify/resend", { body: { email: f.get("email") } }).catch(() => {}); location.href = "/verify.html"; return; } throw e; }
  });
}
if (kind === "signup-user" || kind === "signup-company") onSubmit(form, async (f) => {
  const user = kind === "signup-user", body = { email: f.get("email"), password: f.get("password"), accept_terms: f.has("accept_terms"), [user ? "username" : "company_name"]: f.get(user ? "username" : "company_name") };
  const r = await api(user ? "/signup/user" : "/signup/company", { body }); remember(body.email);
  location.href = r.verify ? "/verify.html" + (r.email_sent ? "" : "?unsent") : "/login.html?verified";
});
if (kind === "verify") {
  form.elements.email.value = recall();
  if (query.has("unsent")) note("Your account is ready, but the email didn't go out. Press \"Send a new code\" to try again.");
  onSubmit(form, async (f) => { await api("/verify", { body: { email: f.get("email"), code: f.get("code") } }); location.href = "/login.html?verified"; });
  $("#resend").replaceWith(button("Send a new code", (e) => { const mail = form.elements.email; if (!mail.checkValidity()) { mail.focus(); toast("Enter your email first.", true); return; } busy(e.currentTarget, async () => { const r = await api("/verify/resend", { body: { email: mail.value } }); toast(r.message); }); }, "btn-line"));
}
if (kind === "forgot") onSubmit(form, async (f) => { const r = await api("/password/forgot", { body: { email: f.get("email") } }); form.replaceWith(h("div", { class: "note note-good", role: "status", tabindex: "-1" }, h("strong", {}, "Check your inbox. "), r.message, " Look in spam too.")); });
if (kind === "reset") {
  const token = new URLSearchParams(location.hash.slice(1)).get("token"); history.replaceState(null, "", location.pathname);
  if (!token) form.replaceWith(h("div", { class: "stack" }, h("p", { class: "form-error" }, "This link is incomplete. Open it again from your email, or ask for a new one."), h("a", { class: "btn btn-main", href: "/forgot-password.html" }, "Get a new link")));
  else onSubmit(form, async (f) => { await api("/password/reset", { body: { token, password: f.get("password") } }); location.href = "/login.html?reset"; });
}
