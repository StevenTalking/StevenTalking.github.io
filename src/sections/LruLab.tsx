"use client";

import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Pause, Play, RotateCcw } from "lucide-react";
import SectionHeading from "@/components/SectionHeading";
import CodeDrawer from "@/components/CodeDrawer";
import ShareLink from "@/components/ShareLink";
import { useUrlNumber, useUrlParam } from "@/hooks/useUrlParam";
import { LRUCache, mulberry32, zipfSampler } from "@/lib/simulations";

const KEYS = "ABCDEFGHIJKLMNOPQRSTUVWX".split(""); // 24 possible keys
const TICK_MS = 700;

type Workload = "zipf" | "uniform" | "scan";
const WORKLOADS: { id: Workload; label: string; hint: string }[] = [
  { id: "zipf", label: "Skewed", hint: "a few hot keys, like real traffic" },
  { id: "uniform", label: "Uniform", hint: "every key equally likely" },
  { id: "scan", label: "Scan", hint: "loops over one more key than the cache holds" },
];

type Last = { key: string; hit: boolean; evicted?: string; id: number } | null;

function makeSource(workload: Workload, seed: number, capacity: number) {
  const rand = mulberry32(seed);
  if (workload === "zipf") {
    const next = zipfSampler(KEYS.length, 1.1, rand);
    return () => KEYS[next()];
  }
  if (workload === "uniform") return () => KEYS[Math.floor(rand() * KEYS.length)];
  // Sequential loop over capacity + 1 keys: LRU's worst case.
  const span = Math.min(capacity + 1, KEYS.length);
  let i = 0;
  return () => KEYS[i++ % span];
}

const WRITEUP = [
  {
    name: "Hash map + linked list",
    complexity: "O(1) get and put, O(capacity) memory",
    body: "The textbook LRU pairs a hash map (key to node) with a doubly linked list ordered by recency. A hit unlinks the node and moves it to the front; a miss inserts at the front and, when full, drops the tail. Both are constant time. In JavaScript a Map already remembers insertion order, so deleting and re-inserting a key moves it to the back, which is the whole trick in simulations.ts.",
  },
  {
    name: "Why skew matters",
    complexity: "hit ratio depends on the traffic, not the code",
    body: "Real traffic is skewed: a few keys get most of the requests, which is why an 11-slot cache in front of 24 keys can serve most requests from memory on the Skewed workload. With Uniform traffic the hit ratio falls to about capacity divided by key count. Move the capacity slider and the hit ratio follows.",
  },
  {
    name: "Where LRU breaks",
    complexity: "a scan one key larger than the cache hits 0%",
    body: "Loop over even one more key than the cache holds and LRU always evicts exactly the key you need next, so every request misses. Pick Scan to watch it. That is why databases and operating systems use scan-resistant variants such as 2Q, ARC or CLOCK, which keep a key that was used once from pushing out keys that are used often.",
  },
];

