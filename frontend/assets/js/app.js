// Shared by every page: talking to the server, building the page safely, and the frame around it.
import { mark, material, MATERIALS } from "/assets/js/draw.js";
export { mark, material, MATERIALS };

export const $ = (selector, root = document) => root.querySelector(selector);

/** Builds an element. Text is always added as text, so nothing a person typed can run as code. */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props || {})) {
    if (value === false || value === null || value === undefined) continue;
    if (key.startsWith("on")) el.addEventListener(key.slice(2), value);
    else if (key === "class") el.className = value;
    else if (key === "style") el.style.cssText = value;
    else if (key in el && typeof value !== "string" && key !== "list") el[key] = value;
    else el.setAttribute(key, value === true ? "" : value);
  }
  el.append(...children.flat(3).filter((c) => c !== null && c !== undefined && c !== false));
  return el;
}

/** Like append and replaceChildren, but skips empty parts. */
const real = (kids) => kids.flat(3).filter((c) => c !== null && c !== undefined && c !== false);
export const add = (el, ...kids) => el.append(...real(kids));
export const fill = (el, ...kids) => el.replaceChildren(...real(kids));

export class ApiError extends Error {
  constructor(status, detail, field) { super(typeof detail === "string" ? detail : detail?.message || "Something went wrong. Please try again."); this.status = status; this.code = detail?.code; this.field = field; }
}
export async function api(path, { method, body, form } = {}) {
  let response;
  try {
    response = await fetch("/api" + path, {
      method: method || (body || form ? "POST" : "GET"), credentials: "same-origin",
      headers: { "X-Requested-With": "EcoCollect", ...(body ? { "Content-Type": "application/json" } : {}) },
      body: form || (body ? JSON.stringify(body) : undefined),
    });
  } catch { throw new ApiError(0, "We can't reach EcoCollect. Check your connection and try again."); }
  const data = response.status === 204 ? null : await response.json().catch(() => null);
  if (response.ok) return data;
  if (response.status === 401 && document.body.dataset.role) toLogin();
  throw new ApiError(response.status, data?.detail, data?.field);
}
const toLogin = () => location.replace("/login.html?next=" + encodeURIComponent(location.pathname));

/* ---------- words and numbers ---------- */
export const STATUS = { pending: "Not requested", requested: "Requested", accepted: "Accepted", scheduled: "Scheduled", collected: "Collected", declined: "Declined", cancelled: "Cancelled", approved: "Approved", rejected: "Not approved", suspended: "Suspended" };
export const stamp = (s, label) => h("span", { class: "stamp", "data-s": s }, label || STATUS[s] || s);
export const mat = (type) => h("span", { class: "mat" }, material(type), MATERIALS[type] || type);
export const kg = (n) => `${Number(n || 0).toLocaleString("en", { maximumFractionDigits: 2 })} kg`;
export const number = (n, digits = 0) => Number(n || 0).toLocaleString("en", { maximumFractionDigits: digits });
export const day = (v) => v ? new Date(v).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" }) : "Not known";
export const time = (v) => v ? new Date(v).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "To be agreed";
export const plural = (n, one, many = one + "s") => `${number(n)} ${n === 1 ? one : many}`;
export const localValue = (date) => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
export const reduced = matchMedia("(prefers-reduced-motion: reduce)");

/** Counts up to a real number. Screen readers get the final value at once. */
export function countUp(el, value, format = number) {
  if (reduced.matches || !value) { el.textContent = format(value); return; }
  el.textContent = ""; const shown = h("span", { "aria-hidden": "true" }), start = performance.now();
  el.append(h("span", { class: "sr" }, format(value)), shown);
  const step = (now) => { const t = Math.min(1, Math.max(0, (now - start) / 900)); shown.textContent = format(value * (1 - (1 - t) ** 4)); if (t < 1) requestAnimationFrame(step); };
  shown.textContent = format(0); requestAnimationFrame(step);
}

