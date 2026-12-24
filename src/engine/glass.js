// Real 3D ornaments. Each shape is an instanced mesh; the visitor's drawing is projected onto it and lit as glazed glass.
import * as THREE from "./vendor/three.module.min.js";
import { BELL, CANE, COOKIE, DROP, HEART, SNOWMAN, SOCK, STAR, cookie, spline } from "./art.js";

/** Reflections: a white photo studio, two soft window-like lights, and warm fairy-light sparkles. Shared by near and far ornaments. */
export const GLASS = `
  float h21(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
  float box(vec3 d, vec3 c, vec3 u, vec2 s){ vec3 v = normalize(cross(c,u)); u = cross(v,c); float k = dot(d,c); vec2 q = abs(vec2(dot(d,v),dot(d,u))/max(k,.01)) - s;
    return k > 0. ? smoothstep(.07,-.02,max(q.x,q.y)) : 0.; }
  vec3 env(vec3 d, vec3 face){
    vec3 c = mix(vec3(.80,.80,.82), vec3(.42,.44,.48), smoothstep(-.05,.8,d.y));
    c = mix(c, vec3(.62,.62,.64), smoothstep(.02,-.4,d.y));
    float back = smoothstep(.15,-.45,dot(d,face)); c = mix(c, vec3(.025,.09,.07), back*.85);
    vec3 side = vec3(face.z,0.,-face.x);
    c += vec3(1.,.95,.86)*2.6*box(d, normalize(face*.72 - side*.62 + vec3(0.,.62,0.)), vec3(0.,1.,0.), vec2(.24,.34));
    c += vec3(.62,.78,1.)*.75*box(d, normalize(face*.45 + side*.95 + vec3(0.,.12,0.)), vec3(0.,1.,0.), vec2(.13,.5));
    vec2 g = vec2(atan(d.x,d.z)*3.2, d.y*6.), id = floor(g); float n = h21(id);
    c += vec3(1.,.66,.28)*2.2*step(.68,n)*smoothstep(.2,.04,length(fract(g)-.5+vec2(n-.8,.8-n)*.6))*smoothstep(.75,.3,abs(d.y));
    return c; }
  // gloss: 0 wool, .5 satin paint, 1 glass
  vec3 glass(vec3 alb, vec3 n, vec3 v, vec3 face, float metal, float ao, float gloss){
    alb = pow(alb, vec3(2.2));
    float nv = clamp(dot(n,v),0.,1.), fr = (.04 + .96*pow(1.-nv,5.))*gloss;
    vec3 r = reflect(-v,n), e = mix(vec3(.55), env(r,face), smoothstep(.1,.8,gloss)), sun = normalize(face*.6 + vec3(-.35,.75,.2));
    float dif = .20 + .80*pow(clamp(dot(n,sun)*.5+.5,0.,1.),1.7);
    vec3 amb = mix(vec3(.80,.84,.92), vec3(1.14,1.07,1.), clamp(n.y*.5+.5,0.,1.));
    vec3 c = alb*dif*amb*1.5*(1.-metal*.75) + e*alb*mix(.26*gloss*gloss,1.25,metal) + e*min(fr,.6);
    c += vec3(1.,.97,.92)*pow(max(dot(r,sun),0.),mix(14.,240.,gloss*gloss))*gloss*gloss*1.3;
    c *= ao*(.74+.26*smoothstep(0.,.35,nv));
    c = c*(1.+c*.12)/(1.+c*.30); return pow(max(c,0.), vec3(1./2.2)); }`;

export const SW = `float seed = fract(place.x*91.7 + place.y*13.3), age = max(0., min(time-born, time-late-place.y*intro-seed*.8*step(0.,intro))), hit = max(0., time-rung);
  float wd = length(vec2(atan(sin(place.x-wave.x),cos(place.x-wave.x))*min(place.z,wave.z), place.y-wave.y)), wt = time-wave.w-wd*.07; // a ripple through the whole tree
  if (wt > 0. && wt < hit) hit = wt;
  float jelly = exp(-3.6*hit)*sin(hit*17.)*.17;
  // Newcomers are placed: they pop up just in front of their branch, are lowered onto it, then give and swing.
  float ga = min(1., age/.42), grow = 1. + 2.7*pow(ga-1.,3.) + 1.7*pow(ga-1.,2.);
  float held = 1.-smoothstep(.34,.80,age), set = max(0., age-.76);
  if (set > 0.) jelly += exp(-6.*set)*sin(set*21.)*.2;`;

