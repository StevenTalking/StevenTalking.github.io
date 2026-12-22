// The LRU cache and consistent hashing demos.
import test from "node:test";
import assert from "node:assert/strict";
import { LRUCache, buildRing, fnv1a, moduloOwner, mulberry32, ringOwner, zipfSampler } from "../src/lib/simulations";

test("LRU evicts the least recently used key, and a get refreshes a key", () => {
  const c = new LRUCache<string, number>(3);
  c.put("a", 1);
  c.put("b", 2);
  c.put("c", 3);
  assert.equal(c.get("a"), 1); // a is now the most recent
  assert.equal(c.put("d", 4), "b"); // so b goes
  assert.deepEqual(c.keysByRecency(), ["d", "a", "c"]);
});

test("a scan over one key more than the cache holds never hits", () => {
  const cap = 8;
  const c = new LRUCache<number, true>(cap);
  for (let i = 0; i < 1000; i++) {
    const k = i % (cap + 1);
    if (c.get(k) === undefined) c.put(k, true);
  }
  assert.equal(c.hits, 0);
});

test("Zipf traffic is skewed toward the first keys and stays in range", () => {
  const next = zipfSampler(24, 1.1, mulberry32(2));
  const counts = new Array(24).fill(0);
  for (let i = 0; i < 20000; i++) counts[next()]++;
  assert.equal(counts.reduce((a, b) => a + b), 20000);
  assert.ok(counts[0] > counts[5] && counts[5] > counts[20]);
});

test("FNV-1a is deterministic and 32-bit", () => {
  assert.equal(fnv1a("key-42"), fnv1a("key-42"));
  for (const k of ["", "a", "key-1", "node-7#63"]) {
    const h = fnv1a(k);
    assert.ok(Number.isInteger(h) && h >= 0 && h < 2 ** 32);
  }
});

test("adding a server moves about 1/N of keys on the ring, and most of them with mod N", () => {
  const keys = Array.from({ length: 10000 }, (_, i) => fnv1a(`key-${i}`));
  const before = ["A", "B", "C", "D"];
  const after = [...before, "E"];
  const r1 = buildRing(before, 64);
  const r2 = buildRing(after, 64);
  let ringMoved = 0;
  let modMoved = 0;
  for (const h of keys) {
    const o1 = ringOwner(r1, h);
    const o2 = ringOwner(r2, h);
    if (o1 !== o2) {
      ringMoved++;
      assert.equal(o2, "E", "keys only ever move to the new server");
    }
    if (moduloOwner(before, h) !== moduloOwner(after, h)) modMoved++;
  }
  assert.ok(ringMoved / keys.length > 0.12 && ringMoved / keys.length < 0.3, `ring moved ${ringMoved}`);
  assert.ok(modMoved / keys.length > 0.6, `mod N moved ${modMoved}`);
});
