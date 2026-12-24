import test from "node:test";
import assert from "node:assert/strict";
import { Tree, UNIT_M, makeTier, tierRadius } from "../src/engine/tree.js";
import { SHAPES, pack, unpack } from "../src/engine/shapes.js";

test("Tree grows monotonically and calculates deterministic positions", () => {
  const t1 = new Tree();
  const t2 = new Tree();
  t1.grow(40);
  t2.grow(40);

  assert.equal(t1.count, 40);
  assert.ok(t1.metres > 1.0, "Tree with 40 ornaments should be taller than 1 metre");
  assert.equal(t1.metres, t2.metres);

  const p1 = t1.pos(17);
  const p2 = t2.pos(17);
  assert.equal(p1.a, p2.a);
  assert.equal(p1.y, p2.y);
  assert.equal(p1.r, p2.r);

  const before = t1.metres;
  t1.grow(41);
  assert.ok(t1.metres > before, "Every added ornament should increase tree height");
});

test("Tree.countFor returns the minimum ornaments needed for milestone height", () => {
  const busCount = Tree.countFor(4.4);
  const t = new Tree();
  t.grow(busCount);
  assert.ok(t.metres >= 4.4, `Expected >= 4.4m, got ${t.metres}`);
  t.grow(Math.max(0, busCount - 1));
  assert.ok(t.metres < 4.4, `Expected < 4.4m for one fewer ornament, got ${t.metres}`);
});

test("makeTier and tierRadius interpolate linearly along bough cone", () => {
  const tier = makeTier(0, 10);
  assert.equal(tierRadius(tier, 0), tier.r0);
  assert.ok(Math.abs(tierRadius(tier, 10) - tier.r1) < 1e-12);
  assert.ok(tier.r1 > tier.r0);
  assert.equal(UNIT_M, 0.2);
});

test("shapes.pack and shapes.unpack round-trip all 12 ornament shapes", () => {
  assert.equal(SHAPES.length, 12);
  for (let s = 0; s < SHAPES.length; s++) {
    const sample = { s, c: s % 10, k: [[1, 10, 80, 80, 120, 120]] };
    const packed = pack(sample);
    if (s < 7) {
      assert.equal(packed.s, s);
    } else {
      assert.equal(packed.s, 0);
      assert.equal(packed.k[0][5], s);
    }
    const unpacked = unpack(packed);
    assert.deepEqual(unpacked, sample);
  }
});
