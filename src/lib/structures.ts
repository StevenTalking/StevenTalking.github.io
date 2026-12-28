// Three classic data structures and algorithms, each recording what it did so the demo can replay it.

/** A binary min-heap in an array: the parent of slot i is slot (i-1)>>1. Records every swap. */
export class BinaryHeap {
  items: number[] = [];
  swaps: [number, number][] = [];

  push(x: number) {
    this.swaps = [];
    this.items.push(x);
    let i = this.items.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.items[p] <= this.items[i]) break;
      this.swap(i, p);
      i = p;
    }
  }

  /** Removes the smallest item: the last item moves to the top and sinks to its place. */
  pop(): number | undefined {
    this.swaps = [];
    if (!this.items.length) return undefined;
    const top = this.items[0];
    const last = this.items.pop()!;
    if (this.items.length) {
      this.items[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < this.items.length && this.items[l] < this.items[m]) m = l;
        if (r < this.items.length && this.items[r] < this.items[m]) m = r;
        if (m === i) break;
        this.swap(i, m);
        i = m;
      }
    }
    return top;
  }

  private swap(a: number, b: number) {
    [this.items[a], this.items[b]] = [this.items[b], this.items[a]];
    this.swaps.push([a, b]);
  }
}

type TrieNode = { kids: Map<string, TrieNode>; end: boolean };

/** A prefix tree: words that share a beginning share nodes, so autocomplete walks one path. */
export class Trie {
  root: TrieNode = { kids: new Map(), end: false };
  nodes = 1;

  insert(word: string) {
    let n = this.root;
    for (const ch of word) {
      if (!n.kids.has(ch)) {
        n.kids.set(ch, { kids: new Map(), end: false });
        this.nodes++;
      }
      n = n.kids.get(ch)!;
    }
    n.end = true;
  }

  /** Every word starting with the prefix, and how many nodes the walk visited. */
  complete(prefix: string, limit = 8): { words: string[]; visited: number } {
    let n: TrieNode | undefined = this.root;
    let visited = 1;
    for (const ch of prefix) {
      n = n.kids.get(ch);
      if (!n) return { words: [], visited };
      visited++;
    }
    const words: string[] = [];
    const walk = (node: TrieNode, acc: string) => {
      if (words.length >= limit) return;
      if (node.end) words.push(acc);
      for (const [ch, kid] of [...node.kids].sort(([a], [b]) => a.localeCompare(b))) walk(kid, acc + ch);
    };
    walk(n, prefix);
    return { words, visited };
  }
}

export type EditStep = { op: "keep" | "swap" | "insert" | "delete"; a?: string; b?: string };

/**
 * Edit distance by dynamic programming: cell [i][j] is the fewest single-letter edits that turn
 * the first i letters of a into the first j letters of b. Each cell needs only three neighbours.
 */
export function editDistance(a: string, b: string): { table: number[][]; steps: EditStep[]; path: [number, number][] } {
  const t = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      t[i][j] = a[i - 1] === b[j - 1] ? t[i - 1][j - 1] : 1 + Math.min(t[i - 1][j - 1], t[i - 1][j], t[i][j - 1]);
  // walk back from the corner to recover one cheapest set of edits
  const steps: EditStep[] = [];
  const path: [number, number][] = [[a.length, b.length]];
  let i = a.length;
  let j = b.length;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && a[i - 1] === b[j - 1] && t[i][j] === t[i - 1][j - 1]) {
      steps.unshift({ op: "keep", a: a[i - 1] });
      i--; j--;
    } else if (i > 0 && j > 0 && t[i][j] === t[i - 1][j - 1] + 1) {
      steps.unshift({ op: "swap", a: a[i - 1], b: b[j - 1] });
      i--; j--;
    } else if (i > 0 && t[i][j] === t[i - 1][j] + 1) {
      steps.unshift({ op: "delete", a: a[i - 1] });
      i--;
    } else {
      steps.unshift({ op: "insert", b: b[j - 1] });
      j--;
    }
    path.unshift([i, j]);
  }
  return { table: t, steps, path };
}