class Shell {
  p = []; n = []; m = []; ix = [];
  constructor(fine) { this.fine = fine; }
  /** Adds an indexed patch; normals are smoothed across it. m: 0 glass, 1 brass, 2 satin paint, 3 weathered glaze, 4 knitted, 5 cookie, 6 twine, 7 fluffy cuff, 8 ribbon,
   *  9 white glitter, 10 black felt, 11 carrot, 12 scarf; paintable again: 13 velvet, 14 ice, 15 wood, 16 snowy wood */
  add(g, m) {
    const base = this.p.length / 3, P = g.attributes.position; if (!g.attributes.normal) g.computeVertexNormals();
    this.p.push(...P.array); this.n.push(...g.attributes.normal.array); for (let i = 0; i < P.count; i++) this.m.push(m);
    if (g.index) for (const i of g.index.array) this.ix.push(i + base); else for (let i = 0; i < P.count; i++) this.ix.push(i + base);
    return this;
  }
  /** Brass cap, wire ring and a twine bow. */
  cap(top) {
    this.add(new THREE.CylinderGeometry(0.066, 0.08, 0.07, this.fine ? 22 : 7, 1, true).translate(0, top + 0.02, 0), 1).add(new THREE.SphereGeometry(0.066, this.fine ? 18 : 6, this.fine ? 5 : 2, 0, 6.3, 0, 1.571).scale(1, 0.25, 1).translate(0, top + 0.055, 0), 1);
    if (this.fine) this.add(new THREE.TorusGeometry(0.036, 0.006, 6, 18).translate(0, top + 0.1, 0), 1);
    return this.bow(top + 0.15);
  }
  tube(pts, w, m, n = 14) { return this.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q))), this.fine ? n : Math.ceil(n / 3), w, this.fine ? 6 : 3), m); }
  bow(y) {
    if (!this.fine) return this.tube([[-0.2, y + 0.03, 0.02], [0, y, 0.01], [0.2, y + 0.03, 0.02]], 0.02, 6, 9);
    for (const k of [-1, 1]) {
      this.tube([[0, y, 0.01], [k * 0.09, y + 0.055, 0.03], [k * 0.2, y + 0.05, 0.02], [k * 0.215, y + 0.005, 0.02], [k * 0.11, y - 0.012, 0.03], [0, y, 0.01]], 0.0125, 6, 18);
      this.tube([[0, y, 0.015], [k * 0.05, y - 0.04, 0.04], [k * 0.1, y - 0.085, 0.045]], 0.011, 6, 6);
    }
    return this.add(new THREE.SphereGeometry(0.026, 10, 8).translate(0, y, 0.015), 6).tube([[0, y, 0], [0.004, y + 0.12, -0.03], [0, y + 0.24, -0.12]], 0.0115, 6, 6);
  }
  build(n) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute("mat", new THREE.Float32BufferAttribute(this.m, 1)); g.setIndex(this.ix);
    for (const [k, s] of [["place", 3], ["cell", 1], ["born", 1], ["rung", 1], ["hold", 2], ["vis", 1]]) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(n * s), s));
    g.instanceCount = 0; return g;
  }
}
const U = (x, y) => [x / 200 - 0.5, 0.5 - y / 200];
/** Gives a flat outline a domed front and back. height(x, y, s) is the half-thickness; s runs from 0 in the middle to 1 at the rim. */
function puff(outline, cx, cy, height, rings) {
  const n = outline.length, P = [], ix = [];
  for (const side of [1, -1]) {
    const base = P.length / 3; P.push(...U(cx, cy), height(cx, cy, 0) * side);
    for (let k = 1; k <= rings; k++) { const s = Math.sin(((k / rings) * Math.PI) / 2); for (const [x, y] of outline) { const X = cx + (x - cx) * s, Y = cy + (y - cy) * s; P.push(...U(X, Y), k === rings ? 0 : height(X, Y, s) * side); } }
    const f = (a, b, c) => (side > 0 ? ix.push(a, c, b) : ix.push(a, b, c));
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; f(base, base + 1 + i, base + 1 + j); for (let q = 0; q < rings - 1; q++) { const a = base + 1 + q * n; f(a + i, a + n + i, a + n + j); f(a + i, a + n + j, a + j); } }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setIndex(ix); g.computeVertexNormals();
  // Average the two rims so the edge is rounded, not creased.
  const N = g.attributes.normal, half = P.length / 6;
  for (let i = half - n; i < half; i++) { const x = N.getX(i) + N.getX(i + half), y = N.getY(i) + N.getY(i + half), l = Math.hypot(x, y) || 1; N.setXYZ(i, x / l, y / l, 0); N.setXYZ(i + half, x / l, y / l, 0); }
  return g;
}
/** A soft tube following a centre line in the drawing plane. */
function sweep(pts, flat, closeEnd, m = 24) {
  const rings = [...pts]; const P = [], ix = [];
  const [x1, y1, w1] = pts.at(-1), [x0, y0] = pts.at(-2), l = Math.hypot(x1 - x0, y1 - y0), tx = (x1 - x0) / l, ty = (y1 - y0) / l;
  if (closeEnd) for (let i = 1; i <= 7; i++) { const a = (i / 7) * 1.5708; rings.push([x1 + tx * w1 * Math.sin(a), y1 + ty * w1 * Math.sin(a), Math.max(0.05, w1 * Math.cos(a)), tx, ty]); }
  rings.forEach(([x, y, w, dx, dy], i) => {
    if (dx === undefined) { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], q = Math.hypot(b[0] - a[0], b[1] - a[1]); dx = (b[0] - a[0]) / q; dy = (b[1] - a[1]) / q; }
    for (let j = 0; j < m; j++) { const a = (j / m) * 6.28319; P.push(...U(x + dy * w * Math.cos(a), y - dx * w * Math.cos(a)), (w / 200) * flat * Math.sin(a)); }
    if (i) for (let j = 0; j < m; j++) { const a = (i - 1) * m, k = (j + 1) % m; ix.push(a + j, a + k, a + m + j, a + k, a + m + k, a + m + j); }
  });
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
}

