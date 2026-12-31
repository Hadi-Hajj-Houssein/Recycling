// Plays a folder of still frames with the scroll. Frames arrive coarse first, so there is always something close to show,
// and only the ones around the current moment are kept decoded, so memory stays small.
const cover = (c, x, img, at) => {
  const s = Math.max(c.width / img.width, c.height / img.height), w = img.width * s, h = img.height * s;
  x.drawImage(img, (c.width - w) * at, (c.height - h) / 2, w, h);
};
export function film(section, folder, count, { at = .5, near = 10 } = {}) {
  const canvas = section.querySelector("canvas"), x = canvas.getContext("2d", { alpha: false }), still = section.querySelector(".still img");
  const files = [], ready = new Map(), busy = new Set(); let want = 0, begun = false, last = "", rest;
  const fit = () => { const f = ready.values().next().value; if (!f) return; const r = Math.min(devicePixelRatio || 1, 2, f.width / canvas.clientWidth * (canvas.clientWidth / canvas.clientHeight < f.width / f.height ? f.height / canvas.clientHeight / (f.width / canvas.clientWidth) : 1)); const w = Math.round(canvas.clientWidth * r), h = Math.round(canvas.clientHeight * r); if (w && (canvas.width !== w || canvas.height !== h)) { canvas.width = w; canvas.height = h; last = ""; } };
  const nearest = (i, step) => { for (let d = 0; d < count; d++) { if (ready.has(i + d * step)) return i + d * step; if (ready.has(i - d * step)) return i - d * step; } return -1; };
  function draw() {
    const a = nearest(Math.floor(want), 1); if (a < 0) return;
    const b = a === Math.floor(want) && ready.has(a + 1) ? a + 1 : a, mix = b > a ? Math.round((want - a) * 16) / 16 : 0, key = `${a}/${mix}`;
    // The last frame gives way to the sharper still picture underneath.
    canvas.classList.toggle("on", !(want >= count - 1.02 && still.complete && still.naturalWidth));
    if (key === last) return; last = key; x.globalAlpha = 1; cover(canvas, x, ready.get(a), at); if (mix) { x.globalAlpha = mix; cover(canvas, x, ready.get(b), at); }
  }
  async function open(i) {
    if (!files[i] || ready.has(i) || busy.has(i)) return; busy.add(i);
    try { const f = await createImageBitmap(files[i]); if (Math.abs(i - want) > near + 3) f.close(); else { ready.set(i, f); fit(); draw(); } } catch { /* the neighbours stand in */ }
    busy.delete(i);
  }
  function tend() { for (const [i, f] of ready) if (Math.abs(i - want) > near + 3 && ready.size > 2) { f.close(); ready.delete(i); } for (let d = 0; d <= near; d++) { open(Math.floor(want) + d); if (d) open(Math.floor(want) - d); } }
  async function load() {
    if (begun) return; begun = true; const order = [];
    for (const gap of [8, 4, 2, 1]) for (let i = 0; i < count; i += gap) if (!order.includes(i)) order.push(i);
    await Promise.all(Array.from({ length: 6 }, async () => { while (order.length) { const i = order.shift(); try { const r = await fetch(`/assets/film/${folder}/${String(i).padStart(3, "0")}.webp`); if (r.ok) { files[i] = await r.blob(); if (Math.abs(i - want) <= near || !ready.size) open(i); } } catch { /* offline: keep what is there */ } } }));
  }
  new ResizeObserver(() => { fit(); draw(); }).observe(canvas);
  return { load, count, seek(v) {
    want = Math.max(0, Math.min(count - 1, v)); tend(); draw();
    // Two frames blend while moving. Standing still, glide to one whole frame, so the picture is crisp.
    clearTimeout(rest); rest = setTimeout(function glide() { const to = Math.round(want), d = to - want; if (!d) return; want = Math.abs(d) < .05 ? to : want + d * .3; draw(); rest = setTimeout(glide, 16); }, 90);
  } };
}
