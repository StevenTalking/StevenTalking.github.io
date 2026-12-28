"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Pause, Play, Shuffle } from "lucide-react";
import {
  buildGraph,
  closeEdgesCrossing,
  reopenEdges,
  type ClosedEdge,
  createBidirectional,
  createSearch,
  runToEnd,
  type Algorithm,
  type QueueEntry,
  type Graph,
  type SearchState,
} from "@/lib/pathfinding";
import { mulberry32 } from "@/lib/simulations";

// The hero background is a real shortest-path search. A random geometric graph
// (blue-noise points, 4 nearest neighbours each) sits over a congestion field:
// an edge costs its length times the congestion where it runs, so the best
// route bends around the warm zones. Each route is solved five times: BFS,
// Dijkstra, bidirectional Dijkstra, A* and greedy best-first. Every lit edge is
// a node the algorithm actually settled, in the order it settled it. BFS and
// greedy are fast but blind to cost, so their route is drawn dimmer over a
// dashed trace of the true best route. Two colours only: cyan for the search, amber for the route.

const ORDER: Algorithm[] = ["bfs", "dijkstra", "bidirectional", "astar", "greedy"];
const OPTIMAL: Record<Algorithm, boolean> = { bfs: false, dijkstra: true, bidirectional: true, astar: true, greedy: false };
const SETTLE_PER_SEC = 90;
const PATH_MS = 1500;
const HOLD_MS = 2600;
const FADE_MS = 1200;
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const ALGO_LABEL: Record<Algorithm, string> = {
  bfs: "Breadth-first search",
  greedy: "Greedy best-first",
  dijkstra: "Dijkstra",
  bidirectional: "Bidirectional Dijkstra",
  astar: "A* search",
};

type Phase = "search" | "path" | "hold" | "fade";
type Panel = {
  algo: Algorithm;
  nodes: number;
  explored: number;
  frontier: number;
  hops: number;
  cost: number;
  scores: Partial<Record<Algorithm, number>>;
  /** extra cost over the best route, as a fraction (0 = optimal) */
  extra: Partial<Record<Algorithm, number>>;
  running: boolean;
  /** step-through mode: the next nodes in the priority queue, and the node just settled */
  queue: QueueEntry[];
  last: { id: number; key: number } | null;
  /** bidirectional only: best complete route found so far */
  mu: number;
  /** pick-your-own-route: what the next click sets */
  picking: "start" | "goal" | null;
};
// what the priority-queue key means for each search
const QUEUE_SIZE = 6;

