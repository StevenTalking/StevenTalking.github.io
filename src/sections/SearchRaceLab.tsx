"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Flag, Shuffle } from "lucide-react";
import CodeDrawer from "@/components/CodeDrawer";
import Explainers from "@/components/Explainers";
import ShareLink from "@/components/ShareLink";
import { useUrlParam } from "@/hooks/useUrlParam";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { buildGraph, createBidirectional, createSearch, runToEnd, type Algorithm, type Graph, type SearchState } from "@/lib/pathfinding";
import { mulberry32 } from "@/lib/simulations";

const ALGOS: { id: Algorithm; name: string; color: string }[] = [
  { id: "dijkstra", name: "Dijkstra", color: "#22d3ee" },
  { id: "astar", name: "A*", color: "#fbbf24" },
  { id: "bidirectional", name: "Bidirectional", color: "#a78bfa" },
  { id: "greedy", name: "Greedy best-first", color: "#fb7185" },
  { id: "bfs", name: "BFS", color: "#94a3b8" },
];
const byId = (id: Algorithm) => ALGOS.find((a) => a.id === id)!;
const isAlgo = (v: string | null): v is Algorithm => !!v && ALGOS.some((a) => a.id === v);

const GW = 360;
const GH = 300;
const NODES = 120;
const STEPS_PER_SEC = 28;

type Race = { G: Graph; s: number; t: number; best: number; hot: { x: number; y: number; r: number }[] };

/** A graph with two congested areas, and a start and goal on opposite sides. */
function makeRace(seed: number): Race {
  const rand = mulberry32(seed);
  const hot = Array.from({ length: 2 }, () => ({ x: GW * (0.3 + rand() * 0.4), y: GH * (0.2 + rand() * 0.6), r: 55 + rand() * 30 }));
  const costAt = (x: number, y: number) =>
    1 + hot.reduce((s, h) => s + 2 * Math.exp(-((x - h.x) ** 2 + (y - h.y) ** 2) / (2 * h.r * h.r)), 0);
  const G = buildGraph(NODES, { x: 14, y: 14, w: GW - 28, h: GH - 28 }, rand, 4, costAt);
  const near = (x: number, y: number) => {
    let best = -1;
    let bd = Infinity;
    for (let v = 0; v < G.n; v++) {
      const d = (G.x[v] - x) ** 2 + (G.y[v] - y) ** 2;
      if (d < bd) {
        bd = d;
        best = v;
      }
    }
    return best;
  };
  let s = near(GW * 0.08, GH * (0.2 + rand() * 0.6));
  let t = near(GW * 0.92, GH * (0.2 + rand() * 0.6));
  if (G.comp[s] !== G.comp[t]) {
    // fall back to the two farthest-apart nodes of the start's component
    const same = Array.from({ length: G.n }, (_, v) => v).filter((v) => G.comp[v] === G.comp[s]);
    s = same.reduce((a, b) => (G.x[b] < G.x[a] ? b : a));
    t = same.reduce((a, b) => (G.x[b] > G.x[a] ? b : a));
  }
  return { G, s, t, best: runToEnd(G, s, t, "dijkstra").cost, hot };
}

type Side = { algo: Algorithm; run: { state: SearchState; step: () => number }; finishedAt: number | null };
const start = (race: Race, algo: Algorithm): Side => ({
  algo,
  run: algo === "bidirectional" ? createBidirectional(race.G, race.s, race.t) : createSearch(race.G, race.s, race.t, algo),
  finishedAt: null,
});

