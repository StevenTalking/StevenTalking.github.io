// Graph search behind the hero background: BFS, Dijkstra, bidirectional
// Dijkstra, A* and greedy best-first on a random geometric graph, written so
// every frame of the animation is one real step of the algorithm.

export type Graph = {
  x: Float32Array;
  y: Float32Array;
  /** adjacency: neighbor ids and edge weights (Euclidean length) */
  nbr: number[][];
  w: number[][];
  /** id of each node's connected component */
  comp: Int32Array;
  n: number;
};

// ─── Graph construction ──────────────────────────────────────────────────────

/**
 * Mitchell's best-candidate sampling: each new point is the best of `k`
 * random candidates, i.e. the one farthest from its nearest existing point.
 * Gives an even, organic spread (blue noise) without a grid look.
 */
function bestCandidate(n: number, x0: number, y0: number, w: number, h: number, rand: () => number, k = 8) {
  const xs: number[] = [];
  const ys: number[] = [];
  for (let i = 0; i < n; i++) {
    let bx = 0;
    let by = 0;
    let bd = -1;
    for (let c = 0; c < k; c++) {
      const cx = x0 + rand() * w;
      const cy = y0 + rand() * h;
      let d = Infinity;
      for (let j = 0; j < xs.length; j++) {
        const dx = xs[j] - cx;
        const dy = ys[j] - cy;
        const dd = dx * dx + dy * dy;
        if (dd < d) d = dd;
      }
      if (d > bd) {
        bd = d;
        bx = cx;
        by = cy;
      }
    }
    xs.push(bx);
    ys.push(by);
  }
  return { xs, ys };
}

/**
 * k-nearest-neighbor graph (made undirected) over a rectangle. An edge costs its
 * Euclidean length times `costAt` at its midpoint (≥ 1, e.g. congestion), so the
 * straight-line distance stays a lower bound on any path cost.
 */
export function buildGraph(
  n: number,
  rect: { x: number; y: number; w: number; h: number },
  rand: () => number,
  k = 4,
  costAt: (x: number, y: number) => number = () => 1
): Graph {
  const raw = bestCandidate(n, rect.x, rect.y, rect.w, rect.h, rand);
  // Round to the Float32 precision the graph stores, before costing edges, so
  // A*'s straight-line estimate (computed from the stored coordinates) can
  // never exceed an edge's cost, not even by a rounding error.
  const xs = raw.xs.map(Math.fround);
  const ys = raw.ys.map(Math.fround);
  const nbr: number[][] = Array.from({ length: n }, () => []);
  const wt: number[][] = Array.from({ length: n }, () => []);
  const has = new Set<number>();
  const link = (a: number, b: number) => {
    const key = a < b ? a * n + b : b * n + a;
    if (has.has(key)) return;
    has.add(key);
    const d = Math.hypot(xs[a] - xs[b], ys[a] - ys[b]) * Math.max(1, costAt((xs[a] + xs[b]) / 2, (ys[a] + ys[b]) / 2));
    nbr[a].push(b);
    wt[a].push(d);
    nbr[b].push(a);
    wt[b].push(d);
  };
  for (let i = 0; i < n; i++) {
    // partial selection of the k closest: n is a few hundred, so O(n²) once is fine
    const best: [number, number][] = [];
    for (let j = 0; j < n; j++) {
      if (j === i) continue;
      const d = (xs[i] - xs[j]) ** 2 + (ys[i] - ys[j]) ** 2;
      if (best.length < k) {
        best.push([d, j]);
        best.sort((a, b) => a[0] - b[0]);
      } else if (d < best[k - 1][0]) {
        best[k - 1] = [d, j];
        best.sort((a, b) => a[0] - b[0]);
      }
    }
    for (const [, j] of best) link(i, j);
  }
  // connected components (BFS), so we only route between reachable nodes
  const comp = new Int32Array(n).fill(-1);
  let c = 0;
  for (let s = 0; s < n; s++) {
    if (comp[s] !== -1) continue;
    const q = [s];
    comp[s] = c;
    while (q.length) {
      const u = q.pop()!;
      for (const v of nbr[u]) if (comp[v] === -1) {
        comp[v] = c;
        q.push(v);
      }
    }
    c++;
  }
  return { x: Float32Array.from(xs), y: Float32Array.from(ys), nbr, w: wt, comp, n };
}

