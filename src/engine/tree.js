// Where every ornament hangs. Pure and deterministic: ornament n never moves, and the tree only grows.
// y runs downwards from the star at 0. One unit is half a metre.
export const UNIT_M = 0.2; // a bare tree is about 1 m; a double-decker bus takes about 125 ornaments
const BLOCK = 10; // nearby numbers hang near each other, so a close-up needs few chunks of data


function rng(seed) {
  let a = (seed * 0x9e3779b1) | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function shuffle(a, r) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const next = (y) => y + Math.max(3, Math.round(y * 0.22));

/** One layer of boughs: a cone section slightly wider than the top of the next. */
export function makeTier(top, end) {
  const r0 = 0.315 * top + 0.12, r1 = 0.37 * end + 0.18;
  return { top, end, r0, r1, slope: (r1 - r0) / (end - top) };
}
export const tierRadius = (t, y) => t.r0 + t.slope * (y - t.top);

export class Tree {
  tiers = []; // each also has first (0-based index of its first slot), size, as (angles), ys
  count = -1;

  addTier() {
    const last = this.tiers.at(-1), top = last ? last.end : 0;
    const t = makeTier(top, next(top)), r = rng(this.tiers.length + 1), blocks = new Map();
    for (let row = t.top || 0.5; row < t.end - 0.6; row += 1.25) {
      const n = Math.max(2, Math.floor((2 * Math.PI * tierRadius(t, row + 0.6)) / 1.5)), turn = r() * 6.283;
      for (let i = 0; i < n; i++) {
        const key = Math.floor((row - t.top) / BLOCK) * 1e5 + Math.floor(i / BLOCK);
        if (!blocks.has(key)) blocks.set(key, []);
        // Rows start at a random turn when small; large rows stay aligned so blocks stay compact.
        const a = ((i + (r() - 0.5) * 0.24) / n) * 6.28318 + (n < 40 ? turn : 0);
        blocks.get(key).push([a, row + 0.57 + (r() - 0.5) * 0.24]);
      }
    }
    const slots = shuffle([...blocks.values()], r).flatMap((b) => shuffle(b, r));
    this.tiers.push(Object.assign(t, { first: last ? last.first + last.size : 0, size: slots.length,
      as: Float32Array.from(slots, (s) => s[0]), ys: Float32Array.from(slots, (s) => s[1]) }));
  }

  grow(count) {
    if (count === this.count) return;
    this.count = count;
    while (!this.tiers.length || this.tiers.at(-1).first + this.tiers.at(-1).size <= count) this.addTier();
    this.ground = this.groundFor(count);
    this.metres = (this.ground + 1) * UNIT_M;
  }

  tierOf(index) {
    for (let k = this.tiers.length - 1; k >= 0; k--) if (index >= this.tiers[k].first) return this.tiers[k];
  }

  // The trunk stretches with each ornament until a new tier sprouts, so every single one adds height.
  groundFor(count) {
    const t = this.tierOf(count);
    return t.end + 1.4 + ((count - t.first) / t.size) * (next(t.end) - t.end);
  }

  pos(id) {
    const t = this.tierOf(id - 1), i = id - 1 - t.first;
    return { a: t.as[i], y: t.ys[i], r: tierRadius(t, t.ys[i]), t };
  }

  /** How many ornaments until the tree is at least this tall. */
  static countFor(metres) {
    const t = new Tree();
    let hi = 64;
    while (t.grow(hi), t.metres < metres) hi *= 2;
    let lo = 0;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if ((t.groundFor(mid) + 1) * UNIT_M >= metres) hi = mid; else lo = mid + 1;
    }
    return lo;
  }
}
