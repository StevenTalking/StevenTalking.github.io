"use client";

import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Pause, Play, RotateCcw } from "lucide-react";
import SectionHeading from "@/components/SectionHeading";
import CodeDrawer from "@/components/CodeDrawer";
import ShareLink from "@/components/ShareLink";
import { useUrlNumber, useUrlParam } from "@/hooks/useUrlParam";
import {
  ServerPool,
  makeRoundRobin,
  mulberry32,
  pickLeastConnections,
  pickRandom,
  pickTwoChoices,
} from "@/lib/simulations";

const SERVERS = 8;
const MEAN_WORK = 0.5; // seconds of work per request on a normal server
const SLOW_SPEED = 0.35; // the slow server runs at 35% speed
const WINDOW_S = 30; // latency stats cover the last 30 seconds
const BAR_MAX = 12; // queue length that fills a bar
const WARMUP_S = 40; // simulated instantly on (re)start, so the demo opens on a steady state

type PolicyId = "random" | "round-robin" | "least" | "two";
const POLICIES: { id: PolicyId; name: string; cost: string; color: string }[] = [
  { id: "random", name: "Random", cost: "O(1), no state", color: "#94a3b8" },
  { id: "round-robin", name: "Round-robin", cost: "O(1), one counter", color: "#a78bfa" },
  { id: "least", name: "Least connections", cost: "O(N), needs every server's load", color: "#22d3ee" },
  { id: "two", name: "Power of two choices", cost: "O(1), looks at two servers", color: "#fbbf24" },
];

type Sim = {
  pool: ServerPool;
  pick: (load: number[]) => number;
  done: { at: number; latency: number }[];
};
type View = Record<PolicyId, { load: number[]; p50: number; p99: number; maxQ: number }>;

function makeSims(slow: boolean): Record<PolicyId, Sim> {
  const speeds = Array.from({ length: SERVERS }, (_, i) => (slow && i === 0 ? SLOW_SPEED : 1));
  const rr = makeRoundRobin();
  // each policy gets its own random stream for its picks; all of them see the same requests
  const r1 = mulberry32(11);
  const r2 = mulberry32(12);
  const sim = (pick: (load: number[]) => number): Sim => ({ pool: new ServerPool(speeds), pick, done: [] });
  return {
    random: sim((l) => pickRandom(l, r1)),
    "round-robin": sim(rr),
    least: sim(pickLeastConnections),
    two: sim((l) => pickTwoChoices(l, r2)),
  };
}

function percentile(sorted: number[], p: number) {
  return sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] : NaN;
}

const WRITEUP = [
  {
    name: "Random and round-robin",
    complexity: "O(1), blind to load",
    body: "Both spread requests evenly by count, which is fine while every server is equally fast and requests are equally sized. Neither looks at load, so a short pile-up on one server stays there, and a slow server gets the same share as the rest. Turn on the slow server and its queue grows without limit, which is what a single sick host does to the slowest 1% of requests in production.",
  },
  {
    name: "Least connections",
    complexity: "O(N) per pick, or O(log N) with a heap",
    body: "Always sends to the server with the fewest requests in flight, so it routes around the slow server at once and has the best tail here. The catch is that it needs an exact, current view of every server. With many load balancers each working from a slightly stale count, they all see the same idle server and pile onto it together, the herd effect.",
  },
  {
    name: "Power of two choices",
    complexity: "O(1), samples two servers",
    body: "Pick two servers at random and send to the less loaded one. That small step cuts the busiest server's excess load from about log n / log log n to log log n (Mitzenmacher's result), and because each balancer samples independently it avoids the herd effect. It is what NGINX's random two least_conn and Envoy's least-request balancer do.",
  },
];

