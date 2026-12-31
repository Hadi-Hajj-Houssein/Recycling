// A small WebGL renderer, made for this homepage only. Every object is one bendable sheet of points,
// so a can can be crushed, rolled flat and rolled up again without swapping models.
const P = {
  can: [0, -.94, .46, -.94, .5, -1, .62, -.9, .62, -.45, .62, 0, .62, .45, .62, .86, .52, .98, .52, 1, .48, .94, 0, .94],
  can2: [0, -1.1, .38, -1.1, .42, -1.16, .52, -1.06, .52, -.5, .52, 0, .52, .5, .52, 1.02, .43, 1.14, .43, 1.16, .39, 1.1, 0, 1.1],
  bottle: [0, -1.3, .42, -1.3, .46, -1.2, .46, -.6, .46, 0, .42, .3, .24, .6, .17, .8, .17, 1.1, .2, 1.15, .2, 1.28, .14, 1.28],
  jar: [0, -.8, .6, -.8, .66, -.7, .66, -.2, .66, .2, .66, .45, .6, .6, .52, .66, .52, .72, .56, .74, .56, .86, .5, .86],
  box: [0, -.55, .4, -.55, .7, -.55, .7, -.53, .7, -.2, .7, 0, .7, .2, .7, .4, .7, .53, .7, .55, .35, .55, 0, .55],
  box2: [0, -.85, .3, -.85, .54, -.85, .54, -.83, .54, -.3, .54, 0, .54, .3, .54, .6, .54, .83, .54, .85, .27, .85, 0, .85],
};
const VS = `#version 300 es
precision highp float;
in vec2 uv; in vec2 cell; in vec3 rnd;
uniform vec2 A[12], B[12]; uniform float mixAB, square, unroll, crush, burst, aspect, tall, scale; uniform vec3 at; uniform vec2 turn;
out vec3 vp, vn; out vec2 vuv;
const float PI = 3.14159265;
vec3 shape(vec2 q) {
  float t = clamp(q.y, 0., 1.) * 11.; int i = int(min(floor(t), 10.)); float f = t - float(i);
  vec2 pr = mix(mix(A[i], A[i + 1], f), mix(B[i], B[i + 1], f), mixAB);
  float th = (q.x - .5) * 2. * PI; vec2 d = vec2(sin(th), cos(th));
  d /= mix(1., max(abs(d.x), abs(d.y)), square);
  float wall = smoothstep(.12, .3, q.y) * (1. - smoothstep(.62, .8, q.y));
  float fold = abs(fract(q.x * 5. + q.y * 4.) - .5) + abs(fract(q.x * 5. - q.y * 4. + .25) - .5) - .5;
  float r = pr.x * (1. + crush * wall * (fold * .75 + .1));
  vec3 p = vec3(d.x * r, pr.y * (1. - .6 * crush), d.y * r * (1. - .28 * crush));
  p.x += crush * .16 * sin(p.y * 5. + .6); p.y += crush * .13 * p.x * sin(q.y * 9.);
  if (unroll > 0.) {
    float R = .52, k = max(1. - unroll, .0001), a = th * k;
    vec3 s = vec3(R / k * sin(a), (q.y - .5) * 1.7, R / k * (cos(a) - 1.) + R * k);
    p = mix(p, s, smoothstep(0., .35, unroll));
  }
  return p;
}
mat3 spin(vec3 a, float g) { a = normalize(a); float c = cos(g), s = sin(g), o = 1. - c; return mat3(o*a.x*a.x+c, o*a.x*a.y-a.z*s, o*a.z*a.x+a.y*s, o*a.x*a.y+a.z*s, o*a.y*a.y+c, o*a.y*a.z-a.x*s, o*a.z*a.x-a.y*s, o*a.y*a.z+a.x*s, o*a.z*a.z+c); }
void main() {
  vec3 p = shape(uv), n = cross(shape(uv + vec2(.004, 0)) - p, shape(uv + vec2(0, .004)) - p);
  if (burst > 0.) { vec3 c = shape(cell); mat3 m = spin(rnd, burst * 5. * rnd.z); p = m * (p - c) * (1. - .35 * burst) + c + (normalize(c + vec3(.001)) * .7 + rnd * .9 - vec3(0, .25 * burst, 0)) * burst; n = m * n; }
  float cy = cos(turn.y), sy = sin(turn.y), cx = cos(turn.x), sx = sin(turn.x);
  mat3 ry = mat3(cy, 0, -sy, 0, 1, 0, sy, 0, cy), rx = mat3(1, 0, 0, 0, cx, sx, 0, -sx, cx);
  vp = rx * ry * p * scale + at; vn = length(n) > 1e-9 ? rx * ry * normalize(n) : vec3(0); vuv = uv;
  float z = vp.z - 6.; float f = 3.2;
  gl_Position = vec4(vp.x * f / aspect, vp.y * f, -z * 1.02 - 1., -z);
}`;
const FS = `#version 300 es
precision highp float;
in vec3 vp, vn; in vec2 vuv; out vec4 o;
uniform vec3 tint; uniform float kind, facet, heat, label, alpha;
float studio(vec3 r) { float b = smoothstep(-.9, .9, r.y) * .5 + .18; b += .75 * smoothstep(.3, .36, r.x) * smoothstep(.72, .66, r.x); b += .5 * smoothstep(-.52, -.46, r.x) * smoothstep(-.2, -.3, r.x); b -= .3 * smoothstep(.12, .0, abs(r.x + .02)); return b; }
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9, 78.2))) * 43758.5); }
void main() {
  vec3 fn = normalize(cross(dFdx(vp), dFdy(vp))), v = normalize(vec3(0, 0, 6) - vp);
  if (dot(fn, v) < 0.) fn = -fn;
  vec3 sn = length(vn) > .5 ? normalize(vn) : fn; if (dot(sn, v) < 0.) sn = -sn;
  vec3 n = normalize(mix(sn, fn, length(vn) > .5 ? facet : 1.)), r = reflect(-v, n), l = normalize(vec3(-.5, .8, .9));
  float d = max(dot(n, l), 0.), fr = pow(1. - max(dot(n, v), 0.), 3.), sp = pow(max(dot(r, l), 0.), 40.); vec3 c; float a = 1.;
  if (kind < .5) {
    float e = studio(r); c = vec3(.86, .89, .91) * e + sp * .5;
    float band = smoothstep(.268, .272, vuv.y) * smoothstep(.732, .728, vuv.y) * label;
    float cut = step(.5, fract(vuv.x * 2. + vuv.y * 1.2)), line = smoothstep(.29, .292, vuv.y) * smoothstep(.31, .308, vuv.y) + smoothstep(.69, .692, vuv.y) * smoothstep(.71, .708, vuv.y);
    vec3 ink = mix(tint, vec3(.08, .094, .105), cut * .92); ink = mix(ink, vec3(.93), line);
    c = mix(c, ink * (.5 + .55 * e) + sp * .35 + fr * .2, band);
  } else if (kind < 1.5) {
    float e = studio(r); c = tint * (.35 + .5 * d) + vec3(.75, .95, .92) * (fr * .8 + sp * 1.2) + .22 * smoothstep(.7, 1., e); a = clamp(.42 + fr * .55 + sp, 0., 1.);
  } else {
    float grain = hash(floor(vuv * vec2(900., 260.))) * .06 + .03 * sin(vuv.y * 420.);
    c = tint * (.42 + .72 * d) * (1. - grain); float tape = smoothstep(.024, .02, abs(abs(vuv.x - .5) - .0)) * label * step(.12, vuv.y); c = mix(c, vec3(1., .353, .122) * (.5 + .6 * d), tape);
    c *= 1. - .35 * smoothstep(.004, .0, abs(abs(abs(vuv.x - .5) - .25) - .125)) ;
  }
  c = mix(c, vec3(1., .42, .12) * (1.05 + .5 * fr), heat * .85);
  a *= alpha; o = vec4(pow(clamp(c, 0., 1.), vec3(.92)) * a, a);
}`;
const SVS = `#version 300 es
in vec2 uv; uniform vec4 box; uniform float aspect; out vec2 q; void main() { q = uv * 2. - 1.; vec2 p = box.xy + q * box.zw; gl_Position = vec4(p.x / aspect, p.y, 0, 1); }`;
const SFS = `#version 300 es
precision mediump float; in vec2 q; out vec4 o; uniform float alpha; void main() { float d = 1. - smoothstep(0., 1., length(q)); o = vec4(0, 0, 0, d * d * alpha); }`;

