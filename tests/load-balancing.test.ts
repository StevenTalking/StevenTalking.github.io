// The load balancer lab: each policy's rule, the queue model, and the headline result.
import test from "node:test";
import assert from "node:assert/strict";
import {
  ServerPool,
  makeRoundRobin,
  mulberry32,
  pickLeastConnections,
  pickRandom,
  pickTwoChoices,
} from "../src/lib/simulations";

test("round-robin takes servers in turn", () => {
  const rr = makeRoundRobin();
  const load = [0, 0, 0];
  assert.deepEqual([0, 1, 2, 3, 4].map(() => rr(load)), [0, 1, 2, 0, 1]);
});

test("least connections picks the emptiest server", () => {
  assert.equal(pickLeastConnections([3, 1, 4, 1, 5]), 1);
});

test("two choices samples two different servers and keeps the lighter one", () => {
  const rand = mulberry32(4);
  const load = [9, 0, 9, 9, 9, 9];
  let sawEmpty = 0;
  for (let i = 0; i < 2000; i++) {
    const pick = pickTwoChoices(load, rand);
    assert.ok(pick >= 0 && pick < load.length);
    if (pick === 1) sawEmpty++;
  }
  // server 1 is in the pair 2 times in 6, and always wins when it is
  assert.ok(Math.abs(sawEmpty / 2000 - 1 / 3) < 0.04, `picked the empty server ${sawEmpty} times`);
  for (let i = 0; i < 100; i++) assert.ok(pickRandom(load, rand) < load.length);
});

test("a FIFO server reports waiting plus service time", () => {
  const pool = new ServerPool([2]); // 2 units of work per second
  pool.enqueue(0, { arrival: 0, work: 1 }); // done at 0.5 s
  pool.enqueue(0, { arrival: 0.1, work: 1 }); // waits, done at 1.0 s
  assert.deepEqual(pool.inFlight(), [2]);
  const done = [...pool.advance(0, 0.6), ...pool.advance(0.6, 2)];
  assert.equal(done.length, 2);
  assert.ok(Math.abs(done[0] - 0.5) < 1e-9);
  assert.ok(Math.abs(done[1] - 0.9) < 1e-9);
  assert.deepEqual(pool.inFlight(), [0]);
});

test("with one slow server, load-aware policies keep the slowest 1% far faster", () => {
  const p99 = (pick: (load: number[]) => number) => {
    const speeds = [0.35, 1, 1, 1, 1, 1, 1, 1];
    const pool = new ServerPool(speeds);
    const arrivals = mulberry32(1);
    const lambda = (0.8 * speeds.reduce((a, b) => a + b)) / 0.5;
    const lat: number[] = [];
    let t = 0;
    while (t < 300) {
      const next = t - Math.log(1 - arrivals()) / lambda;
      lat.push(...pool.advance(t, next));
      t = next;
      pool.enqueue(pick(pool.inFlight()), { arrival: t, work: -Math.log(1 - arrivals()) * 0.5 });
    }
    lat.sort((a, b) => a - b);
    return lat[Math.floor(lat.length * 0.99)];
  };
  const rand = mulberry32(2);
  const rr = p99(makeRoundRobin());
  const least = p99(pickLeastConnections);
  const two = p99((l) => pickTwoChoices(l, rand));
  assert.ok(least * 3 < rr, `least connections ${least} vs round-robin ${rr}`);
  assert.ok(two * 3 < rr, `two choices ${two} vs round-robin ${rr}`);
});
