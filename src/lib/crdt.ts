// A sequence CRDT (RGA, Roh et al. 2011) for plain text: the model behind the
// collaborative editing lab. Every character gets a unique id and remembers
// the character it was typed after; deletes leave a tombstone. Replicas can
// apply each other's operations in any order and still end up with the same
// text, with no server deciding who wins.

export type CharId = { c: number; r: string };
export type Op =
  | { kind: "ins"; id: CharId; after: string; ch: string }
  | { kind: "del"; id: string };

type Node = { id: CharId; ch: string; after: string; deleted: boolean };

export const ROOT = "root";
export const key = (id: CharId) => `${id.c}@${id.r}`;

/** Total order on ids: higher Lamport counter first, ties broken by replica name. */
export function newer(a: CharId, b: CharId): boolean {
  return a.c !== b.c ? a.c > b.c : a.r > b.r;
}

export class TextCRDT {
  private nodes = new Map<string, Node>();
  /** every character ever inserted, tombstones included, in document order */
  private seq: string[] = [];
  private clock = 0;
  /** operations that arrived before the character they refer to */
  private pending: Op[] = [];

  constructor(readonly replica: string) {}

  /** Visible text. */
  text(): string {
    let s = "";
    for (const k of this.seq) {
      const n = this.nodes.get(k)!;
      if (!n.deleted) s += n.ch;
    }
    return s;
  }

  /** Visible characters with their ids, for colouring by author. */
  chars(): { k: string; ch: string; by: string }[] {
    return this.seq.filter((k) => !this.nodes.get(k)!.deleted).map((k) => ({ k, ch: this.nodes.get(k)!.ch, by: this.nodes.get(k)!.id.r }));
  }

  private visibleKey(pos: number): string {
    // the id of the visible character at index pos-1, or ROOT for the start
    if (pos === 0) return ROOT;
    let seen = 0;
    for (const k of this.seq) {
      if (this.nodes.get(k)!.deleted) continue;
      if (++seen === pos) return k;
    }
    return this.seq.length ? this.seq[this.seq.length - 1] : ROOT;
  }

  /** Inserts `ch` so it becomes visible character number `pos`, and returns the op to broadcast. */
  insert(pos: number, ch: string): Op {
    const op: Op = { kind: "ins", id: { c: ++this.clock, r: this.replica }, after: this.visibleKey(pos), ch };
    this.apply(op);
    return op;
  }

  /** Deletes visible character number `pos`. */
  delete(pos: number): Op {
    const op: Op = { kind: "del", id: this.visibleKey(pos + 1) };
    this.apply(op);
    return op;
  }

  /**
   * Applies a local or remote op. Idempotent, and order-independent once every
   * op an op depends on has arrived (anything early waits in `pending`).
   */
  apply(op: Op): void {
    if (!this.tryApply(op)) {
      this.pending.push(op);
      return;
    }
    // an op landing may unblock ones that arrived early
    for (let again = true; again; ) {
      again = false;
      for (let i = 0; i < this.pending.length; i++) {
        if (this.tryApply(this.pending[i])) {
          this.pending.splice(i, 1);
          again = true;
          break;
        }
      }
    }
  }

  private tryApply(op: Op): boolean {
    if (op.kind === "del") {
      const n = this.nodes.get(op.id);
      if (!n) return false;
      n.deleted = true;
      return true;
    }
    const k = key(op.id);
    if (this.nodes.has(k)) return true; // already have it
    if (op.after !== ROOT && !this.nodes.has(op.after)) return false;
    this.clock = Math.max(this.clock, op.id.c);
    // RGA: start right after the reference character, then skip past any
    // newer characters already there (and, since descendants are newer than
    // their parent, their whole subtrees). Every replica stops at the same spot.
    let i = op.after === ROOT ? 0 : this.seq.indexOf(op.after) + 1;
    while (i < this.seq.length && newer(this.nodes.get(this.seq[i])!.id, op.id)) i++;
    this.seq.splice(i, 0, k);
    this.nodes.set(k, { id: op.id, ch: op.ch, after: op.after, deleted: false });
    return true;
  }

  /** Turns an edit of the visible text (old → new) into ops: delete the changed middle, insert the new one. */
  edit(next: string): Op[] {
    const prev = this.text();
    let p = 0;
    while (p < prev.length && p < next.length && prev[p] === next[p]) p++;
    let s = 0;
    while (s < prev.length - p && s < next.length - p && prev[prev.length - 1 - s] === next[next.length - 1 - s]) s++;
    const ops: Op[] = [];
    for (let i = prev.length - s - 1; i >= p; i--) ops.push(this.delete(i));
    const ins = next.slice(p, next.length - s);
    for (let i = 0; i < ins.length; i++) ops.push(this.insert(p + i, ins[i]));
    return ops;
  }
}