// Work is cut into short pieces, so the page keeps answering taps on slow phones while the scene gets ready.
const breathe = () => new Promise((done) => setTimeout(done, 0));

async function program(gl, vs, fs) {
  const p = gl.createProgram(), later = gl.getExtension("KHR_parallel_shader_compile");
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); }
  gl.bindAttribLocation(p, 0, "uv"); gl.bindAttribLocation(p, 1, "cell"); gl.bindAttribLocation(p, 2, "rnd"); gl.linkProgram(p);
  for (let i = 0; later && i < 200 && !gl.getProgramParameter(p, later.COMPLETION_STATUS_KHR); i++) await new Promise((done) => setTimeout(done, 20));
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error("3D is not available: " + (gl.getProgramInfoLog(p) || ""));
  const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name.replace("[0]", "")] = gl.getUniformLocation(p, a.name); }
  return { p, u };
}
const DEFAULT = { from: "can", to: "can", mix: 0, square: 0, unroll: 0, crush: 0, burst: 0, x: 0, y: 0, z: 0, rx: .18, ry: 0, scale: 1, tint: [1, .353, .122], facet: 0, heat: 0, label: 1, alpha: 1 };

/** Returns null when the device has no WebGL 2, so the page can keep its still picture. */
export async function createScene(canvas, { lite = false } = {}) {
  const gl = canvas.getContext("webgl2", { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: "low-power" });
  if (!gl) return null;
  const [main, shade] = await Promise.all([program(gl, VS, FS), program(gl, SVS, SFS)]); await breathe();
  const nu = lite ? 32 : 64, nv = lite ? 22 : 44, cu = nu / 16, cv = nv / 11, data = new Float32Array(nu * nv * 42);
  let n = 0;
  let seed = 7; const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647 * 2 - 1, cells = {};
  for (let j = 0; j < nv; j++) { if (j % 8 === 7) await breathe(); for (let i = 0; i < nu; i++) {
    const c = [Math.floor(i / cu), Math.floor(j / cv)]; const tri = (k) => { const id = (c[1] * 64 + c[0]) * 2 + k; return cells[id] ||= [rand(), rand(), .4 + Math.abs(rand())]; };
    const q = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b]) => [a / nu, b / nv]);
    for (const [index, k] of [0, 1, 2, 0, 2, 3].entries()) { const a = i % cu, b = j % cv, half = a > b || (a === b && index < 3) ? 1 : 0; const r = tri(half); data[n++] = q[k][0]; data[n++] = q[k][1]; data[n++] = (c[0] + .5) * cu / nu; data[n++] = (c[1] + .5) * cv / nv; data[n++] = r[0]; data[n++] = r[1]; data[n++] = r[2]; }
  } }
  const count = data.length / 7; gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  for (const [i, n, o] of [[0, 2, 0], [1, 2, 8], [2, 3, 16]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 28, o); }
  const flat = gl.createVertexArray(); gl.bindVertexArray(flat); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const KIND = { can: 0, can2: 0, bottle: 1, jar: 1, box: 2, box2: 2 };
  return {
    gl, aspect: () => canvas.width / canvas.height,
    resize(ratio) { const w = Math.round(canvas.clientWidth * ratio), h = Math.round(canvas.clientHeight * ratio); if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } },
    render(objects, shadow = .3) {
      const aspect = canvas.width / canvas.height; gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0); gl.clearDepth(1); gl.depthMask(true); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const all = objects.map((o) => ({ ...DEFAULT, ...o })).filter((o) => o.alpha > .01);
      gl.useProgram(shade.p); gl.bindVertexArray(flat); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.uniform1f(shade.u.aspect, aspect);
      for (const o of all) { const a = P[o.from][1], b = P[o.to][1], foot = (a + (b - a) * o.mix) * (1 - .6 * o.crush) * o.scale, k = 3.2 / 6, w = o.scale * (.62 + .9 * o.unroll + .7 * o.burst + .2 * o.crush) * k * 1.5; gl.uniform4f(shade.u.box, o.x * k, (o.y + foot - .03) * k, w, w * .2); gl.uniform1f(shade.u.alpha, shadow * o.alpha * (1 - .6 * o.burst)); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
      gl.useProgram(main.p); gl.bindVertexArray(null); gl.enable(gl.DEPTH_TEST); const u = main.u; gl.uniform1f(u.aspect, aspect);
      for (const o of all) {
        const kind = KIND[o.from];
        gl.uniform2fv(u.A, P[o.from]); gl.uniform2fv(u.B, P[o.to]); gl.uniform1f(u.mixAB, o.mix); gl.uniform1f(u.square, o.square); gl.uniform1f(u.unroll, o.unroll); gl.uniform1f(u.crush, o.crush); gl.uniform1f(u.burst, o.burst); gl.uniform1f(u.scale, o.scale);
        gl.uniform3f(u.at, o.x, o.y, o.z); gl.uniform2f(u.turn, o.rx, o.ry); gl.uniform3fv(u.tint, o.tint); gl.uniform1f(u.kind, kind); gl.uniform1f(u.facet, o.facet); gl.uniform1f(u.heat, o.heat); gl.uniform1f(u.label, o.label); gl.uniform1f(u.alpha, o.alpha);
        if (kind === 1) { gl.enable(gl.CULL_FACE); gl.depthMask(false); for (const side of [gl.FRONT, gl.BACK]) { gl.cullFace(side); gl.drawArrays(gl.TRIANGLES, 0, count); } gl.depthMask(true); gl.disable(gl.CULL_FACE); }
        else gl.drawArrays(gl.TRIANGLES, 0, count);
      }
    },
  };
}
