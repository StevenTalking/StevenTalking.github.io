"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Play, Shuffle } from "lucide-react";
import { buildGraph, createSearch, runToEnd, type Algorithm, type Graph, type SearchState } from "@/lib/pathfinding";
import { mulberry32 } from "@/lib/simulations";

// The hero background is a real shortest-path search. A random geometric graph
// (blue-noise points, 4 nearest neighbours each) is searched twice for the same
// route: first with Dijkstra, which grows outward in every direction, then with
// A*, which uses the straight-line distance to the target to steer. Every glowing
// edge is a node the algorithm actually settled, in the order it settled it.

const SETTLE_PER_SEC = 85;
const PATH_MS = 900;
const HOLD_MS = 2200;
const FADE_MS = 800;
const ALGO_LABEL: Record<Algorithm, string> = { dijkstra: "Dijkstra", astar: "A*" };
const ALGO_LINE: Record<Algorithm, string> = {
  dijkstra: "grows outward in every direction, cheapest first",
  astar: "steers toward the target with a straight-line estimate",
};

type Phase = "search" | "path" | "hold" | "fade";
type Panel = {
  algo: Algorithm;
  nodes: number;
  edges: number;
  explored: number;
  frontier: number;
  hops: number;
  cost: number;
  compare: { dijkstra?: number; astar?: number };
  running: boolean;
};

// indigo → cyan → mint, by distance from the source
const STOPS: [number, number, number][] = [
  [99, 102, 241],
  [34, 211, 238],
  [94, 234, 212],
];
function ramp(t: number, a: number) {
  const x = Math.min(Math.max(t, 0), 1) * (STOPS.length - 1);
  const i = Math.min(Math.floor(x), STOPS.length - 2);
  const f = x - i;
  const c = STOPS[i].map((v, k) => Math.round(v + (STOPS[i + 1][k] - v) * f));
  return `rgba(${c[0]},${c[1]},${c[2]},${a})`;
}

function makeSprite(rgb: string, size = 64) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!;
  const h = size / 2;
  const grad = g.createRadialGradient(h, h, 0, h, h, h);
  grad.addColorStop(0, `rgba(${rgb},0.9)`);
  grad.addColorStop(0.2, `rgba(${rgb},0.35)`);
  grad.addColorStop(0.55, `rgba(${rgb},0.08)`);
  grad.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return c;
}

