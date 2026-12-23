// Bloom filter (Burton Bloom, 1970): a bit array that answers "definitely not
// in the set" or "probably in the set" in O(k) time and a few bits per item.
// The model behind the Bloom filter lab.

/** FNV-1a with a seed, so one function gives two independent hashes. */
export function hash32(str: string, seed: number): number {
  let h = (0x811c9dc5 ^ seed) >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

/**
 * m bits and k hash functions. Each item sets k bits; a lookup checks those k.
 * Any bit still 0 means the item was never added. All k bits set means it
 * probably was, or that other items happened to set the same bits: a false
 * positive. The k positions come from two hashes (Kirsch and Mitzenmacher's
 * double hashing), which performs like k independent ones.
 */
export class BloomFilter {
  readonly bits: Uint8Array;
  count = 0;

  constructor(readonly m: number, public k: number) {
    this.bits = new Uint8Array(m);
  }

  positions(item: string): number[] {
    const h1 = hash32(item, 0);
    const h2 = hash32(item, 0x9e3779b9) | 1; // odd, so the k positions differ
    const out: number[] = [];
    for (let i = 0; i < this.k; i++) out.push(((h1 + Math.imul(i, h2)) >>> 0) % this.m);
    return out;
  }

  add(item: string) {
    for (const p of this.positions(item)) this.bits[p] = 1;
    this.count++;
  }

  mightContain(item: string): boolean {
    return this.positions(item).every((p) => this.bits[p] === 1);
  }

  /** Share of bits set to 1. */
  fill(): number {
    let s = 0;
    for (const b of this.bits) s += b;
    return s / this.m;
  }
}

/** Expected false positive rate after n items: (1 - e^(-kn/m))^k. */
export function bloomFalsePositiveRate(m: number, n: number, k: number): number {
  return Math.pow(1 - Math.exp((-k * n) / m), k);
}

/** The k that minimizes false positives for n items in m bits: (m/n)·ln 2. */
export function bloomBestK(m: number, n: number): number {
  return Math.max(1, Math.round((m / Math.max(1, n)) * Math.LN2));
}