function draw(canvas: HTMLCanvasElement, race: Race, side: Side) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cw = canvas.clientWidth;
  const ch = canvas.clientHeight;
  if (canvas.width !== Math.round(cw * dpr)) {
    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(ch * dpr);
  }
  const ctx = canvas.getContext("2d")!;
  const sc = Math.min(cw / GW, ch / GH);
  ctx.setTransform(dpr * sc, 0, 0, dpr * sc, (dpr * (cw - GW * sc)) / 2, (dpr * (ch - GH * sc)) / 2);
  ctx.clearRect(-GW, -GH, GW * 3, GH * 3);
  const { G } = race;
  const st = side.run.state;
  const color = byId(side.algo).color;

  for (const h of race.hot) {
    const g = ctx.createRadialGradient(h.x, h.y, 0, h.x, h.y, h.r * 1.4);
    g.addColorStop(0, "rgba(251,146,60,0.16)");
    g.addColorStop(1, "rgba(251,146,60,0)");
    ctx.fillStyle = g;
    ctx.fillRect(h.x - h.r * 1.4, h.y - h.r * 1.4, h.r * 2.8, h.r * 2.8);
  }
  ctx.lineWidth = 0.8;
  ctx.strokeStyle = "rgba(148,163,184,0.16)";
  ctx.beginPath();
  for (let a = 0; a < G.n; a++)
    for (const b of G.nbr[a]) if (b > a) {
      ctx.moveTo(G.x[a], G.y[a]);
      ctx.lineTo(G.x[b], G.y[b]);
    }
  ctx.stroke();
  // tree edges into settled nodes
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (let v = 0; v < G.n; v++) {
    if (st.settledAt[v] === -1) continue;
    const p = st.side && st.side[v] === 2 ? st.parentB![v] : st.parent[v];
    if (p >= 0) {
      ctx.moveTo(G.x[p], G.y[p]);
      ctx.lineTo(G.x[v], G.y[v]);
    }
  }
  ctx.stroke();
  ctx.globalAlpha = 1;
  for (let v = 0; v < G.n; v++) {
    const settled = st.settledAt[v] !== -1;
    ctx.fillStyle = settled ? color : "rgba(148,163,184,0.35)";
    ctx.beginPath();
    ctx.arc(G.x[v], G.y[v], settled ? 3 : 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
  if (st.done && st.path.length) {
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 3;
    ctx.lineJoin = "round";
    ctx.beginPath();
    st.path.forEach((v, i) => (i ? ctx.lineTo(G.x[v], G.y[v]) : ctx.moveTo(G.x[v], G.y[v])));
    ctx.stroke();
  }
  for (const [v, c] of [[race.s, "#34d399"], [race.t, "#fb7185"]] as const) {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(G.x[v], G.y[v], 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(3,7,18,0.9)";
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}

const WRITEUP = [
  {
    name: "Same graph, same route",
    complexity: "work = nodes settled",
    body: "Both searches get the identical graph, start and goal, and settle nodes at the same rate, so the one that finishes first did less work. Settling a node means its shortest distance is final and its roads get examined; it is the unit of cost for every search here, each one pop of a priority queue (or a FIFO queue for BFS).",
  },
  {
    name: "Optimal and fast",
    complexity: "A*: f = g + h, h admissible",
    body: "Dijkstra and A* always find the cheapest route. A* gets there settling far fewer nodes because its straight-line estimate steers it toward the goal, and since a road can never cost less than its length, the estimate never overshoots and the answer stays optimal. Bidirectional Dijkstra grows two smaller circles instead of one big one.",
  },
  {
    name: "Fast and wrong",
    complexity: "greedy: f = h, BFS: f = hops",
    body: "Greedy best-first only looks at the estimate, so it is usually the quickest to finish but walks straight into congestion and pays for it. BFS ignores cost entirely and finds the fewest roads, not the cheapest route. Race them against Dijkstra to see what each shortcut costs.",
  },
];

export default function SearchRaceLab() {
  const reduceMotion = usePrefersReducedMotion();
  const urlA = useUrlParam("race-a");
  const urlB = useUrlParam("race-b");
  const [aChoice, setAChoice] = useState<Algorithm | null>(null);
  const [bChoice, setBChoice] = useState<Algorithm | null>(null);
  const a = aChoice ?? (isAlgo(urlA) ? urlA : "dijkstra");
  const b = bChoice ?? (isAlgo(urlB) ? urlB : "astar");

  const [seed, setSeed] = useState(4);
  const [result, setResult] = useState<{ a: Side; b: Side } | null>(null);
  const [tick, setTick] = useState(0);
  const left = useRef<HTMLCanvasElement>(null);
  const right = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const race = useRef<Race | null>(null);
  const sides = useRef<{ a: Side; b: Side } | null>(null);
  const raf = useRef(0);
  const started = useRef(false);

  const paint = useCallback(() => {
    if (!race.current || !sides.current) return;
    if (left.current) draw(left.current, race.current, sides.current.a);
    if (right.current) draw(right.current, race.current, sides.current.b);
  }, []);

  const go = useCallback(
    (animate: boolean) => {
      cancelAnimationFrame(raf.current);
      if (!race.current) return;
      const r = race.current;
      const s = { a: start(r, a), b: start(r, b) };
      sides.current = s;
      setResult(null);
      let steps = 0;
      const stepBoth = () => {
        steps++;
        for (const side of [s.a, s.b]) {
          if (side.finishedAt !== null) continue;
          side.run.step();
          if (side.run.state.done) side.finishedAt = steps;
        }
        return s.a.finishedAt !== null && s.b.finishedAt !== null;
      };
      if (!animate) {
        while (!stepBoth());
        paint();
        setResult({ ...s });
        return;
      }
      let last = performance.now();
      let budget = 0;
      const frame = (now: number) => {
        budget += ((now - last) / 1000) * STEPS_PER_SEC;
        last = now;
        let over = false;
        while (budget >= 1 && !over) {
          budget--;
          over = stepBoth();
        }
        paint();
        setTick((x) => x + 1);
        if (over) setResult({ ...s });
        else raf.current = requestAnimationFrame(frame);
      };
      raf.current = requestAnimationFrame(frame);
    },
    [a, b, paint]
  );

  // a new graph for each seed; the race starts the first time the lab is on screen
  useEffect(() => {
    race.current = makeRace(seed);
    const el = wrapRef.current;
    if (!el) return;
    if (started.current) {
      go(!reduceMotion);
      return;
    }
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting || started.current) return;
      started.current = true;
      go(!reduceMotion);
    });
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf.current);
    };
  }, [seed, go, reduceMotion]);

  useEffect(() => {
    const onResize = () => paint();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [paint]);

  const live = sides.current;
  const best = race.current?.best ?? Infinity;
  const extra = (side: Side) => (side.run.state.done ? side.run.state.cost / best - 1 : NaN);
  const verdict = (() => {
    if (!result) return null;
    const A = result.a;
    const B = result.b;
    const name = (s: Side) => byId(s.algo).name;
    const cost = (s: Side) => (extra(s) < 0.005 ? "the cheapest route" : `a route ${Math.round(extra(s) * 100)}% dearer than the best`);
    if (A.algo === B.algo) return `Same algorithm on both sides: ${A.run.state.settledCount} nodes each. Pick two different ones.`;
    const [fast, slow] = A.run.state.settledCount <= B.run.state.settledCount ? [A, B] : [B, A];
    return `${name(fast)} found ${cost(fast)} after settling ${fast.run.state.settledCount} nodes. ${name(slow)} needed ${slow.run.state.settledCount} and found ${cost(slow)}.`;
  })();

  const panel = (key: "a" | "b", ref: React.RefObject<HTMLCanvasElement | null>, algo: Algorithm, set: (v: Algorithm) => void) => {
    const side = live?.[key];
    const done = side?.run.state.done;
    const won = result && side && side.run.state.settledCount < (key === "a" ? result.b : result.a).run.state.settledCount;
    return (
      <div className="min-w-0">
        <div className="mb-2 flex items-center justify-between gap-2">
          <select
            value={algo}
            onChange={(e) => set(e.target.value as Algorithm)}
            aria-label={key === "a" ? "Left search" : "Right search"}
            className="min-w-0 rounded-lg border border-white/10 bg-black/40 px-2 py-1.5 text-sm"
            style={{ color: byId(algo).color }}
          >
            {ALGOS.map((x) => (
              <option key={x.id} value={x.id} className="bg-slate-900 text-slate-200">
                {x.name}
              </option>
            ))}
          </select>
          {won && (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-emerald-400/10 px-2 py-0.5 font-mono text-[10px] text-emerald-300">
              <Flag size={11} /> fewer
            </span>
          )}
        </div>
        <canvas
          ref={ref}
          className="aspect-[6/5] w-full rounded-xl border border-white/[0.06] bg-black/30"
          role="img"
          aria-label={`${byId(algo).name}: ${side ? side.run.state.settledCount : 0} nodes settled${done ? ", finished" : ""}`}
        />
        <div className="mt-1.5 flex justify-between font-mono text-[11px] tabular-nums">
          <span className="text-slate-300">{side ? side.run.state.settledCount : 0} settled</span>
          <span className={side && done ? (extra(side) < 0.005 ? "text-emerald-300" : "text-rose-300") : "text-slate-500"}>
            {side && done ? (extra(side) < 0.005 ? "best route" : `+${Math.round(extra(side) * 100)}% cost`) : "searching…"}
          </span>
        </div>
      </div>
    );
  };

  return (
    <div>
      <p className="mb-5 max-w-3xl text-sm leading-relaxed text-slate-400">
        Two shortest-path searches race on the same graph from the same start to the same goal, settling nodes at the
        same rate. The orange haze is congestion, where roads cost up to three times their length. Pick any two.
      </p>
      <div
        ref={wrapRef}
        data-tick={tick}
        className="rounded-2xl border border-white/[0.06] bg-gradient-to-br from-white/[0.03] to-transparent p-4 sm:p-6"
      >
        <div className="grid grid-cols-2 gap-3 sm:gap-5">
          {panel("a", left, a, setAChoice)}
          {panel("b", right, b, setBChoice)}
        </div>
        <p className="mt-3 min-h-[2.5rem] text-sm leading-relaxed text-slate-300" aria-live="polite">
          {verdict ?? "Racing…"}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => go(!reduceMotion)}
            className="inline-flex items-center gap-2 rounded-lg border border-cyan-400/40 bg-cyan-400/10 px-3.5 py-2 text-sm text-cyan-100 transition-colors hover:bg-cyan-400/20"
          >
            <Flag size={14} /> Race again
          </button>
          <button
            type="button"
            onClick={() => setSeed((x) => x + 1)}
            className="inline-flex items-center gap-2 rounded-lg border border-white/10 px-3.5 py-2 text-sm text-slate-300 transition-colors hover:bg-white/[0.05]"
          >
            <Shuffle size={14} /> New map
          </button>
        </div>
      </div>

      <CodeDrawer
        id="race"
        tabs={[
          { label: "One search, five rules", names: ["createSearch"] },
          { label: "Bidirectional", names: ["createBidirectional"] },
          { label: "Priority queue", names: ["MinHeap"] },
        ]}
      >
        <ShareLink section="race" params={{ "race-a": a, "race-b": b }} />
      </CodeDrawer>
      <Explainers items={WRITEUP} />
    </div>
  );
}
