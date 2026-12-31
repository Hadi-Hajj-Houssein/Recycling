// What each object is doing at every point of the scroll. Pure numbers, so any moment can be drawn or tested.
const clamp = (x) => Math.min(1, Math.max(0, x));
const at = (p, a, b) => { const t = clamp((p - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
export const TINTS = [[1, .353, .122], [.184, .42, 1], [.05, .5, .45], [.84, .23, .42]];
const GLASS = [.06, .42, .39], CARD = [.78, .57, .38];

/** p: scroll position in sections. wide: text sits beside the objects instead of under them. */
export function frame(p, { crush = 0, tint = TINTS[0], swing = 0, aspect = 1.6, enter = 1 } = {}) {
  const wide = aspect > 1.05, half = 1.875 * aspect, cx = wide ? half * .45 : 0, cy = wide ? 0 : .74, big = wide ? Math.min(1.25, half * .42) : Math.min(.72, half * .72);
  const row = at(p, 3.5, 3.9), gap = wide ? half * .56 : half * .6, small = wide ? Math.min(.62, half * .24) : Math.min(.5, half * .36), ry = wide ? .32 : .5;
  const place = (slot, inn, out, i) => { const y = cy - (1 - at(p, ...inn)) * 4.5 + at(p, ...out) * 4.5; return row > 0 && i !== null ? { x: mix(cx, (i - 1) * gap, row), y: mix(i === 2 ? cy : 4.5 + cy, ry, row), scale: mix(big, small, row) } : { x: cx, y, scale: big }; };
  const c1 = Math.max(crush, at(p, .05, .38)) * (1 - at(p, .45, .75)), roll = at(p, .45, .85) * (1 - at(p, 1.02, 1.36)), made = at(p, .8, 1.02);
  const can = { from: "can", to: "can2", mix: made, crush: c1, unroll: roll, facet: Math.max(c1 * .9, 0), label: p > .9 ? at(p, 1.2, 1.4) : 1 - at(p, .4, .62), tint: p > .9 ? TINTS[1] : tint, ry: .55 + swing + p * 1.1 * (1 - roll) - roll * .2, rx: .2 + roll * .12, ...place(0, [-2, -1], [1.45, 1.75], 0) };
  can.scale *= 1 - (wide ? .3 : .42) * roll; if (!wide) can.scale *= 1 - .08 * made * (1 - row); can.x += wide ? .12 * roll : 0; can.y += (1 - enter) * 3; can.ry += (1 - enter) * 2.4;
  const burst = at(p, 1.82, 2.04) * (1 - at(p, 2.12, 2.4));
  const calm = wide ? 1 : .55;
  const glass = { from: "bottle", to: "jar", mix: at(p, 2.02, 2.14), burst: burst * calm, heat: at(p, 1.98, 2.12) * (1 - at(p, 2.25, 2.45)), facet: at(p, 1.8, 1.84) * (1 - at(p, 2.36, 2.44)), tint: GLASS, ry: .4 + swing + p * .9, rx: .16, ...place(1, [1.5, 1.8], [2.5, 2.8], 1) };
  const flat = at(p, 2.8, 2.97) * (1 - at(p, 3.12, 3.16)), pulp = at(p, 2.95, 3.12) * (1 - at(p, 3.18, 3.42));
  const box = { from: "box", to: "box2", mix: at(p, 3.08, 3.18), square: 1, unroll: flat, burst: pulp * .5, facet: 1, tint: CARD, label: p > 3.1 ? at(p, 3.36, 3.46) : 1 - at(p, 2.8, 2.9), ry: .55 + swing + (p - 2.6) * .5 * (1 - flat), rx: .34, ...place(2, [2.5, 2.8], [9, 10], 2) };
  box.scale *= 1 - (wide ? .3 : .42) * flat;
  const out = [];
  if (p < 1.8 || row > 0) out.push(can);
  if ((p > 1.45 && p < 2.85) || row > 0) out.push(glass);
  if (p > 2.45) out.push(box);
  return out;
}
