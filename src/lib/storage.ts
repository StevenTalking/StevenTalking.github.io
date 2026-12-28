// Storage engines: the two ways databases lay data out on disk.
// A B-tree updates pages in place; an LSM-tree appends sorted runs and merges them later.
// Both count the disk pages they touch, so the demo can compare their costs honestly.
import { BloomFilter } from "./bloom";

export type IoCount = { reads: number; writes: number };

type BNode = { keys: number[]; vals: string[]; kids: BNode[] };
const leaf = (): BNode => ({ keys: [], vals: [], kids: [] });

/**
 * A B-tree of the given order (most keys a page holds). Every page touched on the way
 * down is a disk read; every page changed is a random disk write, including the ones a split creates.
 */
export class BTree {
  root: BNode = leaf();
  io: IoCount = { reads: 0, writes: 0 };
  splits = 0;
  constructor(readonly order = 4) {}

  get(key: number): string | undefined {
    let n = this.root;
    for (;;) {
      this.io.reads++;
      const i = n.keys.findIndex((k) => k >= key);
      if (i >= 0 && n.keys[i] === key) return n.vals[i];
      if (!n.kids.length) return undefined;
      n = n.kids[i < 0 ? n.keys.length : i];
    }
  }

  put(key: number, val: string) {
    const path: BNode[] = [];
    let n = this.root;
    for (;;) {
      this.io.reads++;
      path.push(n);
      const i = n.keys.findIndex((k) => k >= key);
      if (i >= 0 && n.keys[i] === key) {
        n.vals[i] = val; // overwrite in place: one page rewritten
        this.io.writes++;
        return;
      }
      if (!n.kids.length) break;
      n = n.kids[i < 0 ? n.keys.length : i];
    }
    const at = n.keys.findIndex((k) => k > key);
    const pos = at < 0 ? n.keys.length : at;
    n.keys.splice(pos, 0, key);
    n.vals.splice(pos, 0, val);
    this.io.writes++;
    // split full pages from the leaf back up to the root
    for (let d = path.length - 1; d >= 0; d--) {
      const node = path[d];
      if (node.keys.length <= this.order) break;
      const mid = Math.floor(node.keys.length / 2);
      const right: BNode = {
        keys: node.keys.splice(mid + 1),
        vals: node.vals.splice(mid + 1),
        kids: node.kids.length ? node.kids.splice(mid + 1) : [],
      };
      const upKey = node.keys.pop()!;
      const upVal = node.vals.pop()!;
      this.splits++;
      this.io.writes += 2; // the old page and the new right half
      if (d === 0) {
        this.root = { keys: [upKey], vals: [upVal], kids: [node, right] };
        this.io.writes++;
      } else {
        const parent = path[d - 1];
        const ci = parent.kids.indexOf(node);
        parent.keys.splice(ci, 0, upKey);
        parent.vals.splice(ci, 0, upVal);
        parent.kids.splice(ci + 1, 0, right);
        this.io.writes++;
      }
    }
  }

  height(): number {
    let h = 1;
    for (let n = this.root; n.kids.length; n = n.kids[0]) h++;
    return h;
  }

  /** Pages level by level, for drawing. */
  levels(): number[][][] {
    const out: number[][][] = [];
    let row = [this.root];
    while (row.length) {
      out.push(row.map((n) => [...n.keys]));
      row = row.flatMap((n) => n.kids);
    }
    return out;
  }
}

export type SSTable = { id: number; level: number; keys: number[]; vals: string[]; bloom: BloomFilter };

/**
 * A log-structured merge tree. Writes land in a sorted in-memory table; when it fills it is written to disk
 * in one sequential pass as an immutable sorted table. Reads check the newest data first, and a Bloom filter
 * per table skips tables that can't hold the key. Compaction merges tables so reads stay cheap.
 */
export class LSMTree {
  memtable = new Map<number, string>();
  tables: SSTable[] = [];
  io: IoCount = { reads: 0, writes: 0 };
  compactions = 0;
  skippedByBloom = 0;
  private nextId = 1;
  constructor(readonly memtableSize = 4, readonly level0Limit = 3, public useBloom = true) {}

  setBloom(on: boolean) {
    this.useBloom = on;
  }

  put(key: number, val: string) {
    this.memtable.set(key, val); // memory only: no disk I/O yet
    if (this.memtable.size >= this.memtableSize) this.flush();
  }

  flush() {
    if (!this.memtable.size) return;
    const keys = [...this.memtable.keys()].sort((a, b) => a - b);
    this.tables.unshift(this.makeTable(0, keys, keys.map((k) => this.memtable.get(k)!)));
    this.io.writes++; // one sequential write for the whole table
    this.memtable.clear();
    if (this.tables.filter((t) => t.level === 0).length >= this.level0Limit) this.compact();
  }

  /** Merges every table into one level-1 table; the newest value of each key wins. */
  compact() {
    if (this.tables.length < 2) return;
    const merged = new Map<number, string>();
    for (const t of [...this.tables].reverse()) t.keys.forEach((k, i) => merged.set(k, t.vals[i]));
    this.io.reads += this.tables.length;
    const keys = [...merged.keys()].sort((a, b) => a - b);
    this.tables = [this.makeTable(1, keys, keys.map((k) => merged.get(k)!))];
    this.io.writes++;
    this.compactions++;
  }

  get(key: number): string | undefined {
    if (this.memtable.has(key)) return this.memtable.get(key);
    for (const t of this.tables) {
      if (this.useBloom && !t.bloom.mightContain(String(key))) {
        this.skippedByBloom++;
        continue;
      }
      this.io.reads++;
      const i = t.keys.indexOf(key);
      if (i >= 0) return t.vals[i];
    }
    return undefined;
  }

  private makeTable(level: number, keys: number[], vals: string[]): SSTable {
    const bloom = new BloomFilter(64, 3);
    keys.forEach((k) => bloom.add(String(k)));
    return { id: this.nextId++, level, keys, vals, bloom };
  }
}
