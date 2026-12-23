"use client";

import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Pause, Play, Zap } from "lucide-react";
import SectionHeading from "@/components/SectionHeading";
import CodeDrawer from "@/components/CodeDrawer";
import ShareLink from "@/components/ShareLink";
import { useUrlNumber } from "@/hooks/useUrlParam";
import { FixedWindow, SlidingWindowLog, TokenBucket } from "@/lib/simulations";

// Every limiter gets the same request stream and the same budget:
// 5 requests per second on average. The token bucket also allows a burst of 10.
const LIMIT = 5;
const WINDOW_MS = 1000;
const BUCKET_CAPACITY = 10;
const HISTORY_MS = 6000;
const LANE_H = 64;
const BURST = 20;

type Event = { t: number; ok: boolean };

const LANES = [
  { name: "Fixed window", rule: "5 per clock second", color: "#f59e0b" },
  { name: "Sliding window log", rule: "5 in any 1s span", color: "#a78bfa" },
  { name: "Token bucket", rule: "refills 5/s, holds 10", color: "#22d3ee" },
] as const;

type Limiter = {
  id: "fixed" | "sliding" | "bucket";
  name: string;
  rule: string;
  color: string;
  tryAcquire: (now: number) => boolean;
  state: (now: number) => string;
};

function makeLimiters(now: number): Limiter[] {
  const fixed = new FixedWindow(LIMIT, WINDOW_MS);
  const sliding = new SlidingWindowLog(LIMIT, WINDOW_MS);
  const bucket = new TokenBucket(BUCKET_CAPACITY, LIMIT, now);
  return [
    {
      id: "fixed",
      ...LANES[0],
      tryAcquire: (t) => fixed.tryAcquire(t),
      state: (t) => `${fixed.used(t)}/${LIMIT} used this second`,
    },
    {
      id: "sliding",
      ...LANES[1],
      tryAcquire: (t) => sliding.tryAcquire(t),
      state: (t) => `${sliding.used(t)}/${LIMIT} in the last 1s`,
    },
    {
      id: "bucket",
      ...LANES[2],
      tryAcquire: (t) => bucket.tryAcquire(t),
      state: (t) => `${bucket.available(t).toFixed(1)}/${BUCKET_CAPACITY} tokens`,
    },
  ];
}

const WRITEUPS = [
  {
    name: "Fixed window counter",
    complexity: "O(1) time, O(1) memory per client",
    body: "One counter per clock window, reset when the window rolls over. It is the cheapest option and easy to shard (one INCR with an expiry in Redis). The catch is the boundary: a client can spend its whole budget at the end of one window and again at the start of the next, so up to twice the limit gets through in a one-second span. Fire a burst just before a second ticks over to see it.",
  },
  {
    name: "Sliding window log",
    complexity: "Amortized O(1) time, O(limit) memory per client",
    body: "Keeps a timestamp for every accepted request and evicts the ones older than the window, so the limit holds over every one-second span, not just clock seconds. Each timestamp is pushed and popped once, which keeps the time amortized constant, but memory grows with the limit. At high limits across millions of clients, that memory is why teams switch to a sliding window counter, which estimates the same thing from two fixed-window counts.",
  },
  {
    name: "Token bucket",
    complexity: "O(1) time, O(1) memory per client",
    body: "Stores a token count and a last-refill time, and tops the bucket up lazily on each request instead of running a timer. Capacity sets how big a burst you tolerate and the refill rate sets the long-run average, so it absorbs short spikes without letting sustained overload through. In a distributed setup the read-refill-decrement has to be atomic, typically a short Lua script in Redis, or two gateways can both spend the last token.",
  },
];