/* ---------- messages, dialogs, states ---------- */
let toasts;
export function toast(message, bad = false) {
  if (!toasts) { toasts = h("div", { class: "toasts", role: "status", "aria-live": "polite", popover: "manual" }); document.body.append(toasts); }
  toasts.hidePopover?.(); toasts.showPopover?.();  // shown again so it sits above an open dialog
  const el = h("div", { class: "toast", "data-bad": bad }, message);
  toasts.replaceChildren(el);
  setTimeout(() => { el.remove(); if (!toasts.children.length) toasts.hidePopover?.(); }, bad ? 7000 : 4500);
}
export function dialog(title, content, { footer, className = "" } = {}) {
  const id = "d" + Math.random().toString(36).slice(2, 8);
  const el = h("dialog", { class: "modal " + className, "aria-labelledby": id },
    h("div", { class: "modal-in" }, h("header", {}, h("h2", { id }, title),
      h("button", { class: "icon-btn", type: "button", "aria-label": "Close", onclick: () => el.close() }, mark("close"))), content, footer && h("footer", {}, footer)));
  el.addEventListener("close", () => el.remove());
  el.addEventListener("pointerdown", (e) => { if (e.target === el) el.dataset.out = "1"; });
  el.addEventListener("click", (e) => { if (e.target === el && el.dataset.out && !$("form", el)) el.close(); delete el.dataset.out; });
  document.body.append(el); el.showModal();
  $(".modal-in > :not(header) :is(input:not([hidden], [type=file]), select, textarea, a.btn, .btn)", el)?.focus();
  return el;
}
export const button = (label, onclick, kind = "btn-line", props = {}) => h("button", { type: "button", class: "btn " + kind, onclick, ...props }, label);
/** Runs work with the button showing it is busy, and shows a message if it fails. */
export async function busy(btn, work) {
  if (btn.dataset.busy !== undefined) return;
  btn.dataset.busy = ""; btn.setAttribute("aria-disabled", "true");
  try { return await work(); } catch (e) { if (!(e instanceof ApiError)) throw e; toast(e.message, true); } finally { delete btn.dataset.busy; btn.removeAttribute("aria-disabled"); }
}
export const skeleton = (rows = 4) => h("div", { class: "skeleton", role: "status" }, h("span", { class: "sr" }, "Loading"), Array.from({ length: rows }, () => h("i")));
export const empty = (type, title, text, action) => h("div", { class: "empty" }, material(type), h("h2", {}, title), h("p", {}, text), action);
export const link = (href, label, kind = "btn-main") => h("a", { href, class: "btn " + kind }, label);
export function failed(error, retry) {
  return h("div", { class: "empty", role: "alert" }, h("h2", {}, "This didn't load"), h("p", {}, error.message), button("Try again", retry));
}
/** Shows a skeleton, then the content, or an error with a retry button. */
export async function load(target, get, draw, rows) {
  target.replaceChildren(skeleton(rows)); target.setAttribute("aria-busy", "true");
  try { const data = await get(); target.replaceChildren(...[draw(data)].flat().filter(Boolean)); }
  catch (e) { if (!(e instanceof ApiError)) report(e.message); target.replaceChildren(failed(e instanceof ApiError ? e : new Error("Something went wrong on this page."), () => load(target, get, draw, rows))); }
  finally { target.removeAttribute("aria-busy"); }
}
/** The one celebration in the app: the bottle from the homepage is lifted off the street and turns green. */
export function moment(word, title, text, action) {
  const last = h("img", { class: "last", src: "/assets/film/morning-1920.webp", alt: "" }), canvas = h("canvas", { width: 1600, height: 900 });
  const box = dialog(word, [h("div", { "aria-hidden": "true" }, last, !reduced.matches && canvas), h("div", { class: "after" }, h("b", {}, title), h("p", {}, text), action)], { className: "moment" });
  if (!reduced.matches) play(canvas);
  return box;
}
const reel = Array.from({ length: 22 }, (_, i) => `/assets/film/w1/${String(i * 2 + 1).padStart(3, "0")}.webp`);
/** Fetches the pictures early, for example when a booking form opens, so the film starts at once. */
export const rehearse = () => { if (!reduced.matches && !navigator.connection?.saveData) for (const src of reel) new Image().src = src; };
async function play(canvas) {
  const x = canvas.getContext("2d"), shots = reel.map((src) => { const i = new Image(); i.src = src; return i; });
  await Promise.race([Promise.all(shots.map((i) => i.decode().catch(() => {}))), new Promise((r) => setTimeout(r, 1500))]);
  let from; const step = (now) => {
    from ??= now; const at = Math.min(1, (now - from) / 1900) * (shots.length - 1), i = Math.floor(at), show = (n, a) => { const s = shots[n]; if (s?.naturalWidth) { x.globalAlpha = a; x.drawImage(s, 0, 0, 1600, 900); } };
    show(i, 1); if (i + 1 < shots.length) { show(i + 1, at - i); requestAnimationFrame(step); } else canvas.remove();
  };
  requestAnimationFrame(step);
}