// forward search: indigo → cyan → mint by cost from the source
const FWD: [number, number, number][] = [
  [34, 211, 238],
  [56, 189, 248],
  [103, 232, 249],
];
// backward search (bidirectional, from the target): violet → orchid
const BWD: [number, number, number][] = [
  [56, 189, 248],
  [125, 211, 252],
  [165, 243, 252],
];
function ramp(stops: [number, number, number][], t: number, a: number) {
  const x = Math.min(Math.max(t, 0), 1) * (stops.length - 1);
  const i = Math.min(Math.floor(x), stops.length - 2);
  const f = x - i;
  const c = stops[i].map((v, k) => Math.round(v + (stops[i + 1][k] - v) * f));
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

/** One plain sentence about what the background is doing right now. */
function heroCaption(p: Panel): string {
  if (p.picking === "goal") return "Now pick where the route should end.";
  const name = ALGO_LABEL[p.algo];
  if (p.running) return `Live: ${name} is looking for the fastest route across this map, ${p.explored} stops checked so far.`;
  const bfs = p.scores.bfs;
  if (!OPTIMAL[p.algo]) {
    const more = Math.round(100 * (p.extra[p.algo] ?? 0));
    return more >= 1
      ? `${name} finished after ${p.explored} stops, but its route is ${more}% slower than the best one (dashed).`
      : `${name} finished after ${p.explored} stops and happened to find the best route.`;
  }
  const ratio = bfs && p.explored ? bfs / p.explored : 1;
  return ratio >= 1.3 && p.algo !== "bfs"
    ? `${name} found the fastest route, checking ${ratio.toFixed(1)}× fewer stops than a plain search.`
    : `${name} found the fastest route after checking ${p.explored} stops.`;
}

export default function PathfindingBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const veilRef = useRef<HTMLDivElement>(null);
  const control = useRef({
    paused: false,
    newRoute: () => {},
    step: () => {},
    routeLink: (): string => "",
    reopenRoads: () => {},
    roadMode: false,
  });
  const strokeRef = useRef<SVGPathElement>(null);
  // roadblocks: how many roads are closed, whether touch drags draw them, and a short note after a drag
  const [, setRoads] = useState(0);
  const [roadMode] = useState(false); // touch drags no longer draw roadblocks; mouse drags still do
  const [, setRoadNote] = useState("");
  const togglePauseRef = useRef(() => {});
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
    const glowViolet = makeSprite("125,211,252");
    const glowAmber = makeSprite("251,191,36");
    // a unit circle, stretched over the text block each frame, that erases most of the graph under the words
    const textClear = (() => {
      const g = canvas!.getContext("2d")!.createRadialGradient(0, 0, 0, 0, 0, 1);
      g.addColorStop(0, "rgba(0,0,0,0.9)");
      g.addColorStop(0.6, "rgba(0,0,0,0.75)");
      g.addColorStop(1, "rgba(0,0,0,0)");
      return g;
    })();

    let W = 0;
    let H = 0;
    let dpr = 1;
    let G: Graph;
    let staticLayer: HTMLCanvasElement;
    let trail: HTMLCanvasElement;
    let tctx: CanvasRenderingContext2D;
    let textBox = { x: 0, y: 0, w: 0, h: 0 };
    let nameBox = { x: 0, y: 0, w: 0, h: 0 };
    let panelBox: DOMRect | null = null;

    let source = 0;
    let target = 0;
    let algoIndex = 0;
    let algo: Algorithm = "dijkstra";
    let run: { state: SearchState; step: () => number; queue: (k: number) => QueueEntry[]; best?: () => number };
    let lastSettled: { id: number; key: number } | null = null;
    let picking: "start" | "goal" | null = null;
    let pickStart = -1;
    let hover = -1;
    let st: SearchState;
    let scale = 1;
    let phase: Phase = "search";
    let phaseStart = 0;
    let budget = 0;
    let last = 0;
    let lastPanel = 0;
    let scores: Panel["scores"] = {};
    let extra: Panel["extra"] = {};
    let optPath: number[] = [];
    let optCost = Infinity;
    let raf = 0;
    let running = false;
    let onScreen = true;
    let staticMode = false;
    let closed: ClosedEdge[] = [];
    let forceMotion = false; // the visitor pressed Play despite a reduce-motion setting
    let ready = false;

    const isPhone = () => W < 768;

    function layer() {
      const c = document.createElement("canvas");
      c.width = W * dpr;
      c.height = H * dpr;
      c.getContext("2d")!.setTransform(dpr, 0, 0, dpr, 0, 0);
      return c;
    }

    // Congestion field: a few soft hot spots. Cost multiplier is 1 to 3.
    let blobs: { x: number; y: number; r: number; k: number }[] = [];
    const congestion = (x: number, y: number) => {
      let s = 0;
      for (const b of blobs) s += b.k * Math.exp(-((x - b.x) ** 2 + (y - b.y) ** 2) / (b.r * b.r));
      return 1 + Math.min(2, s);
    };

    function measure() {
      const section = canvas!.closest("section");
      const sec = section?.getBoundingClientRect();
      const text = section?.querySelector("[data-hero-text]");
      if (text && sec) {
        const r = text.getBoundingClientRect();
        textBox = { x: r.left - sec.left, y: r.top - sec.top, w: r.width, h: r.height };
        const h1 = text.querySelector("h1")?.getBoundingClientRect();
        if (h1) nameBox = { x: h1.left - sec.left, y: h1.top - sec.top, w: h1.width, h: h1.height };
      }
      const p = section?.querySelector("[data-hero-panel]");
      if (p && sec && p.clientWidth > 0) {
        // the panel may not be filled in yet, so reserve its usual height
        const r = p.getBoundingClientRect();
        const h = Math.max(r.height, 90);
        panelBox = new DOMRect(r.left - sec.left, r.bottom - sec.top - h, r.width, h);
      } else panelBox = null;
      // a soft pool of shade behind the words, so the name reads over the graph
      if (veilRef.current) {
        const cx = textBox.x + textBox.w / 2;
        const cy = textBox.y + textBox.h / 2;
        veilRef.current.style.background = `radial-gradient(ellipse ${Math.round(textBox.w * 0.72)}px ${Math.round(
          textBox.h * 0.78
        )}px at ${Math.round(cx)}px ${Math.round(cy)}px, rgba(3,7,18,0.82) 0%, rgba(3,7,18,0.62) 45%, rgba(3,7,18,0) 100%)`;
      }
    }

    function build() {
      // phones draw at a lower resolution: the search runs every frame there, and pixels are the cost
      dpr = Math.min(window.devicePixelRatio || 1, window.innerWidth < 768 ? 1.25 : 1.5);
      W = window.innerWidth;
      H = canvas!.parentElement?.clientHeight || window.innerHeight;
      canvas!.width = W * dpr;
      canvas!.height = H * dpr;
      canvas!.style.width = `${W}px`;
      canvas!.style.height = `${H}px`;
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      measure();

      // Hot spots stay clear of the name, so the best route tends to pass behind it.
      const unit = Math.min(W, H);
      const ncx = nameBox.x + nameBox.w / 2;
      const ncy = nameBox.y + nameBox.h / 2;
      blobs = [];
      for (let tries = 0; blobs.length < (isPhone() ? 3 : 5) && tries < 200; tries++) {
        const b = { x: W * (0.08 + 0.84 * rand()), y: H * (0.15 + 0.75 * rand()), r: unit * (0.12 + 0.12 * rand()), k: 1 + rand() };
        if (Math.hypot(b.x - ncx, b.y - ncy) < b.r + Math.max(nameBox.w, nameBox.h) * 0.55) continue;
        blobs.push(b);
      }
      // the graph starts below the nav bar, so no route runs through the menu
      const navH = 72;
      const n = Math.round(Math.min(540, Math.max(140, (W * (H - navH)) / 2500)));
      G = buildGraph(n, { x: -10, y: navH, w: W + 20, h: H - navH + 10 }, rand, 4, congestion);

      closed = [];
      setRoads(0);
      drawStatic();
      trail = layer();
      tctx = trail.getContext("2d")!;
    }

    // static layer: congestion haze, hairline edges tinted by their cost, quiet nodes, closed roads
    function drawStatic() {
      staticLayer = layer();
      const s = staticLayer.getContext("2d")!;
      for (const b of blobs) {
        const g = s.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r * 1.3);
        g.addColorStop(0, `rgba(251,191,36,${(0.03 * b.k).toFixed(3)})`);
        g.addColorStop(0.5, `rgba(251,191,36,${(0.012 * b.k).toFixed(3)})`);
        g.addColorStop(1, "rgba(251,191,36,0)");
        s.fillStyle = g;
        s.fillRect(b.x - b.r * 1.3, b.y - b.r * 1.3, b.r * 2.6, b.r * 2.6);
      }
      s.lineWidth = 1;
      for (let u = 0; u < G.n; u++)
        for (let i = 0; i < G.nbr[u].length; i++) {
          const v = G.nbr[u][i];
          if (v < u) continue;
          const c = congestion((G.x[u] + G.x[v]) / 2, (G.y[u] + G.y[v]) / 2) - 1; // 0..2
          s.strokeStyle = c > 0.25 ? `rgba(251,191,36,${(0.03 + 0.025 * c).toFixed(3)})` : "rgba(148,163,184,0.045)";
          s.beginPath();
          s.moveTo(G.x[u], G.y[u]);
          s.lineTo(G.x[v], G.y[v]);
          s.stroke();
        }
      s.fillStyle = "rgba(203,213,225,0.16)";
      for (let u = 0; u < G.n; u++) {
        s.beginPath();
        s.arc(G.x[u], G.y[u], 1, 0, Math.PI * 2);
        s.fill();
      }
      // closed roads: a dashed red line with a bar across its middle
      s.lineWidth = 1.4;
      for (const { a, b } of closed) {
        s.strokeStyle = "rgba(251,113,133,0.8)";
        s.setLineDash([3, 4]);
        s.beginPath();
        s.moveTo(G.x[a], G.y[a]);
        s.lineTo(G.x[b], G.y[b]);
        s.stroke();
        s.setLineDash([]);
        const mx = (G.x[a] + G.x[b]) / 2;
        const my = (G.y[a] + G.y[b]) / 2;
        const len = Math.hypot(G.x[b] - G.x[a], G.y[b] - G.y[a]) || 1;
        const nx = (-(G.y[b] - G.y[a]) / len) * 5;
        const ny = ((G.x[b] - G.x[a]) / len) * 5;
        s.strokeStyle = "#fb7185";
        s.lineWidth = 2.2;
        s.beginPath();
        s.moveTo(mx - nx, my - ny);
        s.lineTo(mx + nx, my + ny);
        s.stroke();
        s.lineWidth = 1.4;
      }
    }

    // Endpoints sit off the words, the nav and the caption, and the route keeps clear of the name,
    // so the story plays out where it can be seen. On wide screens it stays right of the text.
    function pickPair() {
      const pad = 28;
      const top = H * (isPhone() ? 0.12 : 0.2);
      const bottom = H * (isPhone() ? 0.78 : 0.88);
      const inBox = (b: typeof textBox, x: number, y: number, m: number) =>
        x > b.x - m && x < b.x + b.w + m && y > b.y - m && y < b.y + b.h + m;
      const blocked = (v: number) => {
        const x = G.x[v];
        const y = G.y[v];
        // on wide screens keep the end markers off the words; phones have no room for that
        if (!isPhone() && inBox(textBox, x, y, pad)) return true;
        if (isPhone() && inBox(nameBox, x, y, 8)) return true;
        if (panelBox && x > panelBox.x - pad && x < panelBox.x + panelBox.width + pad && y > panelBox.y - pad) return true;
        return x < W * 0.05 || x > W * 0.95 || y < top || y > bottom;
      };
      // does the straight line a→b pass behind the name?
      const crossesName = (a: number, b: number) => {
        for (let i = 1; i < 24; i++) {
          const f = i / 24;
          if (inBox(nameBox, G.x[a] + (G.x[b] - G.x[a]) * f, G.y[a] + (G.y[b] - G.y[a]) * f, 30)) return true;
        }
        return false;
      };
      // Bidirectional search usually, but not always, settles fewer nodes than
      // Dijkstra. The background shows routes where the three line up in the
      // textbook order; the counts on the panel are still the real ones.
      // On wide screens it also prefers routes where BFS and greedy visibly pay
      // for ignoring traffic, so each of the five has a point to make.
      const textbook = (a: number, b: number) => {
        const dj = runToEnd(G, a, b, "dijkstra");
        const bi = runToEnd(G, a, b, "bidirectional").settledCount;
        const as = runToEnd(G, a, b, "astar").settledCount;
        if (!(dj.settledCount > bi && bi > as)) return 0;
        if (isPhone()) return 2;
        const bfs = runToEnd(G, a, b, "bfs").cost;
        const gr = runToEnd(G, a, b, "greedy").cost;
        return bfs > dj.cost * 1.04 && gr > dj.cost * 1.04 ? 2 : 1;
      };
      const right = textBox.x + textBox.w + 40;
      let zone: number[] = [];
      for (let v = 0; v < G.n; v++) if (!blocked(v)) zone.push(v);
      if (!isPhone()) {
        const side = zone.filter((v) => G.x[v] > right);
        if (side.length >= 40) zone = side;
      }
      const regionW = !isPhone() && zone.every((v) => G.x[v] > right) ? W - right : W;
      const want = Math.min(regionW, H) * (isPhone() ? 0.6 : 0.75);
      let best: [number, number, number] = [zone[0], zone[zone.length - 1], -1];
      let fallback: [number, number] | null = null;
      let checks = 0;
      for (let tries = 0; tries < 400; tries++) {
        const a = zone[Math.floor(rand() * zone.length)];
        const b = zone[Math.floor(rand() * zone.length)];
        if (a === b || G.comp[a] !== G.comp[b]) continue;
        const d = Math.hypot(G.x[a] - G.x[b], G.y[a] - G.y[b]);
        const score = d - (crossesName(a, b) ? W : 0); // strongly prefer routes that stay off the name
        if (score <= best[2]) continue;
        if (d >= want && score > 0 && checks < (isPhone() ? 3 : 12)) {
          checks++;
          const level = textbook(a, b);
          if (level === 1 && !fallback) fallback = [a, b];
          if (level < 2) continue;
          best = [a, b, score];
          fallback = null;
          break;
        }
        best = [a, b, score];
      }
      [source, target] = fallback ?? [best[0], best[1]];
      const opt = runToEnd(G, source, target, "dijkstra");
      optPath = opt.path;
      optCost = opt.cost;
      scale = Math.hypot(G.x[source] - G.x[target], G.y[source] - G.y[target]) * 1.6;
    }

    function drawSettled(u: number) {
      const back = st.side?.[u] === 2;
      const p = back ? st.parentB![u] : st.parent[u];
      const cost = back ? st.gB![u] : st.g[u];
      const t = cost / scale;
      const color = (a: number) => ramp(back ? BWD : FWD, t, a);
      if (p !== -1) {
        tctx.strokeStyle = color(0.3);
        tctx.lineWidth = 1.1;
        tctx.beginPath();
        tctx.moveTo(G.x[p], G.y[p]);
        tctx.lineTo(G.x[u], G.y[u]);
        tctx.stroke();
      }
      tctx.globalCompositeOperation = "lighter";
      tctx.globalAlpha = 0.16;
      tctx.drawImage(back ? glowViolet : glowCyan, G.x[u] - 8, G.y[u] - 8, 16, 16);
      tctx.globalAlpha = 1;
      tctx.globalCompositeOperation = "source-over";
      tctx.fillStyle = color(0.55);
      tctx.beginPath();
      tctx.arc(G.x[u], G.y[u], 1.3, 0, Math.PI * 2);
      tctx.fill();
    }

    function startRun(i: number, now: number) {
      algoIndex = i;
      algo = ORDER[i];
      run = algo === "bidirectional" ? createBidirectional(G, source, target) : createSearch(G, source, target, algo);
      st = run.state;
      lastSettled = null;
      tctx.clearRect(0, 0, W, H);
      phase = "search";
      phaseStart = now;
      budget = 0;
    }

    function newRoute(now: number) {
      picking = null;
      pickStart = -1;
      pickPair();
      scores = {};
      extra = {};
      startRun(0, now);
    }

    function pathPoint(frac: number): [number, number] {
      const P = st.path;
      const seg = frac * (P.length - 1);
      const i = Math.min(Math.floor(seg), P.length - 2);
      const f = seg - i;
      return [G.x[P[i]] + (G.x[P[i + 1]] - G.x[P[i]]) * f, G.y[P[i]] + (G.y[P[i + 1]] - G.y[P[i]]) * f];
    }

    // the true best route, faint and dashed, under a route that isn't optimal
    function drawGhost() {
      if (optPath.length < 2) return;
      ctx!.setLineDash([4, 6]);
      ctx!.strokeStyle = "rgba(253,230,138,0.55)";
      ctx!.lineWidth = 1.4;
      ctx!.beginPath();
      ctx!.moveTo(G.x[optPath[0]], G.y[optPath[0]]);
      for (let i = 1; i < optPath.length; i++) ctx!.lineTo(G.x[optPath[i]], G.y[optPath[i]]);
      ctx!.stroke();
      ctx!.setLineDash([]);
    }

    function drawPath(frac: number) {
      const P = st.path;
      if (P.length < 2) return;
      const good = OPTIMAL[algo];
      if (!good) drawGhost();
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
      const k = good ? 1 : 0.45;
      for (const [w, a] of [[22, 0.05], [12, 0.1], [5, 0.28]] as const) {
        trace();
        ctx!.strokeStyle = `rgba(251,191,36,${(a * k).toFixed(3)})`;
        ctx!.lineWidth = w;
        ctx!.stroke();
      }
      ctx!.globalCompositeOperation = "source-over";
      trace();
      ctx!.strokeStyle = good ? "#fef3c7" : "rgba(253,230,138,0.6)";
      ctx!.lineWidth = good ? 2 : 1.4;
      ctx!.stroke();
    }

    function drawMarker(v: number, kind: "start" | "goal", now: number, pulse: boolean) {
      const x = G.x[v];
      const y = G.y[v];
      const r = 7 + (pulse ? Math.sin(now / 260) * 1.5 : 0);
      ctx!.globalCompositeOperation = "lighter";
      ctx!.drawImage(kind === "goal" ? glowAmber : glowCyan, x - 22, y - 22, 44, 44);
      ctx!.globalCompositeOperation = "source-over";
      ctx!.strokeStyle = kind === "goal" ? "#fbbf24" : "#67e8f9";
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
        const gB = st.gB;
        ctx!.globalCompositeOperation = "lighter";
        for (let v = 0; v < G.n; v++) {
          if (st.settledAt[v] !== -1) continue;
          if (st.g[v] < Infinity || (gB && gB[v] < Infinity)) ctx!.drawImage(glowCyan, G.x[v] - 10, G.y[v] - 10, 20, 20);
        }
        ctx!.globalCompositeOperation = "source-over";
        ctx!.fillStyle = "rgba(236,254,255,0.95)";
        for (let v = 0; v < G.n; v++) {
          if (st.settledAt[v] !== -1) continue;
          if (st.g[v] < Infinity || (gB && gB[v] < Infinity)) {
            ctx!.beginPath();
            ctx!.arc(G.x[v], G.y[v], 1.6, 0, Math.PI * 2);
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
      if (picking === "goal" && pickStart !== -1) {
        // a new start is chosen; it pulses until the goal is picked
        drawMarker(pickStart, "start", now, true);
      } else {
        drawMarker(source, "start", now, false);
        drawMarker(target, "goal", now, phase === "search");
      }
      // phones: the words fill the screen, so only the name and its line are cleared
      const clear = isPhone() ? { x: nameBox.x, y: nameBox.y - 10, w: nameBox.w, h: nameBox.h + 70 } : textBox;
      if (clear.w > 0) {
        const cx = clear.x + clear.w / 2;
        const cy = clear.y + clear.h / 2;
        ctx!.setTransform(dpr * clear.w * 0.62, 0, 0, dpr * clear.h * 0.7, dpr * cx, dpr * cy);
        ctx!.globalCompositeOperation = "destination-out";
        ctx!.fillStyle = textClear;
        ctx!.fillRect(-1, -1, 2, 2);
        ctx!.globalCompositeOperation = "source-over";
        ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      if (hover !== -1 && !staticMode) {
        ctx!.strokeStyle = picking === "goal" ? "rgba(251,191,36,0.9)" : "rgba(103,232,249,0.9)";
        ctx!.lineWidth = 1.2;
        ctx!.setLineDash([2, 3]);
        ctx!.beginPath();
        ctx!.arc(G.x[hover], G.y[hover], 9, 0, Math.PI * 2);
        ctx!.stroke();
        ctx!.setLineDash([]);
      }
    }

    function pushPanel(now: number, force = false) {
      if (!force && now - lastPanel < 200) return;
      lastPanel = now;
      setPanel({
        algo,
        nodes: G.n,
        explored: st.settledCount,
        frontier: st.frontier,
        hops: Math.max(0, st.path.length - 1),
        cost: st.cost,
        scores: { ...scores },
        extra: { ...extra },
        running: phase === "search",
        queue: control.current.paused && phase === "search" ? run.queue(QUEUE_SIZE) : [],
        last: lastSettled,
        mu: run.best ? run.best() : Infinity,
        picking,
      });
    }

    function finishRun(now: number) {
      scores[algo] = st.settledCount;
      extra[algo] = optCost > 0 && Number.isFinite(st.cost) ? Math.max(0, st.cost / optCost - 1) : 0;
      phase = "path";
      phaseStart = now;
    }

    // One step of step-through mode: settle the next node, or move on to the next search.
    function stepOnce() {
      if (!ready || staticMode) return;
      const now = performance.now();
      if (phase === "search") {
        const q = run.queue(1)[0];
        const u = run.step();
        if (u !== -1) {
          drawSettled(u);
          lastSettled = { id: u, key: q && q.id === u ? q.key : NaN };
        }
        if (st.done) finishRun(now);
      } else if (algoIndex < ORDER.length - 1) startRun(algoIndex + 1, now);
      else newRoute(now);
      compose(now, 1, phase === "search" ? 0 : 1, -1);
      pushPanel(now, true);
    }
    control.current.step = stepOnce;

    function tick(now: number) {
      if (!running) return;
      raf = requestAnimationFrame(tick);
      if (now - last < 1000 / 40) return;
      const dt = Math.min(now - last, 100);
      last = now;
      if (control.current.paused) {
        compose(now, 1, phase === "search" ? 0 : 1, -1);
        pushPanel(now);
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
        lastSettled = null;
        if (st.done) finishRun(now);
        compose(now, 1, 0, -1);
      } else if (phase === "path") {
        compose(now, 1, ease(Math.min(t / PATH_MS, 1)), -1);
        if (t >= PATH_MS) {
          phase = "hold";
          phaseStart = now;
        }
      } else if (phase === "hold") {
        compose(now, 1, 1, ease((t % 2000) / 2000));
        if (t >= HOLD_MS) {
          phase = "fade";
          phaseStart = now;
        }
      } else {
        const a = 1 - ease(Math.min(t / FADE_MS, 1));
        compose(now, a, a > 0 ? 1 : 0, -1);
        if (t >= FADE_MS) {
          if (algoIndex < ORDER.length - 1) startRun(algoIndex + 1, now);
          else newRoute(now);
        }
      }
      pushPanel(now);
    }

    // A finished frame for phones and reduced motion: the bidirectional search,
    // which shows both frontiers meeting, with the scores of all three.
    function drawStill(now: number) {
      const counts: Panel["scores"] = {};
      extra = {};
      for (const a of ["bfs", "dijkstra", "astar", "greedy"] as const) {
        const r = createSearch(G, source, target, a);
        while (!r.state.done && r.step() !== -1);
        counts[a] = r.state.settledCount;
        extra[a] = Math.max(0, r.state.cost / optCost - 1);
      }
      extra.bidirectional = 0;
      startRun(ORDER.indexOf("bidirectional"), now);
      while (!st.done) {
        const u = run.step();
        if (u === -1) break;
        drawSettled(u);
      }
      counts.bidirectional = st.settledCount;
      scores = counts;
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

    function setup(skipBuild = false) {
      stop();
      if (!skipBuild) build();
      staticMode = reduceMotion && !forceMotion;
      setAnimated(!staticMode);
      const now = performance.now();
      if (staticMode) {
        pickPair();
        drawStill(now);
      } else {
        newRoute(now);
        compose(now, 1, 0, -1);
        pushPanel(now, true);
      }
    }

    control.current.newRoute = () => {
      if (!ready) return;
      const now = performance.now();
      if (staticMode) {
        picking = null;
        pickStart = -1;
        pickPair();
        drawStill(now);
      } else {
        newRoute(now);
        pushPanel(now, true);
      }
    };

    // Pick your own route: click (or tap) the graph for a start, then a goal.
    // A click snaps to the nearest node; empty space far from any node is ignored.
    const nearest = (cx: number, cy: number, maxD: number) => {
      let best = -1;
      let bd = maxD * maxD;
      for (let v = 0; v < G.n; v++) {
        const d = (G.x[v] - cx) ** 2 + (G.y[v] - cy) ** 2;
        if (d < bd) {
          bd = d;
          best = v;
        }
      }
      return best;
    };
    // run all five searches on a chosen route (a click pair or a shared link)
    function setRoute(s0: number, t0: number, now: number) {
      picking = null;
      pickStart = -1;
      source = s0;
      target = t0;
      scale = Math.hypot(G.x[source] - G.x[target], G.y[source] - G.y[target]) * 1.6;
      const opt = runToEnd(G, source, target, "dijkstra");
      optPath = opt.path;
      optCost = opt.cost;
      scores = {};
      extra = {};
      if (staticMode) drawStill(now);
      else startRun(0, now);
      pushPanel(now, true);
    }
    const toLocal = (e: MouseEvent) => {
      const r = canvas.getBoundingClientRect();
      return [e.clientX - r.left, e.clientY - r.top] as const;
    };
    const onClick = (e: MouseEvent) => {
      if (!ready) return;
      const [x, y] = toLocal(e);
      const v = nearest(x, y, isPhone() ? 36 : 28);
      if (v === -1) return;
      const now = performance.now();
      if (picking !== "goal") {
        picking = "goal";
        pickStart = v;
      } else {
        if (v === pickStart || G.comp[v] !== G.comp[pickStart]) return;
        setRoute(pickStart, v, now);
        return;
      }
      if (staticMode) {
        // phones draw one frame: show the chosen start until the goal is tapped
        compose(now, 1, 1, -1);
      }
      pushPanel(now, true);
    };
    const onMove = (e: MouseEvent) => {
      if (!ready || staticMode) return;
      const [x, y] = toLocal(e);
      hover = nearest(x, y, 28);
      canvas.style.cursor = hover !== -1 ? "pointer" : "";
    };
    const onLeave = () => {
      hover = -1;
    };
    canvas.addEventListener("click", onClick);
    canvas.addEventListener("mousemove", onMove);
    canvas.addEventListener("mouseleave", onLeave);

    // Roadblocks: drag across roads to close them, and every search reroutes.
    // A mouse can drag any time; a finger only in "close roads" mode, so the
    // page still scrolls normally on phones.
    let drag: { pts: [number, number][]; drawing: boolean; id: number } | null = null;
    let swallowClick = false;
    const showStroke = (pts: [number, number][]) => {
      strokeRef.current?.setAttribute("d", pts.length > 1 ? `M${pts.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join("L")}` : "");
    };
    const onPointerDown = (e: PointerEvent) => {
      if (!ready || e.button > 0) return;
      if (e.pointerType === "touch" && !control.current.roadMode) return;
      const [x, y] = toLocal(e);
      drag = { pts: [[x, y]], drawing: false, id: e.pointerId };
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) return;
      const [x, y] = toLocal(e);
      const [x0, y0] = drag.pts[0];
      if (!drag.drawing && Math.hypot(x - x0, y - y0) > 10) {
        drag.drawing = true;
        canvas.setPointerCapture?.(e.pointerId);
        canvas.style.cursor = "crosshair";
      }
      if (drag.drawing) {
        const [lx, ly] = drag.pts[drag.pts.length - 1];
        if (Math.hypot(x - lx, y - ly) > 3) drag.pts.push([x, y]);
        showStroke(drag.pts);
      }
    };
    const onPointerUp = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) return;
      const d = drag;
      drag = null;
      canvas.style.cursor = "";
      showStroke([]);
      if (!d.drawing) return;
      swallowClick = true;
      window.setTimeout(() => (swallowClick = false), 0);
      const shut: ClosedEdge[] = [];
      for (let i = 1; i < d.pts.length; i++) {
        const [x1, y1] = d.pts[i - 1];
        const [x2, y2] = d.pts[i];
        shut.push(...closeEdgesCrossing(G, x1, y1, x2, y2));
      }
      if (!shut.length) return;
      if (G.comp[source] !== G.comp[target]) {
        // never strand the route: that stroke stays open
        reopenEdges(G, shut);
        setRoadNote("That would cut the start off from the goal, so those roads stay open.");
        return;
      }
      closed.push(...shut);
      setRoads(closed.length);
      setRoadNote(`Closed ${shut.length} road${shut.length === 1 ? "" : "s"}. Every search reroutes around ${shut.length === 1 ? "it" : "them"}.`);
      drawStatic();
      setRoute(source, target, performance.now());
    };
    const onClickCapture = (e: MouseEvent) => {
      if (swallowClick) e.stopImmediatePropagation();
    };
    canvas.addEventListener("click", onClickCapture, true);
    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointercancel", onPointerUp);
    control.current.reopenRoads = () => {
      if (!ready || !closed.length) return;
      reopenEdges(G, closed);
      closed = [];
      setRoads(0);
      setRoadNote("");
      drawStatic();
      setRoute(source, target, performance.now());
    };
    // when paused, the right arrow key steps the search
    const onKey = (e: KeyboardEvent) => {
      if (!control.current.paused || e.key !== "ArrowRight") return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      e.preventDefault();
      stepOnce();
    };
    window.addEventListener("keydown", onKey);
    const onStep = () => {
      if (!control.current.paused) togglePauseRef.current();
      stepOnce();
    };
    window.addEventListener("hero-step", onStep);
    const onCopyLink = () => {
      const url = control.current.routeLink();
      if (url) navigator.clipboard?.writeText(url).catch(() => window.history.replaceState(null, "", url));
    };
    window.addEventListener("hero-copy-link", onCopyLink);

    // Shareable links: ?from=x,y&to=x,y as fractions of the hero, so a route
    // survives a different screen size (it snaps to the nearest dot there).
    control.current.routeLink = () => {
      const f = (v: number) => `${(G.x[v] / W).toFixed(3)},${(G.y[v] / H).toFixed(3)}`;
      const q = new URLSearchParams({ from: f(source), to: f(target) });
      if (control.current.paused) q.set("step", "1");
      return `${window.location.origin}${window.location.pathname}?${q.toString()}`;
    };
    const applyUrlRoute = () => {
      const q = new URLSearchParams(window.location.search);
      const parse = (v: string | null) => {
        const m = v?.match(/^(0(?:\.\d+)?|1(?:\.0+)?),(0(?:\.\d+)?|1(?:\.0+)?)$/);
        return m ? [Number(m[1]) * W, Number(m[2]) * H] : null;
      };
      const wantStep = q.get("step") === "1" && !staticMode;
      const a = parse(q.get("from"));
      const b = parse(q.get("to"));
      if (!a || !b) {
        if (wantStep && !control.current.paused) togglePauseRef.current();
        return;
      }
      const s0 = nearest(a[0], a[1], Infinity);
      const t0 = nearest(b[0], b[1], Infinity);
      if (s0 === -1 || t0 === -1 || s0 === t0 || G.comp[s0] !== G.comp[t0]) return;
      setRoute(s0, t0, performance.now());
      if (wantStep && !control.current.paused) togglePauseRef.current();
    };

    // the command menu can drive the background too
    const onNewRoute = () => control.current.newRoute();
    const onTogglePause = () => togglePauseRef.current();
    window.addEventListener("hero-new-route", onNewRoute);
    window.addEventListener("hero-toggle-pause", onTogglePause);
    // with "reduce motion" on, the hero shows a finished result until the visitor asks for the animation
    const onPlayMotion = () => {
      if (!ready || !staticMode) return;
      forceMotion = true;
      setup(true);
      start();
    };
    window.addEventListener("hero-play-motion", onPlayMotion);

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
    // Two idle slices: build the graph, then search and draw, so neither is a long task.
    const hasIdle = typeof window.requestIdleCallback === "function";
    const later = (cb: () => void) =>
      hasIdle ? window.requestIdleCallback(cb, { timeout: 2500 }) : window.setTimeout(cb, 600);
    let kickoff = 0;
    const init = () => {
      build();
      kickoff = later(() => {
        setup(true);
        ready = true;
        applyUrlRoute();
        start();
      });
    };
    const onLoad = () => {
      kickoff = later(init);
    };
    if (document.readyState === "complete") onLoad();
    else window.addEventListener("load", onLoad, { once: true });

    return () => {
      stop();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("hero-new-route", onNewRoute);
      window.removeEventListener("hero-toggle-pause", onTogglePause);
      window.removeEventListener("hero-play-motion", onPlayMotion);
      window.removeEventListener("hero-step", onStep);
      window.removeEventListener("hero-copy-link", onCopyLink);
      window.removeEventListener("keydown", onKey);
      canvas.removeEventListener("click", onClick);
      canvas.removeEventListener("click", onClickCapture, true);
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointercancel", onPointerUp);
      canvas.removeEventListener("mousemove", onMove);
      canvas.removeEventListener("mouseleave", onLeave);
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
  useEffect(() => {
    togglePauseRef.current = togglePause;
  });
  // in "close roads" mode a finger drag draws a roadblock instead of scrolling the page
  useEffect(() => {
    control.current.roadMode = roadMode;
    if (canvasRef.current) canvasRef.current.style.touchAction = roadMode ? "none" : "";
  }, [roadMode]);

  // the slot exists only once the page is in the browser; panel is null on the server
  const captionSlot = panel && typeof document !== "undefined" ? document.getElementById("hero-caption") : null;
  const caption = panel ? heroCaption(panel) : "";

  return (
    <div className="pointer-events-none absolute inset-0">
      <canvas ref={canvasRef} className="pointer-events-auto absolute inset-0" aria-hidden="true" />
      {/* the roadblock being drawn */}
      <svg className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
        <path ref={strokeRef} fill="none" stroke="#fb7185" strokeWidth={2.5} strokeDasharray="6 5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {/* shade pooled behind the words; positioned from the text's real size */}
      <div ref={veilRef} className="absolute inset-0" />
      <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-[rgb(3,7,18)] to-transparent" />

      {/* small screens: the one-line caption sits in the hero's own flow, under the social links */}
      {captionSlot && panel &&
        createPortal(
          <div className="text-center">
            <p className="text-xs leading-relaxed text-slate-300" aria-live="polite">
              <span className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-amber-300 align-middle" />
              {caption}
            </p>
            {!animated && (
              <button
                type="button"
                onClick={() => window.dispatchEvent(new Event("hero-play-motion"))}
                className="pointer-events-auto mx-auto mt-3 flex items-center gap-1.5 rounded-lg border border-cyan-400/30 px-3 py-1.5 text-[11px] text-cyan-300"
              >
                <Play size={12} /> Your phone asks for less motion. Play the search anyway
              </button>
            )}
            <a href="#race" className="pointer-events-auto mt-2 inline-block font-mono text-[10px] text-cyan-300/80 underline decoration-cyan-300/30 underline-offset-2">
              Compare all five searches in the Lab
            </a>
          </div>,
          captionSlot
        )}

      {/* large screens: the same caption as a small card in the corner */}
      <div data-hero-panel className="pointer-events-auto absolute bottom-[9%] right-[3%] hidden w-[360px] lg:block">
        {panel && (
          <div className="rounded-2xl border border-white/[0.07] px-4 py-3" style={{ background: "rgba(3,7,18,0.6)", backdropFilter: "blur(12px)" }}>
            <p className="text-sm leading-relaxed text-slate-200" aria-live="polite">
              <span className="relative mr-2 inline-flex h-2 w-2 align-middle">
                {animated && !paused && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-300 opacity-60" />}
                <span className="relative inline-flex h-2 w-2 rounded-full bg-amber-300" />
              </span>
              {caption}
            </p>
            <div className="mt-2 flex items-center gap-3 font-mono text-[10px] text-slate-500">
              {animated && (
                <button type="button" onClick={() => togglePauseRef.current()} className="flex items-center gap-1 hover:text-white">
                  {paused ? <Play size={11} /> : <Pause size={11} />} {paused ? "Play" : "Pause"}
                </button>
              )}
              <button type="button" onClick={() => control.current.newRoute()} className="flex items-center gap-1 hover:text-white">
                <Shuffle size={11} /> New route
              </button>
              <a href="#race" className="ml-auto text-cyan-300/80 hover:text-cyan-200">
                Compare all five in the Lab →
              </a>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