// ─── Binary min-heap keyed by priority ───────────────────────────────────────
// Lazy deletion: a node may be pushed again with a better priority; stale
// entries are skipped when popped. O(log n) push and pop.
export class MinHeap {
  private ids: number[] = [];
  private pri: number[] = [];

  get size() {
    return this.ids.length;
  }

  /** Smallest priority (may belong to a stale entry, which only makes it a lower bound). */
  peek(): number {
    return this.ids.length ? this.pri[0] : Infinity;
  }

  /**
   * The k smallest live entries, one per id, for display (step-through mode).
   * `skip(id)` drops entries for nodes that are already settled. O(n log n).
   */
  smallest(k: number, skip: (id: number) => boolean): { id: number; key: number }[] {
    const order = this.ids.map((_, i) => i).sort((a, b) => this.pri[a] - this.pri[b]);
    const seen = new Set<number>();
    const out: { id: number; key: number }[] = [];
    for (const i of order) {
      const id = this.ids[i];
      if (skip(id) || seen.has(id)) continue;
      seen.add(id);
      out.push({ id, key: this.pri[i] });
      if (out.length === k) break;
    }
    return out;
  }

  /** Id at the top of the heap, without removing it. */
  topId(): number {
    return this.ids[0];
  }

  push(id: number, p: number) {
    const ids = this.ids;
    const pri = this.pri;
    let i = ids.length;
    ids.push(id);
    pri.push(p);
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (pri[parent] <= p) break;
      ids[i] = ids[parent];
      pri[i] = pri[parent];
      i = parent;
    }
    ids[i] = id;
    pri[i] = p;
  }

  pop(): number {
    const ids = this.ids;
    const pri = this.pri;
    const top = ids[0];
    const lastId = ids.pop()!;
    const lastP = pri.pop()!;
    const n = ids.length;
    if (n > 0) {
      let i = 0;
      while (true) {
        const l = 2 * i + 1;
        if (l >= n) break;
        const r = l + 1;
        const c = r < n && pri[r] < pri[l] ? r : l;
        if (pri[c] >= lastP) break;
        ids[i] = ids[c];
        pri[i] = pri[c];
        i = c;
      }
      ids[i] = lastId;
      pri[i] = lastP;
    }
    return top;
  }
}

// ─── Search ──────────────────────────────────────────────────────────────────

export type Algorithm = "bfs" | "dijkstra" | "bidirectional" | "astar" | "greedy";

/** A queued node as step-through mode shows it; side 2 is the bidirectional search from the target. */
export type QueueEntry = { id: number; key: number; side?: 1 | 2 };

export type SearchState = {
  /** cost from the source, Infinity if not reached */
  g: Float64Array;
  parent: Int32Array;
  /** order in which each node was settled (-1 = not yet) */
  settledAt: Int32Array;
  settledCount: number;
  frontier: number;
  done: boolean;
  path: number[];
  cost: number;
  /** bidirectional only: 1 = settled from the source, 2 = from the target */
  side?: Int8Array;
  gB?: Float64Array;
  parentB?: Int32Array;
};

/**
 * One priority-queue search, four policies:
 * - dijkstra: key = cost so far. Optimal.
 * - astar: key = cost so far + straight-line distance to the target. Edge
 *   weights are at least their Euclidean length, so that estimate never
 *   overestimates (admissible) and obeys the triangle inequality (consistent):
 *   same optimal cost, fewer nodes settled.
 * - bfs: key = number of hops. Ignores weights, so it finds the route with the
 *   fewest links, which is not the cheapest once edges have different costs.
 * - greedy (best-first): key = straight-line distance alone. It dives at the
 *   target and settles very few nodes, but it is not optimal.
 * bfs and greedy keep the first parent they find, as the textbook versions do.
 *
 * `step()` settles one node and returns it (or -1 once finished), so the
 * caller can animate the search one real step at a time.
 */