/** A patch of surface from at(u, v) -> [x, y, z], with u and v from 0 to 1. */
function patch(nu, nv, at) {
  const P = [], ix = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) P.push(...at(i / nu, j / nv));
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; ix.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
const mix = (a, b, t) => a + (b - a) * t, ball = (x, y, z, r, a = 10, b = 7) => new THREE.SphereGeometry(r, a, b).translate(x, y, z);

function snowman(s, fine) {
  const seg = (a, b) => (fine ? a : b), body = (y) => { const g = (0.5 - y) * 200; for (let i = 1; i < SNOWMAN.length; i++) { const [r1, y1] = SNOWMAN[i - 1], [r0, y0] = SNOWMAN[i]; if (g >= y0 && g <= y1) return mix(r0, r1, (g - y0) / (y1 - y0)) / 200; } return 0; };
  s.add(new THREE.LatheGeometry(spline(SNOWMAN, seg(26, 9)).map(([r, y]) => new THREE.Vector2(Math.max(0.0004, r / 200), 0.5 - y / 200)), seg(34, 14)), 0).add(ball(0, 0.1, 0, 0.152, seg(30, 12), seg(20, 8)), 0);
  // hat
  s.add(new THREE.SphereGeometry(0.185, seg(30, 12), seg(8, 4)).scale(1, 0.11, 0.95).translate(0, 0.213, 0), 10).add(new THREE.CylinderGeometry(0.122, 0.108, 0.15, seg(28, 10)).translate(0, 0.295, 0), 10).add(new THREE.CylinderGeometry(0.1135, 0.112, 0.036, seg(28, 10), 1, true).translate(0, 0.246, 0), 8);
  // face and buttons
  for (const k of [-1, 1]) s.add(ball(k * 0.05, 0.137, 0.137, 0.0165, seg(10, 5), seg(7, 3)), 10);
  s.add(new THREE.ConeGeometry(0.024, 0.13, seg(12, 5)).rotateX(1.5708).rotateY(0.45).translate(0.024, 0.1, 0.2), 11);
  if (fine) for (let i = 0; i < 5; i++) { const x = (i - 2) * 0.031; s.add(ball(x, 0.047 + x * x * 5.5, Math.sqrt(0.15 ** 2 - x * x - 0.0025), 0.0105, 7, 5), 10); }
  for (const y of [-0.13, -0.215, -0.305]) s.add(ball(0.012, y, body(y) - 0.002, 0.0165, seg(10, 5), seg(7, 3)), 10);
  // twig arms
  for (const k of [-1, 1]) { s.tube([[k * 0.15, -0.09, 0], [k * 0.27, -0.03, 0.01], [k * 0.37, 0.055, 0.02]], 0.0125, 10, 8); if (fine) for (const [x, y] of [[0.355, 0.125], [0.44, 0.06], [0.425, 0.105]]) s.tube([[k * 0.34, 0.028, 0.017], [k * mix(0.35, x, 0.5), mix(0.04, y, 0.55), 0.02], [k * x, y, 0.02]], 0.0095, 10, 4); }
  // scarf with one loose end
  s.add(new THREE.TorusGeometry(0.118, 0.042, seg(12, 6), seg(30, 12)).rotateX(1.5708).scale(1, 0.85, 1).translate(0, -0.03, 0), 12).add(ball(-0.085, -0.045, 0.115, 0.046, seg(12, 6), seg(9, 4)), 12);
  for (const z of [0, 0.014]) s.add(patch(4, seg(10, 4), (u, v) => [-0.085 - 0.085 * v + (u - 0.5) * mix(0.06, 0.11, v), -0.05 - 0.2 * v + (u - 0.5) * 0.035, 0.135 + 0.085 * Math.sin(v * 1.9) + z + 0.01 * Math.sin(v * 9)]), 12);
  return s.cap(0.365);
}

