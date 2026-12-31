import { $, h, api, countUp, kg, number, reduced, toast, HOME } from "/assets/js/app.js";

const canvas = $("#scene"), story = $(".story"), title = $("#title"), press = $("#press");
let crush = 0, target = 0, tint = 0;

// Real totals only. With nothing collected yet, there is no number to show.
api("/public/stats").then((s) => {
  if (!s.pickups) return;
  const box = $("#totals"); box.hidden = false;
  new IntersectionObserver((e, o) => { if (!e[0].isIntersecting) return; o.disconnect(); countUp($("#t-kg"), s.collected_kg, (n) => kg(Math.round(n))); countUp($("#t-pickups"), s.pickups, number); countUp($("#t-companies"), s.companies, number); }).observe(box);
}).catch(() => {});
api("/session").then((s) => { if (!s.role) return; const a = $("#account"); a.textContent = "My account"; a.href = HOME[s.role]; }).catch(() => {});
if (new URLSearchParams(location.search).has("deleted")) { history.replaceState(null, "", "/"); toast("Your account is deleted."); }

const squash = (c) => { title.style.fontStretch = `${72 + c * 19}%`; title.style.transform = c ? `scaleY(${1 - .36 * c})` : ""; };

async function play() {
  const [{ createScene }, { frame, TINTS }] = await Promise.all([import("/assets/js/scene.js"), import("/assets/js/story.js")]);
  const weak = (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4 || navigator.connection?.saveData;
  let scene; try { scene = await createScene(canvas, { lite: weak }); } catch { scene = null; }
  if (!scene) { document.documentElement.dataset.still = ""; return; }
  let ratio = Math.min(devicePixelRatio || 1, weak ? 1.25 : 2), queued = false, swing = 0, aim = 0, start = 0, slow = 0, before = 0, visible = true, held = false, last = -1;
  const ask = () => { if (!queued && visible) { queued = true; requestAnimationFrame(draw); } };
  const position = () => { const r = story.getBoundingClientRect(); return Math.max(0, -r.top / (r.height / 5)); };
  function draw(now) {
    queued = false; start ||= now;
    const t = Math.min(1, (now - start) / 1300), enter = 1 - (1 - t) ** 4, p = position();
    crush += (target - crush) * (target > crush ? .3 : .16); if (Math.abs(target - crush) < .003) crush = target;
    swing += (aim - swing) * .12; if (Math.abs(aim - swing) < .002) swing = aim;
    scene.resize(ratio); scene.render(frame(p, { crush, tint: TINTS[tint], swing, aspect: scene.aspect(), enter }), document.documentElement.dataset.theme === "dark" ? .6 : .3);
    const c = Math.max(crush, Math.min(1, p / .35)); if (c !== last) { squash(c); last = c; } press.style.opacity = Math.max(0, 1 - p * 5);
    // If frames keep arriving late, draw fewer pixels.
    if (before && now - before > 24 && now - before < 200) { if (++slow > 12 && ratio > .8) { ratio *= .75; slow = 0; } } else slow = Math.max(0, slow - .2);
    const moving = t < 1 || crush !== target || swing !== aim; before = moving ? now : 0; if (moving) ask();
  }
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); visible = false; document.documentElement.dataset.still = ""; });
  new IntersectionObserver((e) => { visible = e[0].isIntersecting; ask(); }).observe(story);
  addEventListener("scroll", ask, { passive: true }); new ResizeObserver(ask).observe(canvas);
  new MutationObserver(ask).observe(document.documentElement, { attributeFilter: ["data-theme"] });
  if (matchMedia("(hover: hover)").matches) story.addEventListener("pointermove", (e) => { aim = (e.clientX / innerWidth - .5) * .9; ask(); });
  let from = 0;
  const release = () => { if (!held) return; held = false; target = 0; setTimeout(() => { tint = (tint + 1) % TINTS.length; ask(); }, 90); ask(); };
  press.addEventListener("pointerdown", (e) => { held = true; from = e.clientY; target = .8; ask(); });
  press.addEventListener("pointermove", (e) => { if (held) { target = Math.min(1, Math.max(.25, .8 + (e.clientY - from) / 260)); ask(); } });
  for (const n of ["pointerup", "pointercancel", "pointerleave"]) press.addEventListener(n, release);
  press.addEventListener("keydown", (e) => { if ([" ", "Enter"].includes(e.key) && !e.repeat) { e.preventDefault(); held = true; target = 1; ask(); } });
  press.addEventListener("keyup", release); press.addEventListener("blur", release);
  document.documentElement.dataset.live = ""; ask();
}
if (reduced.matches) document.documentElement.dataset.still = "";
else {
  // The still picture shows first. The 3D scene starts when the page has loaded and the browser is free.
  const soon = () => "requestIdleCallback" in window ? requestIdleCallback(play, { timeout: 1500 }) : setTimeout(play, 300);
  if (document.readyState === "complete") soon(); else addEventListener("load", soon, { once: true });
}