export function createSearch(G: Graph, source: number, target: number, algo: Algorithm) {
  const n = G.n;
  const g = new Float64Array(n).fill(Infinity);
  const parent = new Int32Array(n).fill(-1);
  const settledAt = new Int32Array(n).fill(-1);
  const tx = G.x[target];
  const ty = G.y[target];
  const dist = (v: number) => Math.hypot(G.x[v] - tx, G.y[v] - ty);
  const hops = new Int32Array(n).fill(-1);
  const firstParentOnly = algo === "bfs" || algo === "greedy";
  const key = (v: number, cost: number) =>
    algo === "astar" ? cost + dist(v) : algo === "greedy" ? dist(v) : algo === "bfs" ? hops[v] : cost;
  const open = new MinHeap();
  const state: SearchState = { g, parent, settledAt, settledCount: 0, frontier: 1, done: false, path: [], cost: Infinity };

  g[source] = 0;
  hops[source] = 0;
  open.push(source, key(source, 0));

  const finish = () => {
    state.done = true;
    if (g[target] < Infinity) {
      state.cost = g[target];
      state.path = [];
      for (let v = target; v !== -1; v = parent[v]) state.path.push(v);
      state.path.reverse();
    }
  };

  const step = (): number => {
    if (state.done) return -1;
    while (open.size) {
      const u = open.pop();
      if (settledAt[u] !== -1) continue; // stale heap entry
      settledAt[u] = state.settledCount++;
      if (u === target) {
        state.frontier = open.size;
        finish();
        return u;
      }
      const nb = G.nbr[u];
      const wt = G.w[u];
      for (let i = 0; i < nb.length; i++) {
        const v = nb[i];
        if (settledAt[v] !== -1) continue;
        const cand = g[u] + wt[i];
        if (firstParentOnly ? g[v] === Infinity : cand < g[v]) {
          g[v] = cand;
          parent[v] = u;
          hops[v] = hops[u] + 1;
          open.push(v, key(v, cand));
        }
      }
      state.frontier = open.size;
      return u;
    }
    finish();
    return -1;
  };

  /** The next k nodes this search would settle, in order, with their keys. */
  const queue = (k: number): QueueEntry[] => open.smallest(k, (v) => settledAt[v] !== -1);

  return { state, step, queue };
}

/** Runs a search to completion (used for the still frame and in tests). */
export function runToEnd(G: Graph, s: number, t: number, algo: Algorithm): SearchState {
  const run = algo === "bidirectional" ? createBidirectional(G, s, t) : createSearch(G, s, t, algo);
  while (run.step() !== -1 && !run.state.done);
  return run.state;
}

/**
 * Bidirectional Dijkstra: one search grows from the source, one from the
 * target, always advancing whichever has the smaller next key. Every edge that
 * joins the two settled regions offers a candidate path cost μ; once the two
 * heap minimums add up to at least μ, no shorter path can exist, so it stops.
 * It settles roughly two half-size balls instead of one full one.
 */
export function createBidirectional(G: Graph, source: number, target: number) {
  const n = G.n;
  const g = new Float64Array(n).fill(Infinity);
  const gB = new Float64Array(n).fill(Infinity);
  const parent = new Int32Array(n).fill(-1);
  const parentB = new Int32Array(n).fill(-1);
  const settledAt = new Int32Array(n).fill(-1);
  const side = new Int8Array(n);
  const doneF = new Uint8Array(n);
  const doneB = new Uint8Array(n);
  const openF = new MinHeap();
  const openB = new MinHeap();
  const state: SearchState = {
    g, parent, settledAt, settledCount: 0, frontier: 2, done: false, path: [], cost: Infinity, side, gB, parentB,
  };
  let mu = Infinity;
  let meetF = -1;
  let meetB = -1;

  g[source] = 0;
  gB[target] = 0;
  openF.push(source, 0);
  openB.push(target, 0);

  const finish = () => {
    state.done = true;
    if (meetF === -1 && source === target) {
      state.cost = 0;
      state.path = [source];
      return;
    }
    if (meetF === -1) return;
    state.cost = mu;
    const left: number[] = [];
    for (let v = meetF; v !== -1; v = parent[v]) left.push(v);
    left.reverse();
    const right: number[] = [];
    for (let v = meetB; v !== -1; v = parentB[v]) right.push(v);
    state.path = meetF === meetB ? left.concat(right.slice(1)) : left.concat(right);
  };

  const step = (): number => {
    if (state.done) return -1;
    while (true) {
      // drop stale heap tops so the stopping test uses the true minimums
      while (openF.size && doneF[openF.topId()]) openF.pop();
      while (openB.size && doneB[openB.topId()]) openB.pop();
      if (!openF.size || !openB.size) break;
      if (openF.peek() + openB.peek() >= mu) break;
      const forward = openF.peek() <= openB.peek();
      const open = forward ? openF : openB;
      const dist = forward ? g : gB;
      const other = forward ? gB : g;
      const par = forward ? parent : parentB;
      const done = forward ? doneF : doneB;
      const u = open.pop();
      if (done[u]) continue; // stale entry
      done[u] = 1;
      if (settledAt[u] === -1) {
        settledAt[u] = state.settledCount++;
        side[u] = forward ? 1 : 2;
      }
      const nb = G.nbr[u];
      const wt = G.w[u];
      for (let i = 0; i < nb.length; i++) {
        const v = nb[i];
        const cand = dist[u] + wt[i];
        if (!done[v] && cand < dist[v]) {
          dist[v] = cand;
          par[v] = u;
          open.push(v, cand);
        }
        // an edge between the two searches: a complete source-to-target path
        if (other[v] < Infinity && dist[u] + wt[i] + other[v] < mu) {
          mu = dist[u] + wt[i] + other[v];
          if (forward) {
            meetF = u;
            meetB = v;
          } else {
            meetF = v;
            meetB = u;
          }
        }
      }
      state.frontier = openF.size + openB.size;
      return u;
    }
    finish();
    return -1;
  };

  /** Both queues merged by key; the search always advances the side with the smaller top. */
  const queue = (k: number): QueueEntry[] =>
    [
      ...openF.smallest(k, (v) => doneF[v] === 1).map((e) => ({ ...e, side: 1 as const })),
      ...openB.smallest(k, (v) => doneB[v] === 1).map((e) => ({ ...e, side: 2 as const })),
    ]
      .sort((a, b) => a.key - b.key)
      .slice(0, k);
  /** Best complete route found so far (μ); the search stops once both queue tops add up to it. */
  const best = () => mu;

  return { state, step, queue, best };
}

