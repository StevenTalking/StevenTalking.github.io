// Small, real implementations behind the hero cards. The traffic is simulated,
// but every number on a card comes out of the algorithm named on it.

/** Seeded PRNG (mulberry32) so the simulation is reproducible. */
export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ─── Token bucket rate limiter ───────────────────────────────────────────────
// O(1) per request. Tokens refill continuously at `ratePerSec`, up to `capacity`;
// a request is allowed only if a whole token is available.
export class TokenBucket {
  private tokens: number;
  private last: number;

  constructor(
    readonly capacity: number,
    readonly ratePerSec: number,
    now = 0
  ) {
    this.tokens = capacity;
    this.last = now;
  }

  private refill(now: number) {
    const elapsed = Math.max(0, now - this.last) / 1000;
    this.tokens = Math.min(this.capacity, this.tokens + elapsed * this.ratePerSec);
    this.last = now;
  }

  tryAcquire(now: number): boolean {
    this.refill(now);
    if (this.tokens >= 1) {
      this.tokens -= 1;
      return true;
    }
    return false;
  }

  available(now: number): number {
    this.refill(now);
    return this.tokens;
  }
}

// ─── LRU cache ───────────────────────────────────────────────────────────────
// O(1) get/put. A JS Map keeps insertion order, so the first key is the least
// recently used one: re-inserting on access moves a key to the back.
export class LRUCache<K, V> {
  private map = new Map<K, V>();
  hits = 0;
  misses = 0;

  constructor(readonly capacity: number) {}

  get(key: K): V | undefined {
    const value = this.map.get(key);
    if (value === undefined) {
      this.misses++;
      return undefined;
    }
    this.hits++;
    this.map.delete(key);
    this.map.set(key, value);
    return value;
  }

  /** Inserts or refreshes a key; returns the key it evicted, if any. */
  put(key: K, value: V): K | undefined {
    let evicted: K | undefined;
    if (this.map.has(key)) this.map.delete(key);
    else if (this.map.size >= this.capacity) {
      evicted = this.map.keys().next().value as K;
      this.map.delete(evicted);
    }
    this.map.set(key, value);
    return evicted;
  }

  /** Keys from most to least recently used. O(n), for display only. */
  keysByRecency(): K[] {
    return [...this.map.keys()].reverse();
  }

  resetStats() {
    this.hits = 0;
    this.misses = 0;
  }
}

/** Samples keys 0..n-1 with Zipf(s) popularity, the usual shape of cache traffic. */
export function zipfSampler(n: number, s: number, rand: () => number) {
  const cdf: number[] = [];
  let sum = 0;
  for (let i = 1; i <= n; i++) {
    sum += 1 / Math.pow(i, s);
    cdf.push(sum);
  }
  return () => {
    const target = rand() * sum;
    // binary search: O(log n) per sample
    let lo = 0;
    let hi = n - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cdf[mid] < target) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  };
}

// ─── Consistent hashing ──────────────────────────────────────────────────────
// Each node owns `vnodes` points on a 32-bit ring. A key goes to the first point
// clockwise from its hash: O(log(N·V)) lookup by binary search. Adding or
// removing a node only moves the keys next to that node's points.

/** FNV-1a, 32-bit. */
export function fnv1a(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  // final avalanche so nearby strings spread across the ring
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  return h >>> 0;
}

export class HashRing {
  private points: { hash: number; node: number }[] = [];

  constructor(nodes: number, readonly vnodes: number) {
    for (let n = 0; n < nodes; n++) {
      for (let v = 0; v < vnodes; v++) {
        this.points.push({ hash: fnv1a(`node-${n}#${v}`), node: n });
      }
    }
    this.points.sort((a, b) => a.hash - b.hash);
  }

  nodeFor(key: string): number {
    const h = fnv1a(key);
    let lo = 0;
    let hi = this.points.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.points[mid].hash < h) lo = mid + 1;
      else hi = mid;
    }
    return this.points[lo % this.points.length].node;
  }
}

/** Keys per node for `keys` random keys; also returns the max/avg load ratio. */
export function ringLoad(nodes: number, vnodes: number, keys: number) {
  const ring = new HashRing(nodes, vnodes);
  const counts = new Array<number>(nodes).fill(0);
  for (let k = 0; k < keys; k++) counts[ring.nodeFor(`key-${k}`)]++;
  const avg = keys / nodes;
  return { counts, maxOverAvg: Math.max(...counts) / avg };
}

// ─── Fixed window counter ────────────────────────────────────────────────────
// O(1) time and space: one counter per window. Cheap, but a client can send
// `limit` at the end of one window and `limit` again at the start of the next,
// so up to 2× the limit can pass in any window-length span.
export class FixedWindow {
  private windowStart = -Infinity;
  private count = 0;

  constructor(readonly limit: number, readonly windowMs: number) {}

  tryAcquire(now: number): boolean {
    const start = Math.floor(now / this.windowMs) * this.windowMs;
    if (start !== this.windowStart) {
      this.windowStart = start;
      this.count = 0;
    }
    if (this.count < this.limit) {
      this.count++;
      return true;
    }
    return false;
  }

