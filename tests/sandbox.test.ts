// The system design sandbox's queue model.
import test from "node:test";
import assert from "node:assert/strict";
import { Pipeline, SANDBOX, queueFactor, zipfHitRatio, type SandboxConfig } from "../src/lib/sandbox";

const base: SandboxConfig = { rps: 150, servers: 2, cache: false, cacheKeys: 500, replicas: 0 };
const run = (cfg: SandboxConfig, seconds: number) => {
  const p = new Pipeline();
  let m = p.step(cfg, 0.05);
  for (let t = 0.05; t < seconds; t += 0.05) m = p.step(cfg, 0.05);
  return m;
};

test("sandbox: below capacity nothing fails and latency stays near the service times", () => {
  const m = run(base, 30);
  assert.equal(m.errors, 0);
  const floor = SANDBOX.lbMs + SANDBOX.appMs + SANDBOX.dbMs;
  assert.ok(m.latencyMs > floor && m.latencyMs < floor * 8, `latency ${m.latencyMs}`);
});

test("sandbox: waiting grows steeply as a tier nears 100%", () => {
  assert.ok(queueFactor(0.9) > 4 * queueFactor(0.5));
});

test("sandbox: past capacity the backlog builds first, then requests time out", () => {
  const cfg = { ...base, rps: 400 }; // app 400/240, db 400/180
  const early = run(cfg, 0.3);
  assert.equal(early.errors, 0, "errors before any queue filled");
  const late = run(cfg, 20);
  assert.ok(late.errorRate > 0.3, `error rate ${late.errorRate}`);
  assert.ok(late.latencyMs > 1000, `latency ${late.latencyMs}`);
});

test("sandbox: a warm cache takes the hit ratio off the database", () => {
  const cfg = { ...base, rps: 300, servers: 3, cache: true, cacheKeys: 2000 };
  const cold = run(cfg, 0.2);
  const warm = run(cfg, 30);
  assert.ok(cold.hit < 0.1);
  assert.ok(Math.abs(warm.hit - zipfHitRatio(2000)) < 1e-9);
  assert.ok(Math.abs(warm.db.util - (300 * (1 - warm.hit)) / SANDBOX.dbRps) < 1e-9);
  assert.equal(warm.errors, 0);
});

test("sandbox: read replicas add database capacity", () => {
  const without = run({ ...base, rps: 300, servers: 3 }, 20);
  const withReplica = run({ ...base, rps: 300, servers: 3, replicas: 1 }, 20);
  assert.ok(without.errors > 0 && withReplica.errors === 0);
});

test("sandbox: Zipf hit ratio rises with cache size and is about 69% at 500 of 10,000 keys", () => {
  assert.ok(zipfHitRatio(100) < zipfHitRatio(500) && zipfHitRatio(500) < zipfHitRatio(2000));
  assert.ok(Math.abs(zipfHitRatio(500) - 0.694) < 0.01, String(zipfHitRatio(500)));
  assert.equal(zipfHitRatio(10_000), 1);
});
