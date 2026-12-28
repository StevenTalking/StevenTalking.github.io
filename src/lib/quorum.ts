// Replication with quorums: N copies of each value, a write waits for W of them, a read asks R.
// When R + W > N every read set overlaps the last write set, so reads never go stale.
import { mulberry32 } from "./simulations";

export type Replica = { id: number; up: boolean; value: string; version: number };
export type QuorumResult = {
  ok: boolean;
  reason?: string;
  acked: number[];
  value?: string;
  version?: number;
  stale?: boolean;
  repaired?: number[];
};

export class QuorumStore {
  replicas: Replica[];
  latest = 0; // version of the newest write that reached W replicas
  private rand: () => number;
  constructor(readonly n = 5, public r = 3, public w = 3, seed = 7, public readRepair = true) {
    this.replicas = Array.from({ length: n }, (_, id) => ({ id, up: true, value: "v0", version: 0 }));
    this.rand = mulberry32(seed);
  }

  up() {
    return this.replicas.filter((x) => x.up);
  }

  /** Sends the write to every live replica and succeeds once W confirm it. */
  write(value: string): QuorumResult {
    const live = this.up();
    if (live.length < this.w) return { ok: false, reason: `only ${live.length} of ${this.n} replicas up, need ${this.w}`, acked: [] };
    const version = this.latest + 1;
    // the network reaches a random W-or-more of the live replicas before the client hears back
    const reached = this.pick(live, this.w + Math.floor(this.rand() * (live.length - this.w + 1)));
    for (const x of reached) Object.assign(x, { value, version });
    this.latest = version;
    return { ok: true, acked: reached.map((x) => x.id), value, version };
  }

  /** Asks R live replicas and returns the newest version among them. */
  read(): QuorumResult {
    const live = this.up();
    if (live.length < this.r) return { ok: false, reason: `only ${live.length} of ${this.n} replicas up, need ${this.r}`, acked: [] };
    const asked = this.pick(live, this.r);
    const best = asked.reduce((a, b) => (b.version > a.version ? b : a));
    const repaired: number[] = [];
    if (this.readRepair) {
      for (const x of asked) {
        if (x.version < best.version) {
          Object.assign(x, { value: best.value, version: best.version });
          repaired.push(x.id);
        }
      }
    }
    return { ok: true, acked: asked.map((x) => x.id), value: best.value, version: best.version, stale: best.version < this.latest, repaired };
  }

  setQuorum(r: number, w: number) {
    this.r = r;
    this.w = w;
  }

  setUp(id: number, up: boolean) {
    this.replicas[id].up = up;
  }

  strong() {
    return this.r + this.w > this.n;
  }

  private pick(from: Replica[], k: number) {
    const a = [...from];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(this.rand() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a.slice(0, k);
  }
}