export default function LoadBalancerLab() {
  const reduceMotion = usePrefersReducedMotion();
  const [playChoice, setPlayChoice] = useState<boolean | null>(null);
  const playing = playChoice ?? !reduceMotion;

  // settings can come from a shared link (?lb-load=90&lb-slow=1)
  const urlLoad = useUrlNumber("lb-load", 50, 95);
  const urlSlow = useUrlParam("lb-slow");
  const [loadChoice, setLoadChoice] = useState<number | null>(null);
  const [slowChoice, setSlowChoice] = useState<boolean | null>(null);
  const load = loadChoice ?? urlLoad ?? 80;
  const slow = slowChoice ?? (urlSlow === null ? true : urlSlow === "1");

  const sims = useRef<Record<PolicyId, Sim> | null>(null);
  const clock = useRef({ t: 0, nextArrival: 0, rand: mulberry32(7) });
  const settings = useRef({ load, slow });
  const [view, setView] = useState<View | null>(null);
  const [visible, setVisible] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  // the servers are rebuilt on the next frame; load changes apply on the fly
  const reset = useCallback(() => {
    sims.current = null;
    setView(null);
  }, []);
  useEffect(() => {
    settings.current = { load, slow };
  }, [load, slow]);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!playing || !visible) return;
    let raf = 0;
    let last = performance.now();
    let lastView = 0;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min((now - last) / 1000, 0.1);
      last = now;
      const { load: util, slow: s } = settings.current;
      const capacity = SERVERS - (s ? 1 - SLOW_SPEED : 0);
      const lambda = ((util / 100) * capacity) / MEAN_WORK; // requests per second
      const fresh = !sims.current;
      if (fresh) {
        sims.current = makeSims(s);
        clock.current = { t: 0, nextArrival: 0, rand: mulberry32(7) };
      }
      const all = sims.current!;
      const c = clock.current;
      if (c.nextArrival === 0) c.nextArrival = -Math.log(1 - c.rand()) / lambda;
      const run = (from: number, until: number) => {
        for (const sim of Object.values(all))
          for (const latency of sim.pool.advance(from, until)) sim.done.push({ at: until, latency });
      };
      // Poisson arrivals with exponential request sizes, the same stream for every policy
      const advanceTo = (to: number) => {
        while (c.nextArrival < to) {
          run(c.t, c.nextArrival);
          c.t = c.nextArrival;
          const work = -Math.log(1 - c.rand()) * MEAN_WORK;
          for (const sim of Object.values(all)) sim.pool.enqueue(sim.pick(sim.pool.inFlight()), { arrival: c.t, work });
          c.nextArrival = c.t - Math.log(1 - c.rand()) / lambda;
        }
        run(c.t, to);
        c.t = to;
      };
      if (fresh) {
        advanceTo(WARMUP_S);
        lastView = 0;
      }
      advanceTo(c.t + dt);

      if (now - lastView > 120) {
        lastView = now;
        const next = {} as View;
        for (const p of POLICIES) {
          const sim = all[p.id];
          while (sim.done.length && sim.done[0].at < c.t - WINDOW_S) sim.done.shift();
          const lat = sim.done.map((d) => d.latency).sort((a, b) => a - b);
          const loadNow = sim.pool.inFlight();
          next[p.id] = { load: loadNow, p50: percentile(lat, 0.5), p99: percentile(lat, 0.99), maxQ: Math.max(...loadNow) };
        }
        setView(next);
      }
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [playing, visible]);

  const ms = (s: number) => (Number.isFinite(s) ? (s >= 10 ? `${s.toFixed(0)} s` : s >= 1 ? `${s.toFixed(1)} s` : `${Math.round(s * 1000)} ms`) : "…");
  const best = view ? Math.min(...POLICIES.map((p) => view[p.id].p99).filter(Number.isFinite)) : NaN;

  return (
    <section id="balancer" className="relative py-20 sm:py-28">
      <div className="relative mx-auto max-w-6xl px-6 lg:px-8">
        <SectionHeading label="Lab" title="Load Balancing, Live" />

        <p className="mx-auto mb-10 max-w-2xl text-center text-base leading-relaxed text-slate-400">
          Four ways to spread the same stream of requests over 8 servers. Each bar is one server&apos;s queue.
          Turn on the slow server or push the load up, and watch whose slowest requests (p99) fall apart.
        </p>

        <motion.div
          ref={wrapRef}
          initial={{ y: 20 }}
          whileInView={{ y: 0 }}
          viewport={{ once: true, margin: "-80px" }}
          transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
          className="space-y-5 rounded-2xl border border-white/[0.06] bg-gradient-to-br from-white/[0.03] to-transparent p-5 sm:p-7"
        >
          {/* controls */}
          <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
            <label className="flex min-w-[220px] flex-1 items-center gap-3 text-sm text-slate-300">
              <span className="whitespace-nowrap">Load</span>
              <input
                type="range"
                min={50}
                max={95}
                step={5}
                value={load}
                onChange={(e) => setLoadChoice(Number(e.target.value))}
                aria-valuetext={`${load}% of total capacity`}
                className="w-full accent-cyan-400"
              />
              <span className="w-16 text-right font-mono tabular-nums text-cyan-300">{load}%</span>
            </label>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                aria-pressed={slow}
                onClick={() => {
                  setSlowChoice(!slow);
                  reset();
                }}
                className={`rounded-lg border px-4 py-2 text-sm transition-colors ${
                  slow ? "border-rose-400/40 bg-rose-400/10 text-rose-200" : "border-white/10 text-slate-300 hover:bg-white/[0.05]"
                }`}
              >
                Slow server {slow ? "on" : "off"}
              </button>
              <button
                type="button"
                onClick={() => setPlayChoice(!playing)}
                aria-pressed={!playing}
                className="inline-flex items-center gap-2 rounded-lg border border-white/10 px-4 py-2 text-sm text-slate-300 transition-colors hover:bg-white/[0.05]"
              >
                {playing ? <Pause size={14} /> : <Play size={14} />} {playing ? "Pause" : "Play"}
              </button>
              <button
                type="button"
                onClick={reset}
                aria-label="Reset the servers"
                className="rounded-lg border border-white/10 px-3 py-2 text-slate-300 transition-colors hover:bg-white/[0.05]"
              >
                <RotateCcw size={14} />
              </button>
            </div>
          </div>

          {/* one row per policy: queue bars per server, then latency */}
          <div className="space-y-3">
            <div className="hidden grid-cols-[11rem_1fr_9rem] gap-4 font-mono text-[10px] uppercase tracking-widest text-slate-500 sm:grid">
              <span>Policy</span>
              <span>Requests waiting on each server{slow ? " (first one is slow)" : ""}</span>
              <span className="text-right">p50 / p99 latency</span>
            </div>
            {POLICIES.map((p) => {
              const v = view?.[p.id];
              const isBest = v && Number.isFinite(v.p99) && v.p99 === best;
              return (
                <div
                  key={p.id}
                  className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 rounded-xl border border-white/[0.05] bg-black/20 p-3 sm:grid-cols-[11rem_1fr_9rem]"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium" style={{ color: p.color }}>
                      {p.name}
                    </div>
                    <div className="font-mono text-[10px] text-slate-500">{p.cost}</div>
                  </div>
                  <div
                    className="order-3 col-span-2 flex h-14 items-end gap-1.5 sm:order-none sm:col-span-1"
                    role="img"
                    aria-label={`${p.name}: requests waiting per server: ${v ? v.load.join(", ") : "not started"}`}
                  >
                    {Array.from({ length: SERVERS }, (_, i) => {
                      const q = v?.load[i] ?? 0;
                      const over = q > BAR_MAX;
                      return (
                        <div key={i} className="relative flex h-full flex-1 items-end rounded-sm bg-white/[0.03]">
                          <div
                            className="w-full rounded-sm transition-[height] duration-150"
                            style={{
                              height: `${Math.max(q ? 8 : 0, (Math.min(q, BAR_MAX) / BAR_MAX) * 100)}%`,
                              background: over ? "#fb7185" : p.color,
                              opacity: slow && i === 0 ? 1 : 0.85,
                            }}
                          />
                          {over && (
                            <span className="absolute top-0.5 left-1/2 -translate-x-1/2 font-mono text-[10px] font-bold text-[#030712]">{q}</span>
                          )}
                          {slow && i === 0 && (
                            <span className="absolute -bottom-3.5 left-1/2 -translate-x-1/2 font-mono text-[8px] uppercase text-rose-300/80">
                              slow
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  <div className="text-right font-mono tabular-nums">
                    <div className="text-xs text-slate-400">{v ? ms(v.p50) : "…"}</div>
                    <div className={`text-base font-bold ${isBest ? "text-emerald-300" : v && v.p99 > 2 * best ? "text-rose-300" : "text-white"}`}>
                      {v ? ms(v.p99) : "…"}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          <p className="font-mono text-[11px] leading-relaxed text-slate-500">
            Requests arrive at random (Poisson) with random sizes averaging {MEAN_WORK * 1000} ms of work; every policy gets
            the identical stream. Latency is time waiting plus time served, over the last {WINDOW_S} seconds.
          </p>
        </motion.div>

        <CodeDrawer
          id="balancer"
          tabs={[
            { label: "Random and round-robin", names: ["pickRandom", "makeRoundRobin"] },
            { label: "Least connections", names: ["pickLeastConnections"] },
            { label: "Two choices", names: ["pickTwoChoices"] },
            { label: "Server pool", names: ["ServerPool"] },
          ]}
        >
          <ShareLink section="balancer" params={{ "lb-load": load, "lb-slow": slow ? 1 : 0 }} />
        </CodeDrawer>

        <div className="mt-10 grid gap-5 md:grid-cols-3">
          {WRITEUP.map((w) => (
            <article key={w.name} className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-5">
              <h3 className="text-lg font-semibold text-white">{w.name}</h3>
              <p className="mt-1 font-mono text-xs text-cyan-400">{w.complexity}</p>
              <p className="mt-3 text-sm leading-relaxed text-slate-400">{w.body}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
