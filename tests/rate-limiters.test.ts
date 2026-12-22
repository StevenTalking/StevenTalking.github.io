// The three rate limiters in the Lab, against the guarantees the write-ups claim.
import test from "node:test";
import assert from "node:assert/strict";
import { FixedWindow, SlidingWindowLog, TokenBucket, mulberry32 } from "../src/lib/simulations";

test("fixed window lets up to twice the limit through across a window boundary", () => {
  const fw = new FixedWindow(5, 1000);
  let ok = 0;
  for (let i = 0; i < 5; i++) ok += +fw.tryAcquire(990 + i); // end of one window
  for (let i = 0; i < 5; i++) ok += +fw.tryAcquire(1000 + i); // start of the next
  assert.equal(ok, 10, "10 requests inside 15 ms");
  assert.equal(fw.tryAcquire(1005), false);
});

test("sliding window log never allows more than the limit in any window-length span", () => {
  const sw = new SlidingWindowLog(5, 1000);
  const rand = mulberry32(1);
  const accepted: number[] = [];
  let t = 0;
  for (let i = 0; i < 3000; i++) {
    t += rand() * 120;
    if (sw.tryAcquire(t)) accepted.push(t);
  }
  for (let i = 5; i < accepted.length; i++) assert.ok(accepted[i] - accepted[i - 5] >= 1000, "a 6th request inside 1 s");
  assert.ok(accepted.length > 100);
});

test("token bucket allows a burst up to capacity, then refills at its rate", () => {
  const tb = new TokenBucket(10, 5, 0);
  let burst = 0;
  while (tb.tryAcquire(0)) burst++;
  assert.equal(burst, 10);
  assert.equal(tb.tryAcquire(199), false, "less than one token after 199 ms at 5/s");
  assert.equal(tb.tryAcquire(200), true, "one token after 200 ms");
  assert.ok(Math.abs(tb.available(10_000) - 10) < 1e-9, "never above capacity");
});
