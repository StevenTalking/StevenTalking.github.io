"use client";

import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Minus, Plus } from "lucide-react";
import SectionHeading from "@/components/SectionHeading";
import CodeDrawer from "@/components/CodeDrawer";
import ShareLink from "@/components/ShareLink";
import { useUrlNumber } from "@/hooks/useUrlParam";
import { buildRing, fnv1a, moduloOwner, ringOwner } from "@/lib/simulations";

const ALL_SERVERS = ["A", "B", "C", "D", "E", "F", "G", "H"];
const COLORS: Record<string, string> = {
  A: "#22d3ee",
  B: "#a78bfa",
  C: "#f59e0b",
  D: "#34d399",
  E: "#f472b6",
  F: "#60a5fa",
  G: "#facc15",
  H: "#fb7185",
};
const VNODE_CHOICES = [1, 8, 64];
const KEY_COUNT = 10000; // used for the numbers
const DOTS = 240; // drawn on the ring
const KEY_HASHES = Array.from({ length: KEY_COUNT }, (_, i) => fnv1a(`key-${i}`));

const SIZE = 320;
const C = SIZE / 2;
const R = 130;
const TWO32 = 4294967296;

function polar(hash: number, radius: number) {
  const angle = (hash / TWO32) * Math.PI * 2 - Math.PI / 2; // 0 at the top, clockwise
  return [C + radius * Math.cos(angle), C + radius * Math.sin(angle)] as const;
}

type Change = { label: string; ringMoved: number; moduloMoved: number } | null;

const WRITEUP = [
  {
    name: "Why not hash mod N?",
    complexity: "O(1) lookup, but ~(N−1)/N of keys move",
    body: "Hashing a key and taking it mod the server count is the obvious way to spread load, and it is perfectly even. The trouble is resizing: change N and almost every key maps somewhere new, so a cache goes cold all at once or a store has to reshuffle nearly all of its data. Add a fifth server above and watch the modulo number.",
  },
  {
    name: "The ring",
    complexity: "O(log(N·V)) lookup by binary search",
    body: "Servers and keys hash onto the same circle, and a key belongs to the first server point clockwise from it. Adding a server only takes over the arcs just before its points, so about 1/N of keys move and every other key stays put. Lookup is a binary search over the sorted points. This is the scheme behind Amazon's Dynamo paper, Cassandra's token ring and memcached clients such as ketama.",
  },
  {
    name: "Virtual nodes",
    complexity: "O(N·V) memory buys an even spread",
    body: "With one point per server, arcs are uneven and one server can end up with twice its share. Giving each server many points (virtual nodes) averages the arcs out, so the busiest server lands close to the average, and when a server leaves its load scatters across all the others instead of landing on one neighbor. Switch between 1, 8 and 64 to see the spread tighten.",
  },
];