function cane(s, fine) {
  const W = 14.5, line = spline(CANE, fine ? 60 : 20);
  const [x0, y0] = CANE[0], start = [1, 2, 3, 4].slice(0, fine ? 4 : 2).map((i, _, l) => { const a = (i / (l.length + 1)) * 1.5708; return [x0, y0 + W * Math.cos(a), Math.max(0.3, W * Math.sin(a))]; });
  s.add(sweep([[x0, y0 + W, 0.05], ...start, ...line.map(([x, y]) => [x, y, W])], 1, true, fine ? 24 : 9), 0);
  return s.cap(0.415);
}

function velvet(s, fine) {
  const nu = fine ? 40 : 14, nv = fine ? 8 : 2, Y = 0.2;
  for (const k of [-1, 1]) {
    s.add(patch(nu, nv, (u, v) => { // one loop: out along the front, round the end, back behind
      const t = u * 6.28319, q = (1 - Math.cos(t)) / 2, h = mix(0.045, 0.118, q ** 0.7), w = v * 2 - 1;
      return [k * (0.02 + 0.4 * q + 0.012 * w * q), Y + w * h - 0.03 * q + 0.012 * Math.sin(q * 5), 0.015 + 0.075 * Math.sin(t) * (0.35 + 0.65 * Math.sin(q * 2.6)) + 0.014 * Math.cos(w * 5 + 0.6) * (1 - q) * Math.sign(Math.sin(t) + 1e-6)]; }), 13);
    s.add(patch(fine ? 12 : 4, fine ? 24 : 8, (u, v) => { // a tail, cut at a slant
      const w = u * 2 - 1, wide = mix(0.045, 0.092, Math.min(1, v * 1.7) ** 0.7), x = 0.03 + 0.1 * v ** 0.9 + w * wide, y = Y - 0.03 - v * (0.62 - 0.1 * w * v);
      return [k * x, y, 0.03 + 0.02 * Math.sin(v * 5.2 + k) + 0.018 * Math.cos(w * 4.5) * (1 - v * 0.6) + (k > 0 ? 0.012 : 0)]; }), 13);
  }
  // the knot: a soft wrapped band
  s.add(patch(fine ? 24 : 8, fine ? 10 : 3, (u, v) => { const a = u * 6.28319, w = v * 2 - 1, c = Math.cos(a), q = Math.sin(a), e = (x) => Math.sign(x) * Math.abs(x) ** 0.6; return [w * 0.066, Y + e(q) * (0.066 - 0.008 * w * w), 0.02 + e(c) * (0.075 - 0.016 * w * w) + 0.004 * Math.sin(w * 9)]; }), 13);
  return s.tube([[0, Y + 0.05, -0.03], [0.004, 0.4, -0.035], [0, 0.62, -0.12]], 0.0115, 6, 8);
}