/* ---------- forms ---------- */
let ids = 0;
export function field(label, name, { type = "text", value = "", hint, options, optional, ...rest } = {}) {
  const id = `f${++ids}`, common = { id, name, class: "input", "aria-describedby": `${id}h ${id}e`, required: !optional, ...rest };
  let input;
  if (options) input = h("select", common, options.map(([v, l]) => h("option", { value: v, selected: String(v) === String(value) }, l)));
  else if (type === "textarea") { input = h("textarea", common); input.value = value; }
  else input = h("input", { type, ...common, value: String(value ?? "") });
  return h("div", { class: "field" }, h("label", { for: id }, label, optional && h("span", { class: "muted small" }, " (optional)")),
    type === "password" ? h("div", { class: "pass" }, input, showPassword(input)) : input,
    hint && h("span", { class: "hint", id: id + "h" }, hint), h("span", { class: "error", id: id + "e" }));
}
export function showPassword(input) {
  return h("button", { type: "button", "aria-label": "Show password", onclick(e) { const hide = input.type === "text"; input.type = hide ? "password" : "text"; e.currentTarget.textContent = hide ? "Show" : "Hide"; e.currentTarget.setAttribute("aria-label", hide ? "Show password" : "Hide password"); } }, "Show");
}
export const checkbox = (label, name, checked = false, props = {}) => h("label", { class: "check" }, h("input", { type: "checkbox", name, checked, ...props }), h("span", {}, label));
export const materialPicker = (name, chosen, { type = "radio", legend = "Material" } = {}) => h("fieldset", { class: "field" }, h("legend", { class: "label" }, legend),
  h("div", { class: "materials" }, Object.keys(MATERIALS).map((m) => h("label", {}, h("input", { type, name, value: m, checked: [].concat(chosen || []).includes(m), required: type === "radio" }), material(m), MATERIALS[m]))),
  h("span", { class: "error", "data-for": name }));

