// The Raft and Bloom filter labs, and the hero's roadblocks.
import test from "node:test";
import assert from "node:assert/strict";
import { RaftCluster } from "../src/lib/raft";
import { BloomFilter, bloomFalsePositiveRate, bloomBestK } from "../src/lib/bloom";
import { mulberry32 } from "../src/lib/simulations";
import { buildGraph, closeEdgesCrossing, reopenEdges, runToEnd, segmentsCross } from "../src/lib/pathfinding";

function leaderAfter(c: RaftCluster, seconds: number) {
  for (let s = 0; s < seconds * 10; s++) {
    c.advance(0.1);
    if (c.leader()) return c.leader();
  }
  return null;
}

test("raft: five servers elect exactly one leader", () => {
  for (let seed = 1; seed <= 20; seed++) {
    const c = new RaftCluster(5, mulberry32(seed));
    assert.ok(leaderAfter(c, 15), `seed ${seed}: no leader`);
    c.advance(20);
    for (const [term, ids] of c.leadersByTerm) assert.equal(ids.size, 1, `seed ${seed}: two leaders in term ${term}`);
  }
});

test("raft: when the leader stops, the others elect a new one in a later term", () => {
  for (let seed = 1; seed <= 20; seed++) {
    const c = new RaftCluster(5, mulberry32(seed));
    const first = leaderAfter(c, 15)!;
    const term = first.term;
    c.stop(first.id);
    c.advance(0.01);
    const next = leaderAfter(c, 20);
    assert.ok(next && next.id !== first.id && next.term > term, `seed ${seed}: no new leader`);
  }
});

test("raft: writes commit on a majority, and committed entries survive leader changes", () => {
  const c = new RaftCluster(5, mulberry32(7));
  const l1 = leaderAfter(c, 15)!;
  for (const cmd of ["x=1", "y=2", "x=3"]) c.write(cmd);
  c.advance(3);
  assert.equal(l1.commit, 3);
  const committed = l1.log.slice(0, l1.commit).map((e) => e.cmd);
  c.stop(l1.id);
  const l2 = leaderAfter(c, 20)!;
  c.write("z=4");
  c.advance(3);
  assert.deepEqual(l2.log.slice(0, 3).map((e) => e.cmd), committed);
  assert.equal(l2.commit, 4);
  // every live server ends with the same committed log
  for (const n of c.nodes.filter((n) => n.alive)) assert.deepEqual(n.log.slice(0, n.commit).map((e) => e.cmd), ["x=1", "y=2", "x=3", "z=4"].slice(0, n.commit));
});

test("raft: with three of five servers down, nothing can commit", () => {
  const c = new RaftCluster(5, mulberry32(3));
  const l = leaderAfter(c, 15)!;
  const others = c.nodes.filter((n) => n.id !== l.id).slice(0, 3);
  others.forEach((n) => c.stop(n.id));
  c.write("lost?");
  c.advance(10);
  assert.equal(c.nodes[l.id].commit, 0);
});

test("bloom: never a false negative", () => {
  const f = new BloomFilter(256, 4);
  const words = Array.from({ length: 40 }, (_, i) => `word-${i}`);
  words.forEach((w) => f.add(w));
  for (const w of words) assert.ok(f.mightContain(w));
});

test("bloom: measured false positives match (1 - e^(-kn/m))^k", () => {
  const m = 1024;
  const n = 120;
  const k = bloomBestK(m, n);
  const f = new BloomFilter(m, k);
  for (let i = 0; i < n; i++) f.add(`in-${i}`);
  let fp = 0;
  const trials = 20000;
  for (let i = 0; i < trials; i++) if (f.mightContain(`out-${i}`)) fp++;
  const expected = bloomFalsePositiveRate(m, n, k);
  assert.ok(Math.abs(fp / trials - expected) < 0.02, `measured ${fp / trials}, expected ${expected}`);
});

test("roadblocks: segments that cross are found, ones that miss are not", () => {
  assert.ok(segmentsCross(0, 0, 10, 10, 0, 10, 10, 0));
  assert.ok(!segmentsCross(0, 0, 1, 1, 5, 5, 6, 7));
});

test("roadblocks: closed roads disappear from every search, and reopen cleanly", () => {
  const G = buildGraph(150, { x: 0, y: 0, w: 1000, h: 600 }, mulberry32(5));
  const before = runToEnd(G, 0, 1, "dijkstra");
  // cut straight through the middle of the best route
  const mid = before.path[Math.floor(before.path.length / 2)];
  const next = before.path[Math.floor(before.path.length / 2) + 1];
  const mx = (G.x[mid] + G.x[next]) / 2;
  const my = (G.y[mid] + G.y[next]) / 2;
  const closed = closeEdgesCrossing(G, mx - 6, my - 6, mx + 6, my + 6);
  assert.ok(closed.length >= 1);
  for (const { a, b } of closed) {
    assert.ok(!G.nbr[a].includes(b) && !G.nbr[b].includes(a));
  }
  const after = runToEnd(G, 0, 1, "dijkstra");
  if (G.comp[0] === G.comp[1]) assert.ok(after.cost >= before.cost);
  reopenEdges(G, closed);
  assert.equal(runToEnd(G, 0, 1, "dijkstra").cost, before.cost);
});
