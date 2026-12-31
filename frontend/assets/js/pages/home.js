import { $, api, countUp, kg, number, reduced, toast, HOME } from "/assets/js/app.js";
import { film } from "/assets/js/film.js";

// Real totals only. With nothing collected yet, there is no number to show.
api("/public/stats").then((s) => {
  if (!s.pickups) return;
  const box = $("#totals"); box.hidden = false;
  new IntersectionObserver((e, o) => { if (!e[0].isIntersecting) return; o.disconnect(); countUp($("#t-kg"), s.collected_kg, (n) => kg(Math.round(n))); countUp($("#t-pickups"), s.pickups, number); countUp($("#t-companies"), s.companies, number); }).observe(box);
}).catch(() => {});
api("/session").then((s) => { if (!s.role) return; const a = $("#account"); a.textContent = "My account"; a.href = HOME[s.role]; }).catch(() => {});
if (new URLSearchParams(location.search).has("deleted")) { history.replaceState(null, "", "/"); toast("Your account is deleted."); }

const { gsap, ScrollTrigger } = window, root = document.documentElement, top = $(".film-top"), all = gsap?.utils.toArray;
const tall = matchMedia("(max-aspect-ratio: 3/4)").matches, mouse = matchMedia("(hover: hover)").matches, thrifty = navigator.connection?.saveData;
const tone = (day) => { const t = day ? "day" : "night"; if (top.dataset.tone !== t) top.dataset.tone = t; };

/** One scene: a timeline from 0 to 1 that follows the scroll through its section. */
function scene(name, { onUpdate, ...more } = {}) {
  const section = $(name);
  return gsap.timeline({ defaults: { ease: "none" }, scrollTrigger: { trigger: section, start: "top top", end: "bottom bottom", scrub: .6, onUpdate, ...more } }).to({}, { duration: 1 }, 0);
}
const shade = (name) => { const d = document.createElement("div"); d.className = "shade"; $(`${name} .view`).append(d); return d; };
const appear = (t, what, at, out) => { t.fromTo(what, { autoAlpha: 0, y: 60 }, { autoAlpha: 1, y: 0, duration: .06, ease: "power2.out" }, at); if (out) t.to(what, { autoAlpha: 0, y: -50, duration: .05, ease: "power1.in", immediateRender: false }, out); };

function street() {
  const lines = all(".street .line > span"), rest = [".street .words p", ".street .cta", ".cue"], base = $(".street .base"), box = $(".lamps");
  const N = 7, lamp = { x: -1, power: 1 }, beams = []; let follow = false;
  const light = () => beams.forEach((b, i) => { b.style.opacity = Math.max(0, 1 - Math.abs(lamp.x - i)) * lamp.power; });
  gsap.set(lines, { yPercent: 105 }); gsap.set(rest, { opacity: 0 });
  // The words never wait for the picture.
  gsap.timeline().to(lines, { yPercent: 0, duration: 1.2, ease: "expo.out", stagger: .14 }, .15).to(rest, { opacity: 1, duration: .9, stagger: .12 }, .8);
  gsap.from(".street .shot img", { scale: 1.08, transformOrigin: "75% 80%", duration: 6, ease: "power3.out" });
  // A lorry passes behind the bottle now and then. Each picture is the same street lit only by its lamps at one place.
  if (!tall && !thrifty) addEventListener("load", async () => {
    await Promise.all(Array.from({ length: N }, (_, i) => { const im = new Image(); im.src = `/assets/film/lamp-${i}.webp`; im.alt = ""; box.append(im); beams.push(im); return im.decode().catch(() => {}); }));
    const pass = gsap.fromTo(lamp, { x: -1 }, { x: N, duration: 3.8, ease: "sine.inOut", repeat: -1, repeatDelay: 6, onUpdate: light });
    ScrollTrigger.create({ trigger: ".street", onToggle: (s) => { if (!follow) pass.paused(!s.isActive); } });
    if (mouse) { const go = gsap.quickTo(lamp, "x", { duration: 1.4, ease: "power3", onUpdate: light }); let idle;
      $(".street").addEventListener("pointermove", (e) => { if (!follow) { if (pass.isActive() && lamp.x > -1 && lamp.x < N) return; follow = true; pass.pause(); lamp.x = e.clientX / innerWidth * (N - 1); lamp.power = 0; gsap.to(lamp, { power: .85, duration: 1, overwrite: false }); } go(e.clientX / innerWidth * (N - 1)); clearTimeout(idle); idle = setTimeout(() => gsap.to(lamp, { power: 0, duration: 1.2, onUpdate: light, onComplete() { follow = false; lamp.power = 1; pass.restart(true); } }), 3500); }); }
  }, { once: true });
  const dark = shade(".street");
  scene(".street", { onUpdate: () => tone(false) }).to([".street .shot", ".lamps"], { scale: 1.22, transformOrigin: "68% 78%", duration: 1 }, 0).to(".street .words", { yPercent: -45, autoAlpha: 0, duration: .55 }, .1).to(".cue", { autoAlpha: 0, duration: .12, overwrite: "auto" }, .02).to(dark, { opacity: 1, duration: .5 }, .5);
}