const problem = (i) => {
  const v = i.validity, label = i.closest(".field")?.querySelector("label, legend")?.firstChild?.textContent || "This";
  if (v.valueMissing) return i.type === "checkbox" ? "Please tick this box to continue." : i.type === "radio" ? "Choose one." : `${label} is needed.`;
  if (v.typeMismatch) return "Enter a full email address, like name@example.com.";
  if (v.tooShort) return `Use at least ${i.minLength} characters.`;
  if (v.rangeUnderflow || v.rangeOverflow) return i.type === "datetime-local" ? "Choose a time in the next 6 months." : `Enter a number from ${i.min} to ${i.max}.`;
  if (v.patternMismatch) return i.title || "Check this value.";
  return i.validationMessage;
};
function setError(input, message) {
  const holder = input.closest(".field") || input.closest(".check")?.parentElement, slot = holder && $(".error", holder);
  if (message) input.setAttribute("aria-invalid", "true"); else input.removeAttribute("aria-invalid");
  if (slot) slot.textContent = message || "";
}
/** Checks the form in the page, sends it, and puts any server message next to the right field. */
export function onSubmit(form, work) {
  form.noValidate = true;
  form.addEventListener("input", (e) => { if (e.target.getAttribute("aria-invalid")) setError(e.target, e.target.checkValidity() ? "" : problem(e.target)); });
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const btn = event.submitter || $("[type=submit]", form);
    if (btn.dataset.busy !== undefined) return;
    $(".form-error", form)?.remove();
    let first = null;
    for (const input of form.elements) { if (!input.willValidate || input.tagName === "BUTTON") continue; const ok = input.checkValidity(); setError(input, ok ? "" : problem(input)); if (!ok && !first) first = input; }
    if (first) { first.focus(); return; }
    btn.dataset.busy = ""; btn.setAttribute("aria-disabled", "true");
    try { await work(new FormData(form), btn); }
    catch (e) {
      if (!(e instanceof ApiError)) throw e;
      const input = e.field && form.elements[e.field], target = input?.focus ? input : null;
      if (target) { setError(target, e.message.replace(/^[^:]+: /, "")); target.focus(); }
      else { const box = h("p", { class: "form-error", role: "alert", tabindex: "-1" }, e.message); form.prepend(box); box.scrollIntoView({ block: "nearest" }); }
    } finally { delete btn.dataset.busy; btn.removeAttribute("aria-disabled"); }
  });
}

/* ---------- the frame around signed-in pages ---------- */
const NAV = {
  user: [["dashboard", "Overview", "home"], ["Recyclables", "My items", "items"], ["pickups", "Pickups", "truck"], ["company_select", "Companies", "calendar"], ["history", "History"], ["impact", "Impact"], ["ecopoints", "Ecopoints"], ["leaderboard", "Leaderboard"], ["reports", "Reports"], ["settings", "Settings"]],
  company: [["company_dashboard", "Overview", "home"], ["user_requests", "Requests", "inbox"], ["pending_pickups", "Pickups", "truck"], ["company_calendar", "Calendar", "calendar"], ["company_collected_materials", "Collected"], ["company_settings", "Settings"]],
  admin: [["admin", "Admin", "home"]],
};
export const HOME = { user: "/dashboard.html", company: "/company_dashboard.html", admin: "/admin.html" };
const page = location.pathname.replace(/^\/|\.html$/g, "") || "index";

export async function logout() { try { await api("/logout", { method: "POST" }); } catch (e) { if (e.status !== 401) { toast(e.message, true); return; } } sessionStorage.clear(); location.href = "/login.html"; }

function frame(me) {
  const nav = NAV[me.role], main = $("#main");
  const current = (p) => p === page ? { "aria-current": "page" } : {};
  const badge = () => h("span", { class: "count", "data-count": "", hidden: true });
  const logo = () => h("a", { class: "logo", href: HOME[me.role], "aria-label": "EcoCollect, overview" }, "EcoCollect");
  const item = ([p, label]) => h("a", { href: `/${p}.html`, ...current(p) }, label, p === "user_requests" && badge());
  $("#side").replaceChildren(logo(), h("nav", { "aria-label": "Main" }, nav.map(item), h("a", { href: "/help.html" }, "Help")),
    h("div", { style: "margin-top:auto", class: "stack small" }, h("span", { class: "muted break" }, me.name), button("Log out", logout)));
  const bell = h("button", { class: "icon-btn", type: "button", "aria-label": "Notifications", popovertarget: "bell" }, mark("bell"), h("span", { class: "count", hidden: true, style: "position:absolute;top:.2rem;right:.1rem" }));
  const pop = h("div", { id: "bell", class: "pop", popover: "auto" });
  fill($("#bar"), logo(), me.role !== "admin" && bell, themeButton());
  if (me.role !== "admin") { document.body.append(pop); notifications(bell, pop); }
  const four = nav.filter((n) => n[2]).slice(0, 4), rest = nav.filter((n) => !four.includes(n));
  const more = h("button", { type: "button", "aria-haspopup": "dialog", onclick: () => dialog("Menu", h("nav", { class: "menu-list", "aria-label": "More pages" }, rest.map(item), h("a", { href: "/help.html" }, "Help"), h("button", { type: "button", onclick: logout }, "Log out"))) }, mark("more"), "More");
  if (rest.some(([p]) => p === page)) more.setAttribute("aria-current", "true");
  main.after(h("nav", { class: "tabs", "aria-label": "Main" }, four.map(([p, label, icon]) => h("a", { href: `/${p}.html`, ...current(p) }, mark(icon), label, p === "user_requests" && badge())), more));
}
export const themeButton = () => h("button", { class: "icon-btn", type: "button", "aria-label": "Change between light and dark", onclick: () => toast(`${window.toggleTheme() === "dark" ? "Dark" : "Light"} theme on.`) }, mark("theme"));

