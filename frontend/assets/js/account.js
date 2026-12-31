// Settings sections that users and companies share.
import { h, add, api, field, checkbox, onSubmit, toast, dialog, button, busy } from "/assets/js/app.js";

export const section = (title, text, body) => h("section", { class: "sheet stack" }, h("div", {}, h("h2", {}, title), text && h("p", { class: "muted" }, text)), body);
export const save = (label = "Save") => h("div", {}, h("button", { type: "submit", class: "btn btn-main" }, label));

export function shared(me) {
  const email = h("form", { class: "stack narrow", method: "post" }, h("p", {}, "Now: ", h("strong", { class: "break" }, me.email)), h("div", { class: "grid2" }, field("New email", "email", { type: "email", autocomplete: "email" }), field("Your password", "password", { type: "password", autocomplete: "current-password" })), save("Send code"));
  onSubmit(email, async (f) => {
    await api("/me/email", { body: { email: f.get("email"), password: f.get("password") } });
    const code = h("form", { class: "stack", method: "post" }, h("p", {}, `Enter the 6-digit code we sent to ${f.get("email")}.`), field("Code", "code", { inputmode: "numeric", autocomplete: "one-time-code", pattern: "\\d{6}", title: "The code has 6 digits.", maxlength: 6 }), save("Confirm new email"));
    const d = dialog("Confirm your new email", code);
    onSubmit(code, async (c) => { await api("/me/email/confirm", { body: { code: c.get("code") } }); d.close(); toast("Email changed."); setTimeout(() => location.reload(), 900); });
  });
  const pass = h("form", { class: "stack narrow", method: "post" }, h("input", { type: "email", autocomplete: "username", value: me.email, hidden: true, readOnly: true }), h("div", { class: "grid2" }, field("Current password", "current_password", { type: "password", autocomplete: "current-password" }), field("New password", "new_password", { type: "password", autocomplete: "new-password", minLength: 8, maxlength: 128, hint: "8 characters or more." })), save("Change password"));
  onSubmit(pass, async (f) => { const r = await api("/me/password", { body: { current_password: f.get("current_password"), new_password: f.get("new_password") } }); pass.reset(); toast(r.message); });

  const prefs = h("div", { class: "stack" });
  const change = async (e) => { const body = Object.fromEntries([...prefs.querySelectorAll("input")].map((i) => [i.name, i.checked])); try { await api("/me/preferences", { method: "PUT", body }); toast("Saved."); } catch (x) { e.target.checked = !e.target.checked; toast(x.message, true); } };
  add(prefs, checkbox("Email me when a pickup changes", "email_updates", me.email_updates, { onchange: change }));
  if (me.role === "user") add(prefs, checkbox("Show my username on the leaderboard", "on_leaderboard", me.on_leaderboard, { onchange: change }));

  const download = (e) => busy(e.currentTarget, async () => { const d = await api("/me/export"), a = h("a", { href: URL.createObjectURL(new Blob([JSON.stringify(d, null, 2)], { type: "application/json" })), download: "ecocollect-my-data.json" }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); });
  const remove = () => {
    const f = h("form", { class: "stack", method: "post" }, h("p", {}, me.role === "user" ? "Open pickups are cancelled, and your name, contact details, photos and notes are removed. Collected weights stay without your name, so company records still add up. You lose your Ecopoints." : "Open pickups are cancelled, customers get their items back, and your profile is removed. Past collections stay without your company name."), h("p", {}, h("strong", {}, "This can't be undone.")), field("Your password", "password", { type: "password", autocomplete: "current-password" }), h("div", { class: "actions" }, button("Keep my account", () => d.close()), h("button", { type: "submit", class: "btn btn-bad" }, "Delete my account")));
    const d = dialog("Delete your account?", f);
    onSubmit(f, async (x) => { await api("/me/delete", { body: { password: x.get("password") } }); sessionStorage.clear(); location.href = "/?deleted"; });
  };
  return [section("Notifications", "News always appears under the bell. Email is optional.", prefs), section("Email address", null, email), section("Password", "Changing it logs out your other devices.", pass),
    section("Your data", null, h("div", { class: "row" }, button("Download my data", download), button("Delete my account", remove, "btn-bad")))];
}