  used(now: number): number {
    return Math.floor(now / this.windowMs) * this.windowMs === this.windowStart ? this.count : 0;
  }
}

// ─── Sliding window log ──────────────────────────────────────────────────────
// Exact: keeps the timestamp of every accepted request in the last window.
// Amortized O(1) per request (each timestamp is pushed and popped once) but
// O(limit) memory per client, which is the price of exactness.
export class SlidingWindowLog {
  private log: number[] = [];
  private head = 0; // index of the oldest live entry (a queue without shift())

  constructor(readonly limit: number, readonly windowMs: number) {}

  private evict(now: number) {
    while (this.head < this.log.length && this.log[this.head] <= now - this.windowMs) this.head++;
    if (this.head > 64 && this.head * 2 > this.log.length) {
      this.log = this.log.slice(this.head);
      this.head = 0;
    }
  }

  tryAcquire(now: number): boolean {
    this.evict(now);
    if (this.log.length - this.head < this.limit) {
      this.log.push(now);
      return true;
    }
    return false;
  }

  used(now: number): number {
    this.evict(now);
    return this.log.length - this.head;
  }
}

// ─── Ring helpers for the interactive demo ───────────────────────────────────
export type RingPoint = { hash: number; node: string };

/** Sorted ring points for named servers, each with `vnodes` virtual nodes. O(N·V log(N·V)). */
export function buildRing(nodes: string[], vnodes: number): RingPoint[] {
  const points: RingPoint[] = [];
  for (const node of nodes) {
    for (let v = 0; v < vnodes; v++) points.push({ hash: fnv1a(`${node}#${v}`), node });
  }
  return points.sort((a, b) => a.hash - b.hash);
}

/** Owner of a hash: first point clockwise, wrapping at the top. O(log(N·V)). */
export function ringOwner(points: RingPoint[], hash: number): string {
  let lo = 0;
  let hi = points.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (points[mid].hash < hash) lo = mid + 1;
    else hi = mid;
  }
  return points[lo % points.length].node;
}

/** The naive alternative: hash mod N. Changing N reshuffles almost everything. */
export function moduloOwner(nodes: string[], hash: number): string {
  return nodes[hash % nodes.length];
}

// ─── Load balancing ──────────────────────────────────────────────────────────
// Four ways to pick a server for the next request. `load[i]` is how many
// requests server i has in flight (queued or being served).

/** Uniformly random server. O(1), no shared state, blind to load. */
export function pickRandom(load: number[], rand: () => number): number {
  return Math.floor(rand() * load.length);
}

/** Servers in turn. O(1) with one shared counter; still blind to load. */
export function makeRoundRobin() {
  let next = 0;
  return (load: number[]): number => {
    const i = next % load.length;
    next = i + 1;
    return i;
  };
}

/** Fewest requests in flight. O(N) per pick, and it needs every server's current load. */
export function pickLeastConnections(load: number[]): number {
  let best = 0;
  for (let i = 1; i < load.length; i++) if (load[i] < load[best]) best = i;
  return best;
}

/**
 * Power of two choices: sample two different servers at random and take the
 * less loaded one. O(1) and it only looks at two servers, yet the busiest
 * server's excess load falls from Θ(log n / log log n) to Θ(log log n).
 */
export function pickTwoChoices(load: number[], rand: () => number): number {
  const a = Math.floor(rand() * load.length);
  let b = Math.floor(rand() * (load.length - 1));
  if (b >= a) b++; // a second, different server
  return load[b] < load[a] ? b : a;
}

type Job = { arrival: number; work: number };

/**
 * A pool of FIFO servers. Server i completes `speeds[i]` units of work per
 * second; `advance` runs the clock forward and returns the latency (finish
 * minus arrival) of every request that completed.
 */
export class ServerPool {
  private queues: Job[][];
  private heads: number[];

  constructor(readonly speeds: number[]) {
    this.queues = speeds.map(() => []);
    this.heads = speeds.map(() => 0);
  }

  inFlight(): number[] {
    return this.queues.map((q, i) => q.length - this.heads[i]);
  }

  enqueue(server: number, job: Job) {
    this.queues[server].push({ ...job });
  }

  advance(from: number, to: number): number[] {
    const done: number[] = [];
    this.queues.forEach((q, i) => {
      let t = from;
      while (this.heads[i] < q.length && t < to) {
        const job = q[this.heads[i]];
        const start = Math.max(t, job.arrival);
        if (start >= to) break;
        const finish = start + job.work / this.speeds[i];
        if (finish > to) {
          job.work -= (to - start) * this.speeds[i]; // partly served
          break;
        }
        done.push(finish - job.arrival);
        this.heads[i]++;
        t = finish;
      }
      if (this.heads[i] > 256 && this.heads[i] * 2 > q.length) {
        this.queues[i] = q.slice(this.heads[i]);
        this.heads[i] = 0;
      }
    });
    return done;
  }
}
