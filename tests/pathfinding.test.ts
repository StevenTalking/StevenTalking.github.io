// The hero's five searches, checked against a slow but obviously correct reference.
import test from "node:test";
import assert from "node:assert/strict";
import { MinHeap, buildGraph, createBidirectional, createSearch, runToEnd, type Algorithm, type Graph } from "../src/lib/pathfinding";
import { mulberry32 } from "../src/lib/simulations";

const rect = { x: 0, y: 72, w: 1440, h: 830 };
const blobs = [
  [300, 300, 150, 1.5],
  [800, 500, 200, 1.2],
  [1100, 200, 160, 1.8],
];
const congestion = (x: number, y: number) => {
  let s = 0;
  for (const [bx, by, r, k] of blobs) s += k * Math.exp(-((x - bx) ** 2 + (y - by) ** 2) / (r * r));
  return 1 + Math.min(2, s);
};

function graph(seed: number): Graph {
  return buildGraph(420, rect, mulberry32(seed), 4, congestion);
}

/** Bellman-Ford: O(V·E), no heap, no cleverness. */
function referenceCost(G: Graph, s: number, t: number) {
  const d = new Array(G.n).fill(Infinity);
  d[s] = 0;
  for (let round = 0; round < G.n; round++) {
    let changed = false;
    for (let u = 0; u < G.n; u++)
      if (d[u] < Infinity)
        G.nbr[u].forEach((v, i) => {
          if (d[u] + G.w[u][i] < d[v] - 1e-12) {
            d[v] = d[u] + G.w[u][i];
            changed = true;
          }
        });
    if (!changed) break;
  }
  return d[t];
}

function fewestHops(G: Graph, s: number, t: number) {
  const d = new Array(G.n).fill(-1);
  d[s] = 0;
  const q = [s];
  for (let i = 0; i < q.length; i++)
    for (const v of G.nbr[q[i]])
      if (d[v] < 0) {
        d[v] = d[q[i]] + 1;
        q.push(v);
      }
  return d[t];
}

function pathCost(G: Graph, path: number[]) {
  let c = 0;
  for (let i = 1; i < path.length; i++) {
    const j = G.nbr[path[i - 1]].indexOf(path[i]);
    assert.ok(j >= 0, `path uses a missing edge ${path[i - 1]}-${path[i]}`);
    c += G.w[path[i - 1]][j];
  }
  return c;
}

function routes(G: Graph, rand: () => number, count: number) {
  const out: [number, number][] = [];
  while (out.length < count) {
    const s = Math.floor(rand() * G.n);
    const t = Math.floor(rand() * G.n);
    if (s !== t && G.comp[s] === G.comp[t]) out.push([s, t]);
  }
  return out;
}

const ALL: Algorithm[] = ["bfs", "dijkstra", "bidirectional", "astar", "greedy"];

test("every edge costs at least its straight-line length, so A*'s estimate never overshoots", () => {
  const G = graph(1);
  for (let u = 0; u < G.n; u++)
    G.nbr[u].forEach((v, i) => assert.ok(G.w[u][i] >= Math.hypot(G.x[u] - G.x[v], G.y[u] - G.y[v]) - 1e-9));
});

test("Dijkstra, bidirectional Dijkstra and A* all find the optimal route", () => {
  for (const seed of [1, 2, 3]) {
    const G = graph(seed);
    for (const [s, t] of routes(G, mulberry32(seed * 7), 15)) {
      const best = referenceCost(G, s, t);
      for (const a of ["dijkstra", "bidirectional", "astar"] as const) {
        const r = runToEnd(G, s, t, a);
        assert.ok(Math.abs(r.cost - best) < 1e-6, `${a} cost ${r.cost} vs optimal ${best}`);
        assert.equal(r.path[0], s);
        assert.equal(r.path.at(-1), t);
        assert.ok(Math.abs(pathCost(G, r.path) - r.cost) < 1e-6, `${a} reports the cost of the path it returns`);
      }
    }
  }
});

test("BFS finds the fewest hops; BFS and greedy never beat the optimal cost", () => {
  const G = graph(4);
  for (const [s, t] of routes(G, mulberry32(5), 25)) {
    const best = referenceCost(G, s, t);
    const bfs = runToEnd(G, s, t, "bfs");
    assert.equal(bfs.path.length - 1, fewestHops(G, s, t));
    for (const a of ["bfs", "greedy"] as const) {
      const r = runToEnd(G, s, t, a);
      assert.ok(r.cost >= best - 1e-6);
      assert.ok(Math.abs(pathCost(G, r.path) - r.cost) < 1e-6);
    }
  }
});

test("A* settles no more nodes than Dijkstra on any route", () => {
  const G = graph(6);
  for (const [s, t] of routes(G, mulberry32(8), 25))
    assert.ok(runToEnd(G, s, t, "astar").settledCount <= runToEnd(G, s, t, "dijkstra").settledCount);
});

test("step() settles one node at a time, in the order the queue shows", () => {
  const G = graph(9);
  const [[s, t]] = routes(G, mulberry32(10), 1);
  for (const a of ALL) {
    const run = a === "bidirectional" ? createBidirectional(G, s, t) : createSearch(G, s, t, a);
    let steps = 0;
    while (!run.state.done) {
      const next = run.queue(1)[0];
      const u = run.step();
      if (u === -1) break;
      if (a !== "bidirectional") assert.equal(u, next.id, `${a} settled the queue's first node`);
      steps++;
      assert.equal(run.state.settledCount, steps);
    }
  }
});

test("MinHeap pops in priority order and lists its smallest live entries", () => {
  const h = new MinHeap();
  const rand = mulberry32(3);
  const keys: number[] = [];
  for (let i = 0; i < 300; i++) {
    const k = Math.floor(rand() * 1000);
    keys.push(k);
    h.push(i, k);
  }
  assert.deepEqual(
    h.smallest(5, () => false).map((e) => e.key),
    [...keys].sort((a, b) => a - b).slice(0, 5)
  );
  const popped: number[] = [];
  while (h.size) popped.push(keys[h.pop()]);
  assert.deepEqual(popped, [...keys].sort((a, b) => a - b));
});
