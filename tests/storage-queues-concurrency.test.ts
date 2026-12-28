// The five Lab engines added together: storage, quorums, queues, concurrency, classic structures.
import test from "node:test";
import assert from "node:assert/strict";
import { BTree, LSMTree } from "../src/lib/storage";
import { QuorumStore } from "../src/lib/quorum";
import { MessageQueue, type QueueConfig } from "../src/lib/queue";
import { Scheduler } from "../src/lib/concurrency";
import { BinaryHeap, Trie, editDistance } from "../src/lib/structures";
import { mulberry32 } from "../src/lib/simulations";

test("B-tree and LSM-tree both return the newest value for every key", () => {
  const b = new BTree(4);
  const l = new LSMTree(4, 3);
  const truth = new Map<number, string>();
  const rand = mulberry32(3);
  for (let i = 0; i < 300; i++) {
    const k = Math.floor(rand() * 80);
    const v = `v${i}`;
    b.put(k, v);
    l.put(k, v);
    truth.set(k, v);
  }
  for (let k = 0; k < 90; k++) {
    assert.equal(b.get(k), truth.get(k), `btree key ${k}`);
    assert.equal(l.get(k), truth.get(k), `lsm key ${k}`);
  }
  // every B-tree page stays within its order, and the tree stays shallow
  const pages = b.levels().flat();
  assert.ok(pages.every((p) => p.length <= 4));
  assert.ok(b.height() <= 4, `height ${b.height()}`);
});

test("LSM writes touch the disk far less than B-tree writes, and Bloom filters cut read cost", () => {
  const b = new BTree(4);
  const l = new LSMTree(4, 3);
  for (let i = 0; i < 200; i++) {
    b.put(i, "x");
    l.put(i, "x");
  }
  assert.ok(l.io.writes * 3 < b.io.writes, `lsm ${l.io.writes} vs btree ${b.io.writes}`);
  const noBloom = new LSMTree(4, 99, false);
  const bloom = new LSMTree(4, 99, true);
  for (let i = 0; i < 40; i++) {
    noBloom.put(i, "x");
    bloom.put(i, "x");
  }
  for (let i = 0; i < 40; i++) {
    noBloom.get(i);
    bloom.get(i);
  }
  assert.ok(bloom.io.reads < noBloom.io.reads / 2, `bloom ${bloom.io.reads} vs none ${noBloom.io.reads}`);
});

test("quorums: R + W > N never reads stale data; R + W <= N can", () => {
  const strong = new QuorumStore(5, 3, 3, 1, false);
  const weak = new QuorumStore(5, 1, 1, 1, false);
  let stale = 0;
  for (let i = 0; i < 200; i++) {
    strong.write(`s${i}`);
    assert.equal(strong.read().stale, false);
    weak.write(`w${i}`);
    if (weak.read().stale) stale++;
  }
  assert.ok(stale > 20, `weak quorum read stale ${stale} times`);
});

test("quorums: writes fail once fewer than W replicas are up", () => {
  const q = new QuorumStore(5, 2, 4);
  q.setUp(0, false);
  assert.equal(q.write("a").ok, true);
  q.setUp(1, false);
  const w = q.write("b");
  assert.equal(w.ok, false);
  assert.equal(q.read().ok, true); // reads still work with 3 up and R = 2
});

const base: QueueConfig = { produceRate: 20, consumers: 2, serviceRate: 8, capacity: 30, failRate: 0, poisonRate: 0, maxRetries: 3, backpressure: false };

test("queue: keeps up below capacity, drops or throttles above it", () => {
  const ok = new MessageQueue();
  for (let t = 0; t < 2000; t++) ok.step({ ...base, produceRate: 10 }, 0.01);
  assert.equal(ok.totals.dropped, 0);
  assert.ok(ok.queue.length < 5);
  const drop = new MessageQueue();
  const bp = new MessageQueue();
  for (let t = 0; t < 2000; t++) {
    drop.step(base, 0.01);
    bp.step({ ...base, backpressure: true }, 0.01);
  }
  assert.ok(drop.totals.dropped > 50);
  assert.equal(bp.totals.dropped, 0);
  assert.ok(bp.totals.throttled > 50);
  assert.ok(bp.queue.length <= base.capacity);
});

test("queue: poison messages end in the dead-letter queue after their retries; passing failures recover", () => {
  const q = new MessageQueue(5);
  const cfg = { ...base, produceRate: 6, failRate: 0.3, poisonRate: 0.1 };
  for (let t = 0; t < 3000; t++) q.step(cfg, 0.01);
  assert.ok(q.totals.dead > 0);
  assert.ok(q.dlq.every((m) => m.attempts === cfg.maxRetries + 1), "every dead message used all its retries");
  // a passing failure has to fail 4 times in a row (0.3^4, under 1%) to be parked, so nearly all are poison
  assert.ok(q.dlq.filter((m) => m.poison).length >= q.dlq.length * 0.8);
  assert.ok(q.totals.retried > q.totals.dead);
  assert.deepEqual([1, 2, 3].map(MessageQueue.backoff), [0.25, 0.5, 1]);
});

test("concurrency: unlocked updates can be lost, locked ones never are", () => {
  let lost = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const race = new Scheduler("race", seed);
    race.run();
    if (race.vars.balance !== 120) lost++;
    const locked = new Scheduler("locked", seed);
    assert.equal(locked.run(), "done");
    assert.equal(locked.vars.balance, 120);
  }
  assert.ok(lost > 10, `lost updates in ${lost} of 60 runs`);
});

test("concurrency: opposite lock order can deadlock; the same order never does", () => {
  let deadlocks = 0;
  for (let seed = 1; seed <= 60; seed++) {
    if (new Scheduler("deadlock", seed).run() === "deadlock") deadlocks++;
    const fixed = new Scheduler("ordered", seed);
    assert.equal(fixed.run(), "done");
    assert.deepEqual(fixed.vars, { alice: 90, bob: 110 });
  }
  assert.ok(deadlocks > 5, `deadlocked in ${deadlocks} of 60 runs`);
  assert.deepEqual(new Scheduler("deadlock").expected(), { alice: 90, bob: 110 });
});

test("heap pops in sorted order; trie completes prefixes; edit distance matches known answers", () => {
  const h = new BinaryHeap();
  const rand = mulberry32(9);
  const xs = Array.from({ length: 50 }, () => Math.floor(rand() * 100));
  xs.forEach((x) => h.push(x));
  const out: number[] = [];
  for (let x = h.pop(); x !== undefined; x = h.pop()) out.push(x);
  assert.deepEqual(out, [...xs].sort((a, b) => a - b));

  const t = new Trie();
  ["cache", "cascade", "cast", "queue", "quorum"].forEach((w) => t.insert(w));
  assert.deepEqual(t.complete("cas").words, ["cascade", "cast"]);
  assert.deepEqual(t.complete("zz").words, []);

  assert.equal(editDistance("kitten", "sitting").table[6][7], 3);
  assert.equal(editDistance("", "abc").table[0][3], 3);
  const r = editDistance("flaw", "lawn");
  assert.equal(r.table[4][4], 2);
  assert.equal(r.steps.filter((s) => s.op !== "keep").length, 2);
});