export default function Lab() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const limiters = useRef<Limiter[]>([]);
  const events = useRef<Event[][]>([[], [], []]);
  const totals = useRef([
    { ok: 0, no: 0 },
    { ok: 0, no: 0 },
    { ok: 0, no: 0 },
  ]);
  const nextArrival = useRef(0);
  const rateRef = useRef(4);

  // the traffic level can come from a shared link (?rate=12)
  const urlRate = useUrlNumber("rate", 0, 20);
  const [rateChoice, setRate] = useState<number | null>(null);
  const rate = rateChoice ?? (urlRate === null ? 4 : Math.round(urlRate));
  // Paused by default for visitors who ask for less motion; the button overrides.
  const reduceMotion = usePrefersReducedMotion();
  const [playChoice, setPlayChoice] = useState<boolean | null>(null);
  const playing = playChoice ?? !reduceMotion;
  const [stats, setStats] = useState<{ state: string; ok: number; no: number }[]>([]);

  // Feed one request to all three limiters at the same instant.
  const fire = useCallback((t: number) => {
    limiters.current.forEach((lim, i) => {
      const ok = lim.tryAcquire(t);
      events.current[i].push({ t, ok });
      if (ok) totals.current[i].ok++;
      else totals.current[i].no++;
    });
  }, []);

  const burst = useCallback(() => {
    const now = performance.now();
    for (let i = 0; i < BURST; i++) fire(now + i * 5);
  }, [fire]);

  useEffect(() => {
    rateRef.current = rate;
  }, [rate]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    if (limiters.current.length === 0) {
      const now = performance.now();
      limiters.current = makeLimiters(now);
      nextArrival.current = now;
    }

    let raf = 0;
    let visible = false;
    let lastStats = 0;
    let W = 0;
    const H = LANE_H * 3;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = wrap.clientWidth;
      canvas.width = W * dpr;
      canvas.height = H * dpr;
      canvas.style.width = `${W}px`;
      canvas.style.height = `${H}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const draw = (now: number) => {
      ctx.clearRect(0, 0, W, H);
      limiters.current.forEach((lim, i) => {
        const y0 = i * LANE_H;
        // lane background and one-second gridlines (aligned to clock seconds)
        ctx.fillStyle = i % 2 ? "rgba(255,255,255,0.015)" : "rgba(255,255,255,0.03)";
        ctx.fillRect(0, y0, W, LANE_H);
        ctx.strokeStyle = "rgba(148,163,184,0.12)";
        ctx.lineWidth = 1;
        for (let s = Math.ceil((now - HISTORY_MS) / 1000) * 1000; s <= now; s += 1000) {
          const x = W - ((now - s) / HISTORY_MS) * W;
          ctx.beginPath();
          ctx.moveTo(x, y0 + 6);
          ctx.lineTo(x, y0 + LANE_H - 6);
          ctx.stroke();
        }
        // requests: allowed on the upper track, rejected on the lower one
        const evs = events.current[i];
        while (evs.length && evs[0].t < now - HISTORY_MS) evs.shift();
        for (const e of evs) {
          const x = W - ((now - e.t) / HISTORY_MS) * W;
          ctx.beginPath();
          if (e.ok) {
            ctx.fillStyle = lim.color;
            ctx.arc(x, y0 + LANE_H * 0.36, 4, 0, Math.PI * 2);
          } else {
            ctx.fillStyle = "rgba(248,113,113,0.85)";
            ctx.arc(x, y0 + LANE_H * 0.72, 3, 0, Math.PI * 2);
          }
          ctx.fill();
        }
      });
    };

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      // Poisson arrivals at the chosen rate: exponential gaps between requests.
      const r = rateRef.current;
      if (r > 0) {
        while (nextArrival.current <= now) {
          fire(nextArrival.current);
          nextArrival.current += (-Math.log(1 - Math.random()) / r) * 1000;
        }
      } else {
        nextArrival.current = now;
      }
      draw(now);
      if (now - lastStats > 250) {
        lastStats = now;
        setStats(
          limiters.current.map((lim, i) => ({
            state: lim.state(now),
            ok: totals.current[i].ok,
            no: totals.current[i].no,
          }))
        );
      }
    };

    const start = () => {
      if (raf || !visible || !playing) return;
      nextArrival.current = Math.max(nextArrival.current, performance.now());
      raf = requestAnimationFrame(tick);
    };
    const stop = () => {
      cancelAnimationFrame(raf);
      raf = 0;
    };

    resize();
    draw(performance.now());
    const ro = new ResizeObserver(() => {
      resize();
      draw(performance.now());
    });
    ro.observe(wrap);
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) start();
      else stop();
    });
    io.observe(wrap);

    return () => {
      stop();
      ro.disconnect();
      io.disconnect();
    };
  }, [fire, playing]);

  return (
    <section id="lab" className="relative py-28 sm:py-36">
      <div className="pointer-events-none absolute top-0 left-1/2 h-px w-3/4 -translate-x-1/2 bg-gradient-to-r from-transparent via-white/[0.04] to-transparent" />

      <div className="relative mx-auto max-w-6xl px-6 lg:px-8">
        <SectionHeading label="Lab" title="Rate Limiters, Live" />

        <p className="mx-auto mb-10 max-w-2xl text-center text-base leading-relaxed text-slate-400">
          Three ways to hold a client to 5 requests per second, fed the same random traffic.
          Turn up the load or fire a burst and watch where they disagree. The code is in{" "}
          <a
            href="https://github.com/StevenTalking/StevenTalking.github.io/blob/main/src/lib/simulations.ts"
            target="_blank"
            rel="noopener noreferrer"
            className="text-cyan-400 underline decoration-cyan-400/30 underline-offset-4 hover:decoration-cyan-400"
          >
            simulations.ts
          </a>
          .
        </p>

        <motion.div
          initial={{ y: 20 }}
          whileInView={{ y: 0 }}
          viewport={{ once: true, margin: "-80px" }}
          transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
          className="rounded-2xl border border-white/[0.06] bg-gradient-to-br from-white/[0.03] to-transparent p-5 sm:p-7"
        >
          {/* controls */}
          <div className="mb-5 flex flex-wrap items-center gap-x-6 gap-y-4">
            <label className="flex min-w-[220px] flex-1 items-center gap-3 text-sm text-slate-300">
              <span className="whitespace-nowrap">Traffic</span>
              <input
                type="range"
                min={0}
                max={20}
                step={1}
                value={rate}
                onChange={(e) => setRate(Number(e.target.value))}
                aria-valuetext={`${rate} requests per second`}
                className="w-full accent-cyan-400"
              />
              <span className="w-20 whitespace-nowrap text-right font-mono tabular-nums text-cyan-300">{rate} req/s</span>
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={burst}
                className="inline-flex items-center gap-2 rounded-lg border border-cyan-400/30 px-4 py-2 text-sm font-medium text-cyan-300 transition-colors hover:bg-cyan-400/10"
              >
                <Zap size={14} /> Burst {BURST}
              </button>
              <button
                type="button"
                onClick={() => setPlayChoice(!playing)}
                aria-pressed={!playing}
                className="inline-flex items-center gap-2 rounded-lg border border-white/10 px-4 py-2 text-sm font-medium text-slate-300 transition-colors hover:bg-white/[0.05]"
              >
                {playing ? <Pause size={14} /> : <Play size={14} />} {playing ? "Pause" : "Play"}
              </button>
            </div>
          </div>

          {/* lanes: labels on the left, live timeline on the right */}
          <div className="grid grid-cols-[minmax(0,9.5rem)_1fr] gap-x-4 sm:grid-cols-[minmax(0,13rem)_1fr]">
            <div>
              {LANES.map((_, i) => {
                const lane = LANES[i];
                const st = stats[i];
                const total = st ? st.ok + st.no : 0;
                return (
                  <div key={i} className="flex flex-col justify-center" style={{ height: LANE_H }}>
                    <div className="truncate text-sm font-semibold" style={{ color: lane.color }}>
                      {lane.name}
                    </div>
                    <div className="truncate font-mono text-[10px] text-slate-500">
                      {st?.state ?? lane.rule}
                    </div>
                    <div className="font-mono text-[10px] text-slate-500">
                      {total ? `${Math.round((100 * st!.no) / total)}% rejected` : "\u00a0"}
                    </div>
                  </div>
                );
              })}
            </div>
            <div ref={wrapRef} className="relative min-w-0 overflow-hidden rounded-lg">
              <canvas
                ref={canvasRef}
                role="img"
                aria-label="Timeline of the last six seconds of requests for each limiter. Allowed requests sit on the upper track, rejected ones on the lower track."
              />
            </div>
          </div>
          <div className="mt-2 grid grid-cols-[minmax(0,9.5rem)_1fr] gap-x-4 font-mono text-[10px] text-slate-600 sm:grid-cols-[minmax(0,13rem)_1fr]">
            <span />
            <div className="flex justify-between">
              <span>6s ago</span>
              <span>now</span>
            </div>
          </div>
          <div className="mt-3 flex justify-center gap-4 font-mono text-[10px] text-slate-500">
            <span>
              <span className="text-slate-300">●</span> allowed
            </span>
            <span>
              <span className="text-red-400">●</span> rejected
            </span>
          </div>
        </motion.div>

        {/* write-up */}
        <CodeDrawer id="rate-limiters" tabs={[{ label: "Fixed window", names: ["FixedWindow"] }, { label: "Sliding window log", names: ["SlidingWindowLog"] }, { label: "Token bucket", names: ["TokenBucket"] }]}>
          <ShareLink section="lab" params={{ rate }} />
        </CodeDrawer>

        <div className="mt-10 grid gap-5 md:grid-cols-3">
          {WRITEUPS.map((w) => (
            <article
              key={w.name}
              className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-5"
            >
              <h3 className="text-base font-semibold text-white">{w.name}</h3>
              <p className="mt-1 font-mono text-[11px] text-cyan-400/80">{w.complexity}</p>
              <p className="mt-3 text-sm leading-relaxed text-slate-400">{w.body}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