async function notifications(bell, pop) {
  const draw = (data) => {
    const count = $(".count", bell); count.hidden = !data.unread; count.textContent = data.unread > 9 ? "9+" : data.unread;
    bell.setAttribute("aria-label", data.unread ? `Notifications, ${data.unread} new` : "Notifications");
    pop.replaceChildren(h("header", {}, h("h2", {}, "Notifications")), data.items.length ? h("ul", { class: "plain" }, data.items.map((n) => h("li", { "data-new": !n.read }, h("a", { href: "/" + n.link }, h("strong", {}, n.title), h("div", { class: "small break" }, n.body), h("div", { class: "small muted" }, time(n.created_at))))))
      : h("p", { class: "muted", style: "padding:0 1rem 1.2rem" }, "Nothing yet. You'll see news about your pickups here."));
  };
  let last = null;
  const refresh = async () => { if (document.hidden) return; try { last = await api("/notifications"); draw(last); } catch { /* the bell is extra: the page works without it */ } };
  await refresh(); setInterval(refresh, 60000);
  pop.addEventListener("toggle", async (e) => { if (e.newState === "open" && last?.unread) { try { await api("/notifications/read", { method: "POST" }); } catch { return; } const c = $(".count", bell); c.hidden = true; bell.setAttribute("aria-label", "Notifications"); last.unread = 0; last.items.forEach((n) => { n.read = true; }); } });
}
export function setCount(n) { document.querySelectorAll("[data-count]").forEach((b) => { b.hidden = !n; b.textContent = n; }); }

/** Every signed-in page starts here. Checks who is logged in, draws the frame, then runs the page. */
export async function start(run) {
  const role = document.body.dataset.role, view = $("#view");
  if (view && !view.children.length) view.append(skeleton());
  try {
    const me = await api("/me");
    if (role !== "any" && me.role !== role) { location.replace(HOME[me.role]); return; }
    frame(me); view.replaceChildren(); await run(view, me);
  } catch (e) {
    if (e.status === 401) return;
    if (!(e instanceof ApiError)) report(e.stack || e.message);
    view.replaceChildren(failed(e instanceof ApiError ? e : new Error("Something went wrong on this page."), () => location.reload()));
  }
}
export const heading = (title, text, action) => h("div", { class: "head" }, h("div", {}, h("h1", {}, title), text && h("p", {}, text)), action);

/* ---------- counting pages and reporting errors: no cookies, no visitor ids ---------- */
let reports = 0;
export function report(message) { if (reports++ < 3) api("/errors", { body: { path: location.pathname, message: String(message).slice(0, 500) || "Unknown" } }).catch(() => {}); }
addEventListener("error", (e) => { if (e.message) report(e.message); });
addEventListener("unhandledrejection", (e) => report(e.reason?.message || e.reason));
if (!navigator.webdriver) api("/view", { body: { path: location.pathname } }).catch(() => {});
document.querySelectorAll("[data-theme-button]").forEach((slot) => slot.replaceWith(themeButton()));
document.querySelectorAll("[data-draw]").forEach((slot) => slot.replaceChildren(material(slot.dataset.draw)));