export default function PathfindingBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const control = useRef({ paused: false, newRoute: () => {} });
  const [panel, setPanel] = useState<Panel | null>(null);
  const [paused, setPaused] = useState(false);
  const [animated, setAnimated] = useState(true);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const rand = mulberry32(20261221);
    const glowCyan = makeSprite("34,211,238");
    const glowAmber = makeSprite("251,191,36");

    let W = 0;
    let H = 0;
    let dpr = 1;
    let G: Graph;
    let edgeCount = 0;
    let staticLayer: HTMLCanvasElement;
    let trail: HTMLCanvasElement;
    let tctx: CanvasRenderingContext2D;

    let source = 0;
    let target = 0;
    let algo: Algorithm = "dijkstra";
    let run: ReturnType<typeof createSearch>;
    let st: SearchState;
    let scale = 1; // distance used to normalise colours
    let phase: Phase = "search";
    let phaseStart = 0;
    let budget = 0;
    let last = 0;
    let lastPanel = 0;
    let compare: Panel["compare"] = {};
    let raf = 0;
    let running = false;
    let onScreen = true;
    let staticMode = false;
    let ready = false;

    const isPhone = () => W < 768;

    function layer() {
      const c = document.createElement("canvas");
      c.width = W * dpr;
      c.height = H * dpr;
      const g = c.getContext("2d")!;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      return c;
    }

    function build() {
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      W = window.innerWidth;
      H = canvas!.parentElement?.clientHeight || window.innerHeight;
      canvas!.width = W * dpr;
      canvas!.height = H * dpr;
      canvas!.style.width = `${W}px`;
      canvas!.style.height = `${H}px`;
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);

      // On wide screens the graph lives right of the text column, so the search
      // never runs underneath the words. Phones get the full width (still frame).
      const text = canvas!.closest("section")?.querySelector("[data-hero-text]");
      const textRight = text ? text.getBoundingClientRect().right : W * 0.45;
      const x0 = isPhone() ? 0 : Math.min(Math.max(W * 0.4, textRight + 40), W * 0.6);
      const rect = { x: x0, y: -10, w: W - x0 + 10, h: H + 20 };
      const n = Math.round(Math.min(460, Math.max(130, (rect.w * rect.h) / 2400)));
      G = buildGraph(n, rect, rand);
      edgeCount = G.nbr.reduce((s, a) => s + a.length, 0) / 2;

      // static layer: hairline edges and quiet nodes, drawn once
      staticLayer = layer();
      const s = staticLayer.getContext("2d")!;
      s.lineWidth = 1;
      s.strokeStyle = "rgba(148,163,184,0.075)";
      s.beginPath();
      for (let u = 0; u < G.n; u++)
        for (const v of G.nbr[u]) if (v > u) {
          s.moveTo(G.x[u], G.y[u]);
          s.lineTo(G.x[v], G.y[v]);
        }
      s.stroke();
      s.fillStyle = "rgba(203,213,225,0.32)";
      for (let u = 0; u < G.n; u++) {
        s.beginPath();
        s.arc(G.x[u], G.y[u], 1.25, 0, Math.PI * 2);
        s.fill();
      }
      trail = layer();
      tctx = trail.getContext("2d")!;
    }

    // Pick a far-apart pair in the open part of the hero (right side on desktop).
    function pickPair() {
      const minX = isPhone() ? 0.08 * W : G.x.reduce((m, v) => Math.min(m, v), W) + 0.06 * W;
      // keep both ends clear of the caption panel (bottom right on desktop)
      const underPanel = (v: number) => !isPhone() && G.x[v] > W * 0.97 - 350 && G.y[v] > H * 0.91 - 300;
      const inZone = (v: number) =>
        G.x[v] > minX && G.x[v] < W * 0.97 && G.y[v] > H * 0.14 && G.y[v] < H * 0.88 && !underPanel(v);
      const zone: number[] = [];
      for (let v = 0; v < G.n; v++) if (inZone(v)) zone.push(v);
      const span = Math.min(W - minX, H);
      for (let tries = 0; tries < 200; tries++) {
        const a = zone[Math.floor(rand() * zone.length)];
        const b = zone[Math.floor(rand() * zone.length)];
        if (a === b || G.comp[a] !== G.comp[b]) continue;
        if (Math.hypot(G.x[a] - G.x[b], G.y[a] - G.y[b]) < span * 0.55) continue;
        source = a;
        target = b;
        scale = Math.hypot(G.x[a] - G.x[b], G.y[a] - G.y[b]) * 1.15;
        return;
      }
      source = zone[0];
      target = zone[zone.length - 1];
      scale = Math.hypot(G.x[source] - G.x[target], G.y[source] - G.y[target]) * 1.15;
    }

    function drawSettled(u: number) {
      const p = st.parent[u];
      const t = st.g[u] / scale;
      if (p !== -1) {
        tctx.strokeStyle = ramp(t, 0.85);
        tctx.lineWidth = 1.4;
        tctx.beginPath();
        tctx.moveTo(G.x[p], G.y[p]);
        tctx.lineTo(G.x[u], G.y[u]);
        tctx.stroke();
      }
      tctx.globalCompositeOperation = "lighter";
      tctx.globalAlpha = 0.55;
      tctx.drawImage(glowCyan, G.x[u] - 9, G.y[u] - 9, 18, 18);
      tctx.globalAlpha = 1;
      tctx.globalCompositeOperation = "source-over";
      tctx.fillStyle = ramp(t, 1);
      tctx.beginPath();
      tctx.arc(G.x[u], G.y[u], 1.9, 0, Math.PI * 2);
      tctx.fill();
    }

    function startRun(a: Algorithm, now: number) {
      algo = a;
      run = createSearch(G, source, target, algo);
      st = run.state;
      tctx.clearRect(0, 0, W, H);
      phase = "search";
      phaseStart = now;
      budget = 0;
    }

    function newRoute(now: number) {
      pickPair();
      compare = {};
      startRun("dijkstra", now);
    }

    function pathPoint(frac: number): [number, number] {
      const P = st.path;
      const seg = frac * (P.length - 1);
      const i = Math.min(Math.floor(seg), P.length - 2);
      const f = seg - i;
      return [G.x[P[i]] + (G.x[P[i + 1]] - G.x[P[i]]) * f, G.y[P[i]] + (G.y[P[i + 1]] - G.y[P[i]]) * f];
    }

    function drawPath(frac: number) {
      const P = st.path;
      if (P.length < 2) return;
      const [ex, ey] = pathPoint(frac);
      const upto = Math.floor(frac * (P.length - 1));
      const trace = () => {
        ctx!.beginPath();
        ctx!.moveTo(G.x[P[0]], G.y[P[0]]);
        for (let i = 1; i <= upto; i++) ctx!.lineTo(G.x[P[i]], G.y[P[i]]);
        ctx!.lineTo(ex, ey);
      };
      ctx!.lineCap = "round";
      ctx!.lineJoin = "round";
      ctx!.globalCompositeOperation = "lighter";
      trace();
      ctx!.strokeStyle = "rgba(251,191,36,0.16)";
      ctx!.lineWidth = 9;
      ctx!.stroke();
      trace();
      ctx!.strokeStyle = "rgba(251,146,60,0.35)";
      ctx!.lineWidth = 4;
      ctx!.stroke();
      ctx!.globalCompositeOperation = "source-over";
      trace();
      ctx!.strokeStyle = "#fde68a";
      ctx!.lineWidth = 1.6;
      ctx!.stroke();
    }

    function drawMarker(v: number, rgb: string, now: number, pulse: boolean) {
      const x = G.x[v];
      const y = G.y[v];
      const r = 7 + (pulse ? Math.sin(now / 260) * 1.5 : 0);
      ctx!.globalCompositeOperation = "lighter";
      ctx!.drawImage(rgb === "amber" ? glowAmber : glowCyan, x - 22, y - 22, 44, 44);
      ctx!.globalCompositeOperation = "source-over";
      ctx!.strokeStyle = rgb === "amber" ? "#fbbf24" : "#67e8f9";
      ctx!.lineWidth = 1.5;
      ctx!.beginPath();
      ctx!.arc(x, y, r, 0, Math.PI * 2);
      ctx!.stroke();
      ctx!.fillStyle = "#f8fafc";
      ctx!.beginPath();
      ctx!.arc(x, y, 2.6, 0, Math.PI * 2);
      ctx!.fill();
    }

    function compose(now: number, trailAlpha: number, pathFrac: number, comet: number) {
      ctx!.clearRect(0, 0, W, H);
      ctx!.drawImage(staticLayer, 0, 0, W, H);
      ctx!.globalAlpha = trailAlpha;
      ctx!.drawImage(trail, 0, 0, W, H);
      // frontier: reached but not yet settled
      if (phase === "search") {
        ctx!.fillStyle = "rgba(255,255,255,0.85)";
        for (let v = 0; v < G.n; v++) {
          if (st.g[v] < Infinity && st.settledAt[v] === -1) {
            ctx!.beginPath();
            ctx!.arc(G.x[v], G.y[v], 2.2, 0, Math.PI * 2);
            ctx!.fill();
          }
        }
      }
      if (pathFrac > 0) drawPath(pathFrac);
      ctx!.globalAlpha = 1;
      if (comet >= 0 && st.path.length > 1) {
        const [cx, cy] = pathPoint(comet);
        ctx!.globalCompositeOperation = "lighter";
        ctx!.drawImage(glowAmber, cx - 18, cy - 18, 36, 36);
        ctx!.globalCompositeOperation = "source-over";
      }
      drawMarker(source, "cyan", now, false);
      drawMarker(target, "amber", now, phase === "search");
    }

    function pushPanel(now: number, force = false) {
      if (!force && now - lastPanel < 200) return;
      lastPanel = now;
      setPanel({
        algo,
        nodes: G.n,
        edges: edgeCount,
        explored: st.settledCount,
        frontier: st.frontier,
        hops: Math.max(0, st.path.length - 1),
        cost: st.cost,
        compare: { ...compare },
        running: phase === "search",
      });
    }

    function tick(now: number) {
      if (!running) return;
      raf = requestAnimationFrame(tick);
      if (now - last < 1000 / 40) return;
      const dt = Math.min(now - last, 100);
      last = now;
      if (control.current.paused) {
        compose(now, 1, phase === "search" ? 0 : 1, -1);
        return;
      }
      const t = now - phaseStart;
      if (phase === "search") {
        budget += (dt / 1000) * SETTLE_PER_SEC;
        while (budget >= 1 && !st.done) {
          budget -= 1;
          const u = run.step();
          if (u !== -1) drawSettled(u);
        }
        if (st.done) {
          compare[algo] = st.settledCount;
          phase = "path";
          phaseStart = now;
        }
        compose(now, 1, 0, -1);
      } else if (phase === "path") {
        compose(now, 1, Math.min(t / PATH_MS, 1), -1);
        if (t >= PATH_MS) {
          phase = "hold";
          phaseStart = now;
        }
      } else if (phase === "hold") {
        compose(now, 1, 1, (t % 1400) / 1400);
        if (t >= HOLD_MS) {
          phase = "fade";
          phaseStart = now;
        }
      } else {
        const a = 1 - Math.min(t / FADE_MS, 1);
        compose(now, a, a > 0 ? 1 : 0, -1);
        if (t >= FADE_MS) {
          if (algo === "dijkstra") startRun("astar", now);
          else newRoute(now);
        }
      }
      pushPanel(now);
    }

    // A finished frame: used on phones, for reduced motion, and before motion starts.
    function drawStill(now: number) {
      const runA = runToEnd(G, source, target, "astar");
      run = createSearch(G, source, target, "dijkstra");
      st = run.state;
      algo = "dijkstra";
      tctx.clearRect(0, 0, W, H);
      while (!st.done) {
        const u = run.step();
        if (u === -1) break;
        drawSettled(u);
      }
      compare = { dijkstra: st.settledCount, astar: runA.settledCount };
      phase = "hold";
      compose(now, 1, 1, -1);
      pushPanel(now, true);
    }

    function start() {
      if (!ready || running || staticMode || !onScreen || document.hidden) return;
      running = true;
      last = performance.now();
      raf = requestAnimationFrame(tick);
    }
    function stop() {
      running = false;
      cancelAnimationFrame(raf);
    }

    function setup() {
      stop();
      build();
      pickPair();
      staticMode = reduceMotion || isPhone();
      setAnimated(!staticMode);
      drawStill(performance.now());
      if (!staticMode) {
        compare = {};
        startRun("dijkstra", performance.now());
      }
    }

    control.current.newRoute = () => {
      if (!ready) return;
      const now = performance.now();
      if (staticMode) {
        pickPair();
        drawStill(now);
      } else {
        newRoute(now);
        pushPanel(now, true);
      }
    };

    const io = new IntersectionObserver(([e]) => {
      onScreen = e.isIntersecting;
      if (onScreen) start();
      else stop();
    });
    io.observe(canvas);
    const onVis = () => (document.hidden ? stop() : start());
    document.addEventListener("visibilitychange", onVis);
    let resizeTimer = 0;
    const onResize = () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        if (!ready || Math.abs(window.innerWidth - W) < 2) return; // ignore mobile URL-bar height changes
        setup();
        start();
      }, 200);
    };
    window.addEventListener("resize", onResize);

    // Building the graph and the first frame waits until the page has loaded
    // and gone idle, so none of it competes with the first paint.
    const init = () => {
      setup();
      ready = true;
      start();
    };
    const hasIdle = typeof window.requestIdleCallback === "function";
    let kickoff = 0;
    const onLoad = () => {
      kickoff = hasIdle ? window.requestIdleCallback(init, { timeout: 2500 }) : window.setTimeout(init, 1200);
    };
    if (document.readyState === "complete") onLoad();
    else window.addEventListener("load", onLoad, { once: true });

    return () => {
      stop();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("load", onLoad);
      window.clearTimeout(resizeTimer);
      if (hasIdle) window.cancelIdleCallback(kickoff);
      else window.clearTimeout(kickoff);
    };
  }, []);

  const togglePause = () => {
    control.current.paused = !control.current.paused;
    setPaused(control.current.paused);
  };

  return (
    <div className="pointer-events-none absolute inset-0">
      {/* depth: a soft light behind the search area and a vignette at the edges */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 55% 60% at 72% 48%, rgba(56,189,248,0.10), transparent 70%), radial-gradient(ellipse 40% 45% at 85% 75%, rgba(251,191,36,0.05), transparent 70%)",
        }}
      />
      <canvas ref={canvasRef} className="absolute inset-0" aria-hidden="true" />
      {/* phones: the graph sits behind the text, so dim it for readability */}
      <div className="absolute inset-0 bg-[rgba(3,7,18,0.6)] md:hidden" />
      <div className="absolute inset-x-0 bottom-0 h-48 bg-gradient-to-t from-[rgb(3,7,18)] to-transparent" />

      {/* small screens: one line saying what the background is */}
      {panel && panel.compare.dijkstra !== undefined && panel.compare.astar !== undefined && (
        <p className="absolute inset-x-6 bottom-24 text-center font-mono text-[10px] leading-relaxed text-slate-500 lg:hidden">
          Behind this page: a real shortest-path search over {panel.nodes} nodes. Dijkstra settled{" "}
          {panel.compare.dijkstra} nodes, A* found the same path settling {panel.compare.astar}.
        </p>
      )}

      {/* what is running, with real numbers */}
      {panel && (
        <div className="pointer-events-auto absolute bottom-[9%] right-[3%] hidden w-[320px] lg:block">
          <div
            className="rounded-2xl border border-white/[0.08] p-4 font-mono shadow-2xl"
            style={{ background: "rgba(3,7,18,0.72)", backdropFilter: "blur(14px)" }}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-[10px] uppercase tracking-[0.22em] text-slate-400">
                <span className="relative flex h-2 w-2">
                  {animated && !paused && (
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-300 opacity-60" />
                  )}
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-amber-300" />
                </span>
                {animated ? (paused ? "Paused" : "Live") : "Result"} · shortest path
              </div>
              <div className="flex gap-1">
                {animated && (
                  <button
                    type="button"
                    onClick={togglePause}
                    className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-white/[0.06] hover:text-white"
                    aria-label={paused ? "Resume the background search" : "Pause the background search"}
                  >
                    {paused ? <Play size={13} /> : <Pause size={13} />}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => control.current.newRoute()}
                  className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-white/[0.06] hover:text-white"
                  aria-label="Pick a new route"
                >
                  <Shuffle size={13} />
                </button>
              </div>
            </div>

            <div className="mt-3 text-[15px] font-semibold text-white">{ALGO_LABEL[panel.algo]}</div>
            <div className="mt-0.5 font-sans text-[12px] leading-snug text-slate-400">{ALGO_LINE[panel.algo]}</div>

            <div className="mt-3 grid grid-cols-3 gap-2 text-[10px] uppercase tracking-widest text-slate-500">
              <div>
                <div className="text-[15px] font-bold normal-case tracking-normal text-cyan-300 tabular-nums">{panel.explored}</div>
                explored
              </div>
              <div>
                <div className="text-[15px] font-bold normal-case tracking-normal text-slate-200 tabular-nums">
                  {panel.running ? panel.frontier : panel.hops}
                </div>
                {panel.running ? "frontier" : "hops"}
              </div>
              <div>
                <div className="text-[15px] font-bold normal-case tracking-normal text-amber-300 tabular-nums">
                  {Number.isFinite(panel.cost) ? Math.round(panel.cost) : "…"}
                </div>
                cost (px)
              </div>
            </div>

            {panel.compare.dijkstra !== undefined && panel.compare.astar !== undefined && (
              <div className="mt-3 border-t border-white/[0.06] pt-2.5 font-sans text-[12px] leading-snug text-slate-400">
                Same route: Dijkstra settled <span className="text-slate-200">{panel.compare.dijkstra}</span> nodes,
                A* only <span className="text-slate-200">{panel.compare.astar}</span>. Same cost, less work.
              </div>
            )}
            <div className="mt-2 text-[10px] text-slate-600">
              {panel.nodes} nodes · {panel.edges} edges · k-nearest-neighbour graph
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
