// The collaborative editing lab's text CRDT.
import test from "node:test";
import assert from "node:assert/strict";
import { TextCRDT, type Op } from "../src/lib/crdt";
import { mulberry32 } from "../src/lib/simulations";

function seeded(text: string, ...names: string[]) {
  const seed = new TextCRDT("seed");
  const ops = seed.edit(text);
  return names.map((n) => {
    const r = new TextCRDT(n);
    ops.forEach((o) => r.apply(o));
    return r;
  });
}

test("crdt: offline edits on both sides merge into the same text, keeping both", () => {
  const [a, b] = seeded("Meet at noon by the fountain.", "laptop", "phone");
  const fromA = a.edit("Meet at 1pm by the fountain.");
  const fromB = b.edit("Meet at noon by the big fountain. Bring coffee.");
  fromA.forEach((o) => b.apply(o));
  fromB.forEach((o) => a.apply(o));
  assert.equal(a.text(), b.text());
  assert.equal(a.text(), "Meet at 1pm by the big fountain. Bring coffee.");
});

test("crdt: both typing at the same spot converge, with each word kept intact", () => {
  const [a, b] = seeded("ab", "laptop", "phone");
  const x = a.edit("aXYZb");
  const y = b.edit("a123b");
  y.forEach((o) => a.apply(o));
  x.forEach((o) => b.apply(o));
  assert.equal(a.text(), b.text());
  assert.ok(a.text().includes("XYZ") && a.text().includes("123"));
});

test("crdt: random concurrent edits converge in any delivery order, and repeats change nothing", () => {
  for (let seed = 1; seed <= 40; seed++) {
    const rand = mulberry32(seed);
    const reps = seeded("hello world", "a", "b", "c");
    const outbox: Op[][] = reps.map(() => []);
    for (let step = 0; step < 30; step++) {
      const i = Math.floor(rand() * reps.length);
      const r = reps[i];
      const t = r.text();
      const pos = Math.floor(rand() * (t.length + 1));
      const next = rand() < 0.35 && t.length ? t.slice(0, pos) + t.slice(pos + 1) : t.slice(0, pos) + "xyz"[Math.floor(rand() * 3)] + t.slice(pos);
      outbox[i].push(...r.edit(next));
    }
    // deliver everyone's ops to everyone else, interleaved at random but in order per sender, then again (duplicates)
    for (let round = 0; round < 2; round++) {
      reps.forEach((r, i) => {
        const queues = outbox.map((q, j) => (j === i ? [] : q.slice()));
        while (queues.some((q) => q.length)) {
          const live = queues.filter((q) => q.length);
          r.apply(live[Math.floor(rand() * live.length)].shift()!);
        }
      });
    }
    const texts = reps.map((r) => r.text());
    assert.ok(texts.every((t) => t === texts[0]), `seed ${seed}: ${JSON.stringify(texts)}`);
  }
});

test("crdt: an op that arrives before the character it follows waits, then lands", () => {
  const [a, b] = seeded("", "laptop", "phone");
  const ops = a.edit("hi");
  b.apply(ops[1]);
  assert.equal(b.text(), "");
  b.apply(ops[0]);
  assert.equal(b.text(), "hi");
});