function snowflake(s, fine) {
  const Y = -0.03, shard = (a, r0, r1, w, off = 0, at = 0) => { // a cut crystal lying along angle a, starting from a point on the arm
    const g = new THREE.CylinderGeometry(0.5, 0.5, 1, fine ? 6 : 4, 3).toNonIndexed(), p = g.attributes.position, L = r1 - r0;
    for (let i = 0; i < p.count; i++) { const t = p.getY(i) + 0.5, k = t < 0.01 ? 0.45 : t > 0.99 ? 0.02 : t < 0.5 ? 0.8 : 1; const x = p.getX(i) * w * k, z = p.getZ(i) * w * 0.95 * k, y = r0 + (t > 0.5 && t < 0.99 ? 0.78 : t) * L; p.setXYZ(i, x, y, z); }
    g.rotateZ(-off); g.translate(0, at, 0); g.rotateZ(-a); g.translate(0, Y, 0); g.deleteAttribute("normal"); g.computeVertexNormals(); return g; };
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3; s.add(shard(a, 0, 0.36, 0.05), 14).add(shard(a, 0.3, 0.43, 0.072), 14);
    for (const k of [-1, 1]) { s.add(shard(a, 0, 0.145, 0.046, k * 0.82, 0.17), 14).add(shard(a, 0, 0.115, 0.04, k * 0.82, 0.255), 14); if (fine) s.add(shard(a, 0, 0.05, 0.03, k * 1.25, 0.12), 14).add(shard(a, 0, 0.065, 0.028, k * 0.8, 0.325), 14); }
    s.add(shard(a + Math.PI / 6, 0.02, 0.16, 0.042), 14);
  }
  if (fine) s.add(new THREE.IcosahedronGeometry(0.045, 0).translate(0, Y, 0), 14);
  return s.tube([[0, 0.375, 0], [0.004, 0.5, -0.02], [0, 0.64, -0.12]], 0.009, 6, 8);
}

function pinecone(s, fine) {
  const N = fine ? 84 : 36, R = (t) => mix(0.13, 0.31, Math.min(1, t / 0.38) ** 0.6) * (t > 0.38 ? Math.max(0.3, 1 - ((t - 0.38) / 0.62) ** 2.1 * 0.72) : 1);
  s.add(new THREE.SphereGeometry(0.13, fine ? 14 : 7, fine ? 10 : 5).scale(1, 2.75, 1).translate(0, -0.05, 0), 15);
  for (let i = 0; i < N; i++) { // scales in the golden spiral, each a thin spoon with a snowy lip
    const t = (i + 0.5) / N, a = i * 2.39996, r = R(t), y = mix(0.27, -0.42, t), size = (fine ? 1 : 1.4) * mix(0.55, 1.12, r / 0.31), tilt = mix(-0.75, 0.75, t);
    const place = (g) => g.rotateX(tilt).translate(0, y, 0).rotateY(a), long = r * 0.52;
    s.add(place(new THREE.SphereGeometry(1, fine ? 10 : 5, fine ? 6 : 3).scale(0.074 * size, 0.014 * size + 0.002, long).translate(0, 0, r - long)), 15);
    s.add(place(new THREE.SphereGeometry(1, fine ? 10 : 5, fine ? 6 : 3).scale(0.062 * size, 0.0175 * size + 0.002, 0.034 * size).translate(0, 0.002, r - 0.03 * size)), 16);
  }
  return s.add(new THREE.CylinderGeometry(0.02, 0.03, 0.09, fine ? 10 : 5).translate(0, 0.33, 0), 15).bow(0.37);
}

export function ornamentShapes(n, fine = true) {
  const thin = (o) => (fine ? o : o.filter((_, i) => i % 4 === 0)), seg = (a, b) => (fine ? a : b);
  const lathe = (pts, k) => new THREE.LatheGeometry(spline(pts, seg(30, 10)).map(([x, y]) => new THREE.Vector2(Math.max(0.0004, x / 200), 0.5 - y / 200)).reverse(), k);
  const cuff = spline(SOCK.cuff, seg(8, 3)).map(([x, y, w], i, l) => [x, y, w * (0.9 + 0.12 * Math.sin((i / (l.length - 1)) * Math.PI) ** 0.6)]), [x, y, w] = cuff[0];
  const S = () => new Shell(fine);
  return [
    S().add(new THREE.SphereGeometry(0.43, seg(40, 20), seg(26, 13)).scale(1, 0.93, 1).translate(0, -0.035, 0), 0).cap(0.36),
    S().add(puff(thin(STAR), 100, 108, (_x, _y, s) => 0.045 + 0.125 * (1 - s) ** 0.85 - 0.045 * s ** 6, seg(9, 3)), 3).cap(0.405),
    S().add(lathe(DROP, seg(40, 20)), 2).cap(0.375),
    S().add(sweep(spline(SOCK.line, seg(22, 8)), 0.62, true, seg(24, 10)), 4).add(sweep([[x + 1, y + 13, w * 0.72], [x, y - 1, w * 0.8], ...cuff, [118.5, 58, 34]], 0.72, false, seg(28, 10)), 7)
      .tube([[0.12, 0.37, 0], [0.085, 0.48, 0.01], [0.115, 0.56, 0], [0.145, 0.48, -0.01], [0.13, 0.37, 0]], 0.011, 8, 18),
    S().add(puff(thin(COOKIE), 100, 108, (x, y) => { const d = Math.min(1, -cookie(x, y) / 15); return 0.085 * Math.sqrt(Math.max(0, 1 - (1 - d) ** 2)); }, seg(12, 4)), 5).bow(0.47),
    S().add(puff(thin(HEART), 100, 96, (_x, _y, s) => 0.21 * (1 - s ** 2.4) ** 0.55, seg(11, 4)), 0).cap(0.235),
    S().add(lathe(BELL, seg(40, 20)), 2).add(new THREE.SphereGeometry(0.085, seg(18, 8), seg(12, 6)).translate(0, -0.35, 0), 1).cap(0.385),
    snowman(S(), fine), cane(S(), fine), velvet(S(), fine), snowflake(S(), fine), pinecone(S(), fine),
  ].map((s) => s.build(n));
}