export default function LruLab() {
  const reduceMotion = usePrefersReducedMotion();
  const [playChoice, setPlayChoice] = useState<boolean | null>(null);
  const playing = playChoice ?? !reduceMotion;

  // workload and capacity can come from a shared link (?workload=scan&cache=8)
  const urlCap = useUrlNumber("cache", 2, 16);
  const urlWorkload = useUrlParam("workload");
  const [capChoice, setCapacity] = useState<number | null>(null);
  const [workloadChoice, setWorkload] = useState<Workload | null>(null);
  const capacity = capChoice ?? (urlCap === null ? 11 : Math.round(urlCap));
  const workload: Workload =
    workloadChoice ?? (WORKLOADS.some((w) => w.id === urlWorkload) ? (urlWorkload as Workload) : "zipf");
  const config = useRef({ capacity, workload });
  useEffect(() => {
    config.current = { capacity, workload };
  }, [capacity, workload]);
  const cache = useRef(new LRUCache<string, true>(11));
  const source = useRef(makeSource("zipf", 7, 11));
  const builtFor = useRef<Workload>("zipf");
  const counter = useRef(0);
  const [slots, setSlots] = useState<string[]>([]);
  const [last, setLast] = useState<Last>(null);
  const [stats, setStats] = useState({ hits: 0, misses: 0 });
  const wrapRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  const reset = useCallback((cap: number, wl: Workload) => {
    cache.current = new LRUCache<string, true>(cap);
    source.current = makeSource(wl, 7, cap);
    builtFor.current = wl;
    setSlots([]);
    setLast(null);
    setStats({ hits: 0, misses: 0 });
  }, []);

  const request = useCallback((key: string) => {
    // a shared link can set the workload and capacity after the first render
    const { capacity: cap, workload: wl } = config.current;
    if (cache.current.capacity !== cap || builtFor.current !== wl) {
      cache.current = new LRUCache<string, true>(cap);
      source.current = makeSource(wl, 7, cap);
      builtFor.current = wl;
    }
    const c = cache.current;
    const hit = c.get(key) !== undefined;
    const evicted = hit ? undefined : c.put(key, true);
    counter.current++;
    setLast({ key, hit, evicted, id: counter.current });
    setSlots(c.keysByRecency());
    setStats((s) => (hit ? { ...s, hits: s.hits + 1 } : { ...s, misses: s.misses + 1 }));
  }, []);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!playing || !visible) return;
    const id = window.setInterval(() => request(source.current()), TICK_MS);
    return () => window.clearInterval(id);
  }, [playing, visible, request]);

  const total = stats.hits + stats.misses;
  const ratio = total ? (100 * stats.hits) / total : 0;

  return (
    <section id="lru" className="relative py-20 sm:py-28">
      <div className="relative mx-auto max-w-6xl px-6 lg:px-8">
        <SectionHeading label="Lab" title="LRU Cache, Live" />

        <p className="mx-auto mb-10 max-w-2xl text-center text-base leading-relaxed text-slate-400">
          A least-recently-used cache in front of 24 keys. Requests stream in on their own, or tap a key
          to request it yourself. Hits move to the front, misses push the oldest key out.
        </p>

        <motion.div
          ref={wrapRef}
          initial={{ y: 20 }}
          whileInView={{ y: 0 }}
          viewport={{ once: true, margin: "-80px" }}
          transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
          className="space-y-6 rounded-2xl border border-white/[0.06] bg-gradient-to-br from-white/[0.03] to-transparent p-5 sm:p-7"
        >
          {/* controls */}
          <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
            <div className="flex items-center gap-1 rounded-lg border border-white/10 p-1" role="group" aria-label="Workload">
              {WORKLOADS.map((w) => (
                <button
                  key={w.id}
                  type="button"
                  title={w.hint}
                  aria-pressed={workload === w.id}
                  onClick={() => {
                    setWorkload(w.id);
                    reset(capacity, w.id);
                  }}
                  className={`rounded-md px-3 py-1 text-xs transition-colors ${
                    workload === w.id ? "bg-cyan-400/15 text-cyan-300" : "text-slate-400 hover:text-white"
                  }`}
                >
                  {w.label}
                </button>
              ))}
            </div>
            <label className="flex min-w-[200px] flex-1 items-center gap-3 text-sm text-slate-300">
              <span className="whitespace-nowrap">Capacity</span>
              <input
                type="range"
                min={2}
                max={16}
                value={capacity}
                onChange={(e) => {
                  const cap = Number(e.target.value);
                  setCapacity(cap);
                  reset(cap, workload);
                }}
                aria-valuetext={`${capacity} slots`}
                className="w-full accent-cyan-400"
              />
              <span className="w-16 whitespace-nowrap text-right font-mono tabular-nums text-cyan-300">{capacity} slots</span>
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setPlayChoice(!playing)}
                aria-pressed={!playing}
                className="inline-flex items-center gap-2 rounded-lg border border-white/10 px-4 py-2 text-sm font-medium text-slate-300 transition-colors hover:bg-white/[0.05]"
              >
                {playing ? <Pause size={14} /> : <Play size={14} />} {playing ? "Pause" : "Play"}
              </button>
              <button
                type="button"
                onClick={() => reset(capacity, workload)}
                className="inline-flex items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-sm text-slate-400 transition-colors hover:bg-white/[0.05] hover:text-white"
                aria-label="Reset the cache"
              >
                <RotateCcw size={14} />
              </button>
            </div>
          </div>

          {/* the cache, most recent first */}
          <div>
            <div className="mb-2 flex justify-between font-mono text-[10px] uppercase tracking-widest text-slate-500">
              <span>most recent</span>
              <span>evicted next</span>
            </div>
            <div className="flex min-h-[3.25rem] flex-wrap gap-2 rounded-xl border border-white/[0.06] bg-black/20 p-2">
              <AnimatePresence initial={false}>
                {slots.map((k, i) => {
                  const isLast = last?.key === k;
                  return (
                    <motion.div
                      layout
                      key={k}
                      initial={{ opacity: 0, scale: 0.6 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.6 }}
                      transition={{ type: "spring", stiffness: 500, damping: 35 }}
                      className={`flex h-9 w-9 items-center justify-center rounded-lg border font-mono text-sm font-bold ${
                        isLast
                          ? last?.hit
                            ? "border-emerald-400/70 bg-emerald-400/15 text-emerald-300"
                            : "border-cyan-400/70 bg-cyan-400/15 text-cyan-200"
                          : i === slots.length - 1 && slots.length === capacity
                            ? "border-red-400/30 bg-red-400/[0.06] text-slate-300"
                            : "border-white/10 bg-white/[0.03] text-slate-300"
                      }`}
                    >
                      {k}
                    </motion.div>
                  );
                })}
              </AnimatePresence>
              {Array.from({ length: Math.max(0, capacity - slots.length) }, (_, i) => (
                <div key={`empty-${i}`} className="h-9 w-9 rounded-lg border border-dashed border-white/[0.08]" />
              ))}
            </div>
          </div>

          {/* last request + stats */}
          <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
            <div className="min-h-[2.5rem] text-sm" aria-live="polite">
              {last ? (
                <span>
                  <span className="font-mono text-white">GET {last.key}</span>{" "}
                  {last.hit ? (
                    <span className="text-emerald-300">hit, moved to the front</span>
                  ) : (
                    <span className="text-cyan-300">
                      miss, loaded
                      {last.evicted ? (
                        <>
                          {" "}and evicted <span className="font-mono text-red-300">{last.evicted}</span>
                        </>
                      ) : null}
                    </span>
                  )}
                </span>
              ) : (
                <span className="text-slate-500">Waiting for the first request.</span>
              )}
            </div>
            <div className="flex gap-6 font-mono">
              <div>
                <div className="text-2xl font-bold tabular-nums text-cyan-300">{ratio.toFixed(0)}%</div>
                <div className="text-[10px] uppercase tracking-widest text-slate-500">hit ratio</div>
              </div>
              <div>
                <div className="text-2xl font-bold tabular-nums text-slate-300">{total}</div>
                <div className="text-[10px] uppercase tracking-widest text-slate-500">requests</div>
              </div>
            </div>
          </div>

          {/* manual requests */}
          <div>
            <div className="mb-2 text-xs text-slate-500">Request a key yourself</div>
            <div className="flex flex-wrap gap-1.5">
              {KEYS.map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => request(k)}
                  className="h-8 w-8 rounded-md border border-white/[0.08] font-mono text-xs text-slate-400 transition-colors hover:border-cyan-400/40 hover:text-cyan-300"
                  aria-label={`Request key ${k}`}
                >
                  {k}
                </button>
              ))}
            </div>
          </div>
        </motion.div>

        <CodeDrawer id="lru" tabs={[{ label: "LRU cache", names: ["LRUCache"] }, { label: "Zipf traffic", names: ["zipfSampler"] }]}>
          <ShareLink section="lru" params={{ workload, cache: capacity }} />
        </CodeDrawer>

        <div className="mt-10 grid gap-5 md:grid-cols-3">
          {WRITEUP.map((w) => (
            <article key={w.name} className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-5">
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