function pile() {
  const h = $("[data-words]"), text = h.textContent; h.setAttribute("aria-label", text); h.replaceChildren(...text.split(" ").flatMap((w) => { const s = document.createElement("span"); s.textContent = w; s.setAttribute("aria-hidden", "true"); return [s, " "]; }));
  const dark = shade(".pile"); gsap.set(dark, { opacity: 1 });
  scene(".pile", { onUpdate: () => tone(false) }).to(dark, { opacity: 0, duration: .2 }, .0).fromTo(".pile .field", { scale: 2.3, rotation: -7 }, { scale: 1.02, rotation: 0, duration: 1, ease: "power1.out", transformOrigin: "37% 52%" }, 0)
    .fromTo(h.children, { opacity: .1 }, { opacity: 1, duration: .1, stagger: .045 }, .14).fromTo(".pile p", { autoAlpha: 0, y: 30 }, { autoAlpha: 1, y: 0, duration: .1, ease: "power2.out" }, .62).to(".pile .words", { autoAlpha: 0, duration: .08 }, .88).to(dark, { opacity: 1, duration: .1, immediateRender: false }, .9);
}

const set = (n) => tall ? [`p${n}`, 36] : [innerWidth * Math.min(devicePixelRatio || 1, 2) > 2300 && !thrifty ? `x${n}` : `w${n}`, 44];
const reel = (name, n) => { const [folder, count] = set(n); return film($(name), folder, count, { at: tall ? .5 : .66, near: folder[0] === "x" ? 6 : 10 }); };

function rise() {
  const r = reel(".rise", 1), head = { f: 0 }, dark = shade(".rise"), one = ".rise .one", two = ".rise .two", slots = all(".slot"), steps = all(".steps li"), weight = $(".kg"), grams = { v: 0 }, days = all(".days i");
  gsap.set(dark, { opacity: 1 });
  const t = scene(".rise", { onUpdate: (s) => tone(s.progress > .25) });
  t.to(dark, { opacity: 0, duration: .05 }, 0).to(head, { f: r.count - 1, duration: .42, onUpdate: () => r.seek(head.f) }, .01);
  appear(t, one, .03, .17); appear(t, two, .31, .44); appear(t, ".how h2", .48); appear(t, ".steps ol", .485); appear(t, ".docket", .49);
  steps.forEach((li, i) => { const at = .53 + i * .145; t.fromTo(li, { opacity: tall ? 0 : .28 }, { opacity: 1, duration: .03 }, at); if (tall && i < 2) t.to(li, { opacity: 0, duration: .025, immediateRender: false }, at + .12); });
  slots.forEach((s, i) => { const at = .55 + i * .145; t.fromTo(s.querySelectorAll("b, em, .days"), { autoAlpha: 0, x: -24 }, { autoAlpha: 1, x: 0, duration: .035, stagger: .015, ease: "power2.out" }, at); });
  t.fromTo(grams, { v: 0 }, { v: 4.5, duration: .07, onUpdate: () => { weight.textContent = grams.v.toFixed(1); } }, .57);
  t.fromTo({ d: 0 }, { d: 0 }, { d: 3, duration: .05, onUpdate() { const n = Math.round(this.targets()[0].d); days.forEach((d, i) => d.classList.toggle("on", i === n)); } }, .86);
  t.fromTo(".sent", { autoAlpha: 0, scale: .7 }, { autoAlpha: 1, scale: 1, duration: .035, ease: "back.out(2.2)" }, .935);
  r.seek(0); return r;
}