// ─── Roadblocks ──────────────────────────────────────────────────────────────

export type ClosedEdge = { a: number; b: number; w: number };

/** True if segment p1-p2 crosses segment p3-p4 (touching ends count). */
export function segmentsCross(
  x1: number, y1: number, x2: number, y2: number,
  x3: number, y3: number, x4: number, y4: number
): boolean {
  const d = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number) =>
    (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  const d1 = d(x3, y3, x4, y4, x1, y1);
  const d2 = d(x3, y3, x4, y4, x2, y2);
  const d3 = d(x1, y1, x2, y2, x3, y3);
  const d4 = d(x1, y1, x2, y2, x4, y4);
  return ((d1 > 0) !== (d2 > 0) || d1 === 0 || d2 === 0) && ((d3 > 0) !== (d4 > 0) || d3 === 0 || d4 === 0);
}

/** Recomputes connected components after edges change. */
export function recomputeComponents(G: Graph) {
  G.comp.fill(-1);
  let c = 0;
  for (let s = 0; s < G.n; s++) {
    if (G.comp[s] !== -1) continue;
    const q = [s];
    G.comp[s] = c;
    while (q.length) {
      const u = q.pop()!;
      for (const v of G.nbr[u]) if (G.comp[v] === -1) {
        G.comp[v] = c;
        q.push(v);
      }
    }
    c++;
  }
}

/**
 * Closes every road the stroke from (x1,y1) to (x2,y2) crosses: the edges are
 * taken out of the graph in both directions, so every search simply never
 * sees them. Returns what it removed, so it can be put back.
 */
export function closeEdgesCrossing(G: Graph, x1: number, y1: number, x2: number, y2: number): ClosedEdge[] {
  const closed: ClosedEdge[] = [];
  for (let a = 0; a < G.n; a++) {
    for (let i = G.nbr[a].length - 1; i >= 0; i--) {
      const b = G.nbr[a][i];
      if (b < a) continue; // each undirected edge once
      if (!segmentsCross(x1, y1, x2, y2, G.x[a], G.y[a], G.x[b], G.y[b])) continue;
      closed.push({ a, b, w: G.w[a][i] });
      G.nbr[a].splice(i, 1);
      G.w[a].splice(i, 1);
      const j = G.nbr[b].indexOf(a);
      if (j !== -1) {
        G.nbr[b].splice(j, 1);
        G.w[b].splice(j, 1);
      }
    }
  }
  if (closed.length) recomputeComponents(G);
  return closed;
}

/** Puts closed roads back. */
export function reopenEdges(G: Graph, edges: ClosedEdge[]) {
  for (const { a, b, w } of edges) {
    if (G.nbr[a].includes(b)) continue;
    G.nbr[a].push(b);
    G.w[a].push(w);
    G.nbr[b].push(a);
    G.w[b].push(w);
  }
  if (edges.length) recomputeComponents(G);
}