export function glassMaterial(uniforms, cell, pad) {
  return new THREE.ShaderMaterial({
    uniforms, side: THREE.DoubleSide, alphaToCoverage: true,
    vertexShader: `attribute vec3 place; attribute float cell, born, rung, mat; attribute vec2 hold; attribute float vis; uniform float time, swing, sway, solo, intro, late, S, turn, squash; uniform vec4 wave;
      varying vec3 vn, vw, vo, vface, vr; varying float vm, vc, f, vao;
      void main(){ ${SW} vec3 p = position, n = normal, o, r;
        if (solo > .5) { o = vec3(0.,0.,1.); r = vec3(1.,0.,0.); float y = turn; p.y = (p.y-.5)*(1.+squash)+.5; p.xz *= 1.-squash*.6; p = vec3(p.x*cos(y)+p.z*sin(y), p.y, p.z*cos(y)-p.x*sin(y)); n = vec3(n.x*cos(y)+n.z*sin(y), n.y, n.z*cos(y)-n.x*sin(y)); vw = p; }
        else {
          o = vec3(sin(place.x),0.,cos(place.x)); r = vec3(cos(place.x),0.,-sin(place.x));
          float a = sin(time*(1.1+seed*.7)+seed*40.)*sway + swing*(.5+.5*seed) + exp(-2.*hit)*sin(hit*13.)*.7 + exp(-1.9*set)*sin(set*8.5)*.34 + held*(seed-.5)*.5;
          float tw = (seed-.5)*.25 + sin(time*(.5+seed*.4)+seed*70.)*sway*3. + swing*(seed-.5)*3. + exp(-1.3*hit)*sin(hit*7.)*.9;
          float tip = swing*swing*.35;
          float va = clamp((time-abs(vis))*3.4,0.,1.), pop = vis >= 0. ? (va >= 1. ? 1. : 1.+2.7*pow(va-1.,3.)+1.7*pow(va-1.,2.)) : 1.-va*va;
          p *= grow*pop*.92*(1.+.24*hold.x); p.y = (p.y-.5)*(1.+jelly)+.5; p.xz *= 1.-jelly*.6; p.x *= 1.-jelly*.6; p = vec3(p.x*cos(tw)+p.z*sin(tw), p.y, p.z*cos(tw)-p.x*sin(tw)); n = vec3(n.x*cos(tw)+n.z*sin(tw), n.y, n.z*cos(tw)-n.x*sin(tw));
          a += hold.y; p.y -= .5; p = vec3(p.x*cos(a)-p.y*sin(a), p.x*sin(a)+p.y*cos(a), p.z); n = vec3(n.x*cos(a)-n.y*sin(a), n.x*sin(a)+n.y*cos(a), n.z); p.y += .5; p.z -= p.y*tip;
          p *= S; vw = o*(place.z + (S < 1. ? .05+.25*S : .17+.13*S) + hold.x*.45*S + held*.42*S) + vec3(0.,-place.y+held*(1.6-held)*.75*S,0.) + r*p.x + vec3(0.,p.y,0.) + o*p.z; n = r*n.x + vec3(0.,n.y,0.) + o*n.z;
        }
        vao = solo > .5 ? 1. : smoothstep(-.55,.25,position.z*.9+.15*position.y+.12); vn = n; vo = position; vface = o; vr = r; vm = mat; vc = cell;
        vec4 q = viewMatrix*vec4(vw,1.); f = -q.z; gl_Position = projectionMatrix*q; }`,
    fragmentShader: `uniform sampler2D atlas; uniform vec3 fogColor; uniform float fogNear, fogFar, per;
      varying vec3 vn, vw, vo, vface, vr; varying float vm, vc, f, vao; ${GLASS}
      vec4 skin(vec2 q){ vec2 u = clamp(vec2(q.x+.5,.5-q.y), 0., 1.)*${((cell - 2 * pad) / cell).toFixed(5)} + ${(pad / cell).toFixed(5)}; return texture2D(atlas, (vec2(mod(vc,per), floor(vc/per))+u)/per); }
      float noise(vec2 p){ vec2 i = floor(p), q = fract(p); q = q*q*(3.-2.*q); return mix(mix(h21(i),h21(i+vec2(1.,0.)),q.x), mix(h21(i+vec2(0.,1.)),h21(i+vec2(1.,1.)),q.x), q.y); }
      vec3 bump(vec3 n, float k){ float e = .011; vec2 p = vo.xy;
        vec2 g = vec2(skin(p-vec2(e,0.)).a-skin(p+vec2(e,0.)).a, skin(p-vec2(0.,e)).a-skin(p+vec2(0.,e)).a);
        return normalize(n + (vr*g.x + vec3(0.,g.y,0.))*k*smoothstep(.1,.5,abs(dot(n,vface)))); }
      void main(){ vec3 v = normalize(cameraPosition-vw), n = normalize(vn), alb; float metal = 0., ao = mix(.5,1.,vao), gloss = 1.; vec2 p = vo.xy;
        if (!gl_FrontFacing) { n = -n; ao *= .4; }
        float grain = noise(p*vec2(9.,70.)), spot = noise(p*26.)*.6 + noise(p*60.)*.4;
        if (vm < .5) { alb = skin(p).rgb; n = bump(n,.35); metal = .1; }
        else if (vm < 1.5) { alb = vec3(.66,.48,.24)*(.8+.4*spot); metal = .85; gloss = .7; n = normalize(n + vr*.35*sin(atan(vo.x,vo.z)*22.)); }
        else if (vm < 2.5) { alb = skin(p).rgb*(.86+.2*grain); n = bump(n,.9); n = normalize(n + vr*(grain-.5)*.10); gloss = .52; }
        else if (vm < 3.5) { vec4 s = skin(p); float rim = smoothstep(.055,.0,abs(vo.z)), wear = smoothstep(.70,.98,spot*.62+rim*.58)*(1.-smoothstep(.55,.95,s.a)*.75);
          alb = mix(s.rgb*(.84+.26*spot), vec3(.52,.31,.15), wear*.85); alb = mix(alb, vec3(.90,.90,.86), .32*smoothstep(.66,.86,noise(p*40.+7.))*(1.-wear)); n = bump(n,1.6); n = normalize(n + (vr*(spot-.5)+vec3(0.,noise(p*33.)-.5,0.))*.16); gloss = .62*(1.-wear*.6); }
        else if (vm < 4.5) { vec2 q = p*vec2(27.,33.); float fx = fract(q.x)-.5; q.y += abs(fx)*1.1; vec2 id = floor(q); float fy = fract(q.y)-.5, l = abs(fx)*2.-.5; // V-shaped stitches; the drawing is sampled once per stitch
          alb = skin(vec2((id.x+.5)/27., (id.y+.25)/33.)).rgb*(.90+.2*h21(id)); float far = smoothstep(9.,30.,f), h = (1.-3.4*l*l)*(1.-3.*fy*fy);
          n = normalize(n + (vr*sign(fx)*l*1.5 + vec3(0.,fy*1.3,0.))*(1.-far)); ao *= mix(.42+.62*clamp(h,0.,1.), .85, far); gloss = .0; }
        else if (vm < 5.5) { vec4 s = skin(p); float ice = smoothstep(.62,.9,s.a); alb = mix(min(s.rgb*vec3(1.42,1.30,1.05),1.)*(.82+.30*spot), s.rgb*1.04, ice); n = bump(n, 3.2); n = normalize(n + (vr*(noise(p*22.)-.5)+vec3(0.,noise(p*22.+9.)-.5,0.))*.22*(1.-ice)); gloss = mix(.60,.68,ice);
          ao *= 1. - .35*smoothstep(.52,.60,s.a)*(1.-ice); }
        else if (vm < 6.5) { float tw = sin((vo.x*.8+vo.y)*210.+vo.z*120.); alb = mix(vec3(.50,.36,.21), vec3(.80,.65,.44), tw*.5+.5)*(.85+.3*spot); n = normalize(n + (vr+vec3(0.,1.,0.))*tw*.3); gloss = .05; }
        else if (vm < 7.5) { vec2 fz = vec2(p.x+vo.z*.7,p.y); float a = noise(fz*95.)*.6+noise(fz*41.+3.)*.4, b = noise(fz*95.+31.)*.6+noise(fz*41.+17.)*.4, k = noise(fz*17.); alb = vec3(.985,.975,.955); n = normalize(n + (vr*(a-.5)+vec3(0.,b-.5,0.))*1.1); ao *= .90+.10*k+.10*a; gloss = 0.; }
        else if (vm < 8.5) { alb = vec3(.78,.10,.12); gloss = .4; }
        else if (vm < 9.5) { vec3 g = floor(vo*170.); float s = h21(g.xy+g.z*7.3), t = h21(g.yx+g.z*3.1+5.); alb = vec3(1.12,1.13,1.15)*(.9+.2*s); n = normalize(n + (vr*(s-.5)+vec3(0.,t-.5,0.))*.7); gloss = .22; ao = mix(ao,1.,.5); }
        else if (vm < 10.5) { alb = vec3(.085,.075,.07)*(.8+.5*spot); gloss = .38; }
        else if (vm < 11.5) { alb = vec3(.93,.44,.10)*(.85+.25*noise(p*vec2(20.,60.))); gloss = .45; }
        else if (vm < 12.5) { vec2 q = vec2(p.x+vo.z*.6,p.y)*15., c = fract(q)-.5; float l = length(c), an = atan(c.y,c.x), fl = smoothstep(.07,.02,abs(sin(an*3.))*l)*step(l,.3)*step(.35,h21(floor(q))); alb = mix(vec3(.72,.07,.10)*(.85+.3*spot), vec3(.97), fl*(1.-smoothstep(9.,25.,f))); gloss = .22; }
        else if (vm < 13.5) { vec4 s = skin(p); float nv = clamp(abs(dot(n,v)),0.,1.), nap = noise(p*vec2(38.,16.))*.6+noise(p*170.)*.4; alb = s.rgb*(.50+.22*nap) + s.rgb*pow(1.-nv,2.2)*1.15 + s.rgb*.35*smoothstep(.55,.9,noise(p*7.+3.)); alb = mix(alb, s.rgb*(.75+.4*nap), smoothstep(.62,.95,s.a)*.6); n = normalize(n + (vr*(nap-.5)+vec3(0.,nap-.5,0.))*.18); gloss = .06; if (!gl_FrontFacing) ao *= 1.7; }
        else if (vm < 14.5) { vec4 s = skin(p); float nv = clamp(abs(dot(n,v)),0.,1.), inner = noise(p*vec2(31.,27.)+vo.z*40.); alb = mix(vec3(.80,.88,.95), s.rgb, .55)*(.40+.70*smoothstep(.25,.8,inner)*nv+.22*nv); alb = mix(alb, s.rgb, smoothstep(.62,.95,s.a)*.75); metal = .42; n = normalize(n + (vr*(inner-.5)+vec3(0.,noise(p*24.+9.)-.5,0.))*.35); }
        else { vec4 s = skin(p); float r = length(vo.xz), bits = noise(p*48.+vo.z*31.)*.6+noise(p*110.+vo.z*70.)*.4; alb = s.rgb*(.62+.6*grain)*mix(.45,1.15,smoothstep(.06,.27,r)); float white = vm > 15.5 ? smoothstep(.26,.44,bits) : 0.; alb = mix(alb, vec3(.93,.93,.91), white*(1.-smoothstep(.62,.95,s.a))); ao *= mix(.55,1.,smoothstep(.08,.26,r)); n = normalize(n + (vr*(bits-.5)+vec3(0.,grain-.5,0.))*.3); gloss = .16; }
        vec3 c = glass(alb, n, v, vface, metal, ao, gloss);
        gl_FragColor = vec4(mix(c, fogColor, smoothstep(fogNear,fogFar,f)), 1.); }`,
  });
}