function firms() {
  const t = scene(".firms", { onUpdate: () => tone(false) }), cards = all(".inbox li");
  gsap.from(".firms .words > *", { y: 70, autoAlpha: 0, duration: 1, ease: "expo.out", stagger: .1, scrollTrigger: { trigger: ".firms", start: "top 45%" } });
  t.fromTo(cards, { autoAlpha: 0, x: () => innerWidth * .3, rotation: 5 }, { autoAlpha: 1, x: 0, rotation: 0, duration: .14, stagger: .11, ease: "power3.out" }, .02).fromTo(".week li", { autoAlpha: 0, y: 40 }, { autoAlpha: 1, y: 0, duration: .08, stagger: .02, ease: "power2.out" }, .3);
  t.fromTo(".firms .field", { scale: 1.25, yPercent: 6 }, { scale: 1.05, yPercent: -4, duration: 1 }, 0);
  cards.forEach((c, i) => {
    const at = .47 + i * .15, ask = c.querySelector(".ask"), yes = c.querySelector(".yes"), slot = $(`[data-for="${c.dataset.day}"]`);
    t.to(ask, { scale: .86, duration: .025 }, at).to(ask, { autoAlpha: 0, duration: .01 }, at + .025).fromTo(yes, { autoAlpha: 0, scale: .86 }, { autoAlpha: 1, scale: 1, duration: .035, ease: "back.out(3)" }, at + .025);
    if (slot) t.fromTo(slot, { autoAlpha: 0, y: -90, scale: 1.25, rotation: -6 }, { autoAlpha: 1, y: 0, scale: 1, rotation: 0, duration: .07, ease: "power3.in" }, at + .04); else t.to(c, { opacity: .5, duration: .04 }, at + .05);
  });
}

function again() {
  const r = reel(".again", 2), head = { f: 0 };
  const t = scene(".again", { onUpdate: (s) => tone(s.progress < .1 || s.progress > .62) });
  t.to(head, { f: r.count - 1, duration: .84, onUpdate: () => r.seek(head.f) }, 0); appear(t, ".again .one", .2, .5); appear(t, ".again .end", .72);
  gsap.fromTo(".big", { yPercent: 45 }, { yPercent: 0, ease: "none", scrollTrigger: { trigger: ".ending", start: "top bottom", end: "bottom bottom", scrub: .6 } });
  r.seek(0); return r;
}

if (gsap && !reduced.matches) {
  gsap.registerPlugin(ScrollTrigger); ScrollTrigger.config({ ignoreMobileResize: true }); root.classList.add("moving");
  // One scene at a time, so a slow phone can answer a tap in between.
  const pause = () => new Promise((r) => setTimeout(r)); street();
  (async () => {
    await pause(); pile(); await pause(); const first = rise(); await pause(); firms(); await pause(); const second = again();
    if (thrifty) return;
    // The film is fetched at the first sign of a visitor, long before its scene is on screen.
    const signs = ["scroll", "pointermove", "pointerdown", "touchstart", "keydown"], go = () => { signs.forEach((n) => removeEventListener(n, go)); first.load().then(second.load); };
    if (scrollY > 0) go(); else signs.forEach((n) => addEventListener(n, go, { passive: true }));
    ScrollTrigger.create({ trigger: ".firms", start: "top bottom", once: true, onEnter: second.load });
  })();
  // The menu steps aside while the film plays and returns as soon as you scroll up.
  let y = scrollY; addEventListener("scroll", () => { const d = scrollY - y; if (Math.abs(d) < 8) return; y = scrollY; top.toggleAttribute("data-away", d > 0 && y > innerHeight * .6); }, { passive: true });
  // Links inside the page land where a scene has something to read.
  for (const a of document.querySelectorAll('a[href="#how"], a[href="#companies"]')) a.addEventListener("click", (e) => { e.preventDefault(); land(a.hash); });
  const land = (hash) => { const s = $(hash); scrollTo({ top: s.offsetTop + (s.offsetHeight - innerHeight) * (hash === "#how" ? .64 : .45) }); };
  if (["#how", "#companies"].includes(location.hash)) addEventListener("load", () => setTimeout(() => land(location.hash), 60), { once: true });
}
