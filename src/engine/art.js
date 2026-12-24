// Drawing format shared by the tree, the composer and /admin.
// art = { s: shape, c: base colour, k: strokes }, stroke = [colour, width, x, y, x, y, ...] on a 200x200 grid.
export const COLORS = ["#c9222f", "#e8ac3e", "#1f6f4d", "#2f63ad", "#f6f1e6", "#1d2326", "#ee9fb3", "#7a4b2b", "#8dc6d3", "#5f418f"];
export const COLOR_NAMES = ["Red", "Gold", "Green", "Blue", "Snow", "Ink", "Pink", "Brown", "Ice", "Plum"];
import { SHAPES, pack, unpack } from "./shapes.js";
export { SHAPES, pack, unpack };
export const DEFAULT_COLOR = [4, 2, 0, 0, 7, 0, 1, 4, 4, 2, 4, 7]; // what each one is before you dip it

// ---- outlines on the 200x200 grid, shared by the drawing pad and the 3D models
const TAU = Math.PI * 2, smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - (h * h * k) / 4; };
const limb = (x, y, ax, ay, bx, by, r) => { const dx = bx - ax, dy = by - ay, t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy))); return Math.hypot(x - ax - dx * t, y - ay - dy * t) - r; };
/** Signed distance to the gingerbread figure (negative inside). */
export function cookie(x, y) {
  const m = 100 + Math.abs(x - 100);
  let d = Math.hypot(x - 100, (y - 54) * 1.04) - 41;
  d = smin(d, limb(x, y, 100, 98, 100, 128, 30), 13);
  d = smin(d, limb(m, y, 112, 101, 161, 91, 19), 13);
  return smin(d, limb(m, y, 114, 134, 140, 171, 20.5), 11);
}
export const COOKIE = Array.from({ length: 112 }, (_, i) => {
  const a = (i / 112) * TAU, dx = Math.sin(a), dy = -Math.cos(a); let t = 118; while (cookie(100 + dx * t, 108 + dy * t) > 0) t -= 0.4; return [100 + dx * t, 108 + dy * t];
});
export const STAR = Array.from({ length: 100 }, (_, i) => { // fat, rounded points
  const a = (i / 100) * TAU, k = Math.abs(((((a / TAU) * 5) % 1) + 1) % 1 - 0.5) * 2, q = 47 + 45 * k ** 1.55 - 7 * Math.max(0, k - 0.86) / 0.14 * 0.6; return [100 + q * Math.sin(a), 108 - q * Math.cos(a)];
});
export const DROP = [[0, 24], [26, 26], [48, 38], [61, 60], [65, 84], [60, 110], [47, 138], [29, 164], [12, 184], [0, 192]]; // radius, y
const bez = (a, b, c, d) => Array.from({ length: 22 }, (_, i) => { const t = i / 22, u = 1 - t; return [0, 1].map((k) => u ** 3 * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t ** 3 * d[k]); });
export const HEART = [...bez([100, 56], [116, 12], [188, 12], [188, 74]), ...bez([188, 74], [188, 122], [128, 156], [100, 188]), ...bez([100, 188], [72, 156], [12, 122], [12, 74]), ...bez([12, 74], [12, 12], [84, 12], [100, 56])];
export const BELL = [[0, 22], [20, 24], [38, 36], [48, 62], [54, 94], [60, 122], [70, 142], [84, 154], [87, 162], [83, 168]];
export const SOCK = { // centre line with radius
  line: [[120, 34, 35], [118, 62, 35], [115, 92, 35.5], [106, 120, 38], [88, 142, 36], [67, 156, 31], [50, 163, 27]], cuff: [[121, 20, 43], [119, 56, 42]] };