export default function HashRingLab() {
  // server count and virtual nodes can come from a shared link (?servers=5&vnodes=64)
  const urlCount = useUrlNumber("servers", 2, ALL_SERVERS.length);
  const urlVnodes = useUrlNumber("vnodes", 1, 64);
  const [countChoice, setCount] = useState<number | null>(null);
  const [vnodesChoice, setVnodes] = useState<number | null>(null);
  const count = countChoice ?? (urlCount === null ? 4 : Math.round(urlCount));
  const vnodes = vnodesChoice ?? (urlVnodes !== null && VNODE_CHOICES.includes(urlVnodes) ? urlVnodes : 8);
  const [change, setChange] = useState<Change>(null);
  const [movedDots, setMovedDots] = useState<Set<number>>(new Set());
  // The key dots are decoration: draw them once the browser is idle, so they
  // don't add to the work the first page load has to finish.
  const [showDots, setShowDots] = useState(false);
  useEffect(() => {
    const show = () => setShowDots(true);
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(show, { timeout: 2000 });
      return () => window.cancelIdleCallback(id);
    }
    const id = window.setTimeout(show, 300);
    return () => window.clearTimeout(id);
  }, []);

  const servers = useMemo(() => ALL_SERVERS.slice(0, count), [count]);
  const ring = useMemo(() => buildRing(servers, vnodes), [servers, vnodes]);

  const owners = useMemo(() => KEY_HASHES.map((h) => ringOwner(ring, h)), [ring]);

  const load = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const s of servers) counts[s] = 0;
    for (const o of owners) counts[o]++;
    const avg = KEY_COUNT / servers.length;
    const max = Math.max(...Object.values(counts));
    return { counts, avg, maxOverAvg: max / avg, max };
  }, [owners, servers]);

  // Compare the new layout with the previous one: keys that changed owner.
  const apply = (nextCount: number, nextVnodes: number, label: string) => {
    const oldServers = servers;
    const newServers = ALL_SERVERS.slice(0, nextCount);
    const oldRing = ring;
    const newRing = buildRing(newServers, nextVnodes);
    let ringMoved = 0;
    let moduloMoved = 0;
    const dots = new Set<number>();
    KEY_HASHES.forEach((h, i) => {
      if (ringOwner(oldRing, h) !== ringOwner(newRing, h)) {
        ringMoved++;
        if (i < DOTS) dots.add(i);
      }
      if (moduloOwner(oldServers, h) !== moduloOwner(newServers, h)) moduloMoved++;
    });
    setCount(nextCount);
    setVnodes(nextVnodes);
    setMovedDots(dots);
    setChange({
      label,
      ringMoved,
      moduloMoved: nextCount === count ? 0 : moduloMoved,
    });
  };

  const pct = (n: number) => `${((100 * n) / KEY_COUNT).toFixed(1)}%`;

  return (
    <section id="hashing" className="relative py-20 sm:py-28">
      <div className="relative mx-auto max-w-6xl px-6 lg:px-8">
        <SectionHeading label="Lab" title="Consistent Hashing, Live" />

        <p className="mx-auto mb-10 max-w-2xl text-center text-base leading-relaxed text-slate-400">
          {KEY_COUNT.toLocaleString("en-US")} keys spread over a hash ring. Add or remove a server
          and see how few keys move, next to what plain hash-mod-N would do.
        </p>

        <motion.div
          initial={{ y: 20 }}
          whileInView={{ y: 0 }}
          viewport={{ once: true, margin: "-80px" }}
          transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
          className="grid gap-8 rounded-2xl border border-white/[0.06] bg-gradient-to-br from-white/[0.03] to-transparent p-5 sm:p-7 lg:grid-cols-[auto_1fr]"
        >
          {/* ring */}
          <div className="mx-auto w-full max-w-[320px]">
            <svg
              viewBox={`0 0 ${SIZE} ${SIZE}`}
              className="h-auto w-full"
              role="img"
              aria-label={`Hash ring with ${count} servers, ${vnodes} virtual nodes each. Dots are keys colored by the server that owns them.`}
            >
              <circle cx={C} cy={C} r={R} fill="none" stroke="rgba(148,163,184,0.18)" strokeWidth={1} />
              {/* server points (virtual nodes) */}
              {ring.map((p, i) => {
                const [x1, y1] = polar(p.hash, R - 9);
                const [x2, y2] = polar(p.hash, R + 9);
                return (
                  <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke={COLORS[p.node]}
                    strokeWidth={vnodes > 8 ? 1 : 2.5} strokeLinecap="round" opacity={0.9} />
                );
              })}
              {/* a sample of keys, inside the ring */}
              {showDots && KEY_HASHES.slice(0, DOTS).map((h, i) => {
                const [x, y] = polar(h, R - 26 - (i % 4) * 7);
                const moved = movedDots.has(i);
                return (
                  <circle key={i} cx={x} cy={y} r={moved ? 3.2 : 2.2} fill={COLORS[owners[i]]}
                    stroke={moved ? "#ffffff" : "none"} strokeWidth={moved ? 1 : 0} opacity={moved ? 1 : 0.75} />
                );
              })}
              <text x={C} y={C - 6} textAnchor="middle" className="fill-slate-300 font-mono" fontSize={13}>
                {count} servers
              </text>
              <text x={C} y={C + 12} textAnchor="middle" className="fill-slate-500 font-mono" fontSize={10}>
                {vnodes} vnode{vnodes > 1 ? "s" : ""} each
              </text>
            </svg>
            <p className="mt-2 text-center font-mono text-[10px] text-slate-500">
              outlined dots moved in the last change
            </p>
          </div>

          {/* controls and numbers */}
          <div className="min-w-0 space-y-6">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => apply(count + 1, vnodes, `Added server ${ALL_SERVERS[count]}`)}
                disabled={count >= ALL_SERVERS.length}
                className="inline-flex items-center gap-2 rounded-lg border border-cyan-400/30 px-4 py-2 text-sm font-medium text-cyan-300 transition-colors hover:bg-cyan-400/10 disabled:opacity-40"
              >
                <Plus size={14} /> Add server
              </button>
              <button
                type="button"
                onClick={() => apply(count - 1, vnodes, `Removed server ${ALL_SERVERS[count - 1]}`)}
                disabled={count <= 2}
                className="inline-flex items-center gap-2 rounded-lg border border-white/10 px-4 py-2 text-sm font-medium text-slate-300 transition-colors hover:bg-white/[0.05] disabled:opacity-40"
              >
                <Minus size={14} /> Remove server
              </button>
              <div className="flex items-center gap-1 rounded-lg border border-white/10 p-1" role="group" aria-label="Virtual nodes per server">
                <span className="px-2 text-xs text-slate-500">vnodes</span>
                {VNODE_CHOICES.map((v) => (
                  <button
                    key={v}
                    type="button"
                    aria-pressed={vnodes === v}
                    onClick={() => v !== vnodes && apply(count, v, `Switched to ${v} vnode${v > 1 ? "s" : ""} per server`)}
                    className={`rounded-md px-3 py-1 font-mono text-xs transition-colors ${
                      vnodes === v ? "bg-cyan-400/15 text-cyan-300" : "text-slate-400 hover:text-white"
                    }`}
                  >
                    {v}
                  </button>
                ))}
              </div>
            </div>

            {/* what the last change cost */}
            <div className="rounded-xl border border-white/[0.06] bg-black/20 p-4" aria-live="polite">
              {change ? (
                <>
                  <div className="mb-3 text-sm text-slate-300">{change.label}</div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <div className="font-mono text-2xl font-bold text-cyan-300 tabular-nums">{pct(change.ringMoved)}</div>
                      <div className="mt-1 text-xs text-slate-500">of keys moved on the ring</div>
                    </div>
                    <div>
                      <div className="font-mono text-2xl font-bold text-red-300 tabular-nums">
                        {change.moduloMoved ? pct(change.moduloMoved) : "n/a"}
                      </div>
                      <div className="mt-1 text-xs text-slate-500">
                        {change.moduloMoved ? "would move with hash mod N" : "mod N has no vnodes"}
                      </div>
                    </div>
                  </div>
                </>
              ) : (
                <div className="text-sm text-slate-400">
                  Add or remove a server to see how many of the {KEY_COUNT.toLocaleString("en-US")} keys change owner.
                </div>
              )}
            </div>

            {/* load per server */}
            <div>
              <div className="mb-2 flex items-baseline justify-between">
                <span className="text-sm text-slate-300">Keys per server</span>
                <span className="font-mono text-xs text-slate-500">
                  busiest = <span className="text-cyan-300">{load.maxOverAvg.toFixed(2)}×</span> average
                </span>
              </div>
              <div className="space-y-1.5">
                {servers.map((s) => (
                  <div key={s} className="flex items-center gap-3">
                    <span className="w-4 font-mono text-xs" style={{ color: COLORS[s] }}>{s}</span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/[0.05]">
                      <div
                        className="h-full rounded-full transition-[width] duration-500"
                        style={{ width: `${(100 * load.counts[s]) / load.max}%`, background: COLORS[s] }}
                      />
                    </div>
                    <span className="w-12 text-right font-mono text-[11px] tabular-nums text-slate-400">
                      {load.counts[s].toLocaleString("en-US")}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </motion.div>

        <CodeDrawer id="hashing" tabs={[{ label: "Ring lookup", names: ["buildRing", "ringOwner"] }, { label: "FNV-1a hash", names: ["fnv1a"] }, { label: "Hash mod N", names: ["moduloOwner"] }]}>
          <ShareLink section="hashing" params={{ servers: count, vnodes }} />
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