export const SNOWMAN = [[0, 197], [28, 196], [45, 184], [53, 162], [49, 138], [38, 120], [31, 108], [22, 98], [0, 94]];
const arc = Array.from({ length: 17 }, (_, i) => { const a = (i / 16) * Math.PI; return [101 + 31 * Math.cos(a), 60 - 31 * Math.sin(a)]; });
export const CANE = [...Array.from({ length: 13 }, (_, i) => [132, 184 - i * 9.6]), ...arc, [70, 68], [70, 77]]; // centre line, bottom to tip
function spline(pts, n) {
  const out = []; for (let i = 0; i <= n; i++) { const t = (i / n) * (pts.length - 1), k = Math.min(pts.length - 2, Math.floor(t)), f = t - k, q = (j) => pts[Math.min(pts.length - 1, Math.max(0, j))], [a, b, c, d] = [q(k - 1), q(k), q(k + 1), q(k + 2)];
    out.push(b.map((_, m) => 0.5 * (2 * b[m] + (c[m] - a[m]) * f + (2 * a[m] - 5 * b[m] + 4 * c[m] - d[m]) * f * f + (3 * b[m] - a[m] - 3 * c[m] + d[m]) * f ** 3))); }
  return out;
}
export { spline };
const poly = (pts) => { const p = new Path2D(); pts.forEach(([x, y]) => p.lineTo(x, y)); p.closePath(); return p; };
const ribbon = (pts, round) => {
  const L = [], R = []; pts.forEach(([x, y, w], i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = (b[1] - a[1]) / l, ny = -(b[0] - a[0]) / l; L.push([x + nx * w, y + ny * w]); R.unshift([x - nx * w, y - ny * w]); });
  const mid = []; if (round) { const [x, y, w] = pts.at(-1), [p, q] = L.at(-1), a0 = Math.atan2(q - y, p - x); for (let i = 1; i < 12; i++) { const a = a0 + (i / 12) * Math.PI; mid.push([x + Math.cos(a) * w, y + Math.sin(a) * w]); } }
  return poly([...L, ...mid, ...R]);
};
const round = new Path2D(); round.ellipse(100, 107, 86, 80, 0, 0, 7);
const dropSide = spline(DROP, 40), CUFF = ribbon(SOCK.cuff);
const bellSide = spline(BELL, 30);
const PATHS = [round, poly(STAR), poly([...dropSide.map(([x, y]) => [100 + x, y]), ...dropSide.map(([x, y]) => [100 - x, y]).reverse()]), ribbon(spline(SOCK.line, 40), true), poly(COOKIE), poly(HEART), poly([...bellSide.map(([x, y]) => [100 + x, y]), ...bellSide.map(([x, y]) => [100 - x, y]).reverse()]), ...extras()];
function extras() { // flat versions of the newer ones, for /admin
  const man = new Path2D(); man.ellipse(100, 148, 53, 48, 0, 0, 7); man.ellipse(100, 82, 31, 31, 0, 0, 7); man.rect(76, 24, 48, 34);
  const bow = poly([[100, 58], [30, 36], [22, 84], [92, 72], [62, 178], [90, 192], [100, 90], [110, 192], [138, 178], [108, 72], [178, 84], [170, 36]]);
  const flake = new Path2D(); for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3, c = Math.cos(a), s = Math.sin(a), at = (x, y) => [100 + x * c - y * s, 108 + x * s + y * c]; flake.addPath(poly([at(0, -8), at(40, -6), at(56, -26), at(62, -20), at(54, -5), at(86, 0), at(54, 5), at(62, 20), at(56, 26), at(40, 6), at(0, 8)])); }
  const cone = new Path2D(); cone.ellipse(100, 112, 62, 82, 0, 0, 7);
  return [man, ribbon(CANE.map(([x, y]) => [x, y, 15]), true), bow, flake, cone];
}

function strokes(ctx, art, extra) {
  ctx.lineCap = ctx.lineJoin = "round";
  for (const k of art.k) {
    ctx.strokeStyle = COLORS[k[0]];
    ctx.lineWidth = k[1] + extra;
    ctx.beginPath();
    ctx.moveTo(k[2], k[3]);
    if (k.length === 4) ctx.lineTo(k[2] + 0.01, k[3]);
    for (let i = 4; i < k.length - 2; i += 2)
      ctx.quadraticCurveTo(k[i], k[i + 1], (k[i] + k[i + 2]) / 2, (k[i + 1] + k[i + 3]) / 2);
    if (k.length > 4) ctx.lineTo(k[k.length - 2], k[k.length - 1]);
    ctx.stroke();
  }
}

/** Just the paint, to be wrapped around a 3D ornament. Alpha holds paint thickness: half = bare, full = brushed on. */
export function paintSkin(ctx, art, cell, pad) {
  ctx.clearRect(0, 0, cell, cell); ctx.globalAlpha = 0.5; ctx.fillStyle = COLORS[art.c]; ctx.fillRect(0, 0, cell, cell); ctx.globalAlpha = 1;
  ctx.save(); ctx.translate(pad, pad); ctx.scale((cell - 2 * pad) / 200, (cell - 2 * pad) / 200);
  strokes(ctx, art, 0);
  ctx.restore();
}

/** Draws art into a size x size box whose top-left corner is (x, y). */
export function drawArt(ctx, art, x, y, size) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 200, size / 200);
  const p = PATHS[art.s];
  if (art.s !== 3 && art.s !== 4) { ctx.fillStyle = "#a98149"; ctx.fillRect(88, [14, 6, 12, 0, 0, 38, 10, 10, 6, 30, 6, 14][art.s], 24, 22); if (art.s === 6) { ctx.beginPath(); ctx.arc(100, 170, 17, 0, 7); ctx.fill(); } }
  ctx.fillStyle = COLORS[art.c]; ctx.fill(p);
  ctx.save(); ctx.clip(p); strokes(ctx, art, 0); ctx.lineWidth = 9; ctx.strokeStyle = "rgba(10,30,40,.16)"; ctx.stroke(p); ctx.restore();
  if (art.s === 3) { ctx.fillStyle = "#f7f5ef"; ctx.fill(CUFF); ctx.lineWidth = 2; ctx.strokeStyle = "rgba(10,30,40,.16)"; ctx.stroke(CUFF); }
  ctx.restore();
}
