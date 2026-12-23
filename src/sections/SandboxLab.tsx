"use client";

import { useEffect, useRef, useState } from "react";
import { Minus, Pause, Play, Plus, RotateCcw, Zap } from "lucide-react";
import CodeDrawer from "@/components/CodeDrawer";
import Explainers from "@/components/Explainers";
import ShareLink from "@/components/ShareLink";
import { useUrlNumber } from "@/hooks/useUrlParam";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { Pipeline, SANDBOX, type PipelineMetrics, type SandboxConfig } from "@/lib/sandbox";

const HISTORY_S = 30;
const SPIKE_S = 5;
const MAX_DOTS = 70;
const RPS_PER_DOT = 12;

// node positions in the diagram
const X = { client: 26, lb: 100, app: 186, cache: 282, db: 368 };

type Dot = { id: number; born: number; fate: "hit" | "db" | "drop-app" | "drop-db"; lane: number };
type Sample = { lat: number; err: number };

const utilColor = (u: number) => (u > 1 ? "#fb7185" : u > 0.9 ? "#fb923c" : u > 0.7 ? "#fbbf24" : "#34d399");

function Stepper({ label, value, set, min, max }: { label: string; value: number; set: (v: number) => void; min: number; max: number }): React.ReactElement {
  return (
    <div className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.07] bg-black/20 px-2.5 py-1.5">
      <span className="text-xs text-slate-400">{label}</span>
      <div className="flex items-center gap-1.5">
        <button type="button" aria-label={`Fewer ${label.toLowerCase()}`} disabled={value <= min} onClick={() => set(value - 1)} className="rounded-md border border-white/10 p-1 text-slate-300 disabled:opacity-30">
          <Minus size={12} />
        </button>
        <span className="w-4 text-center font-mono text-sm text-white">{value}</span>
        <button type="button" aria-label={`More ${label.toLowerCase()}`} disabled={value >= max} onClick={() => set(value + 1)} className="rounded-md border border-white/10 p-1 text-slate-300 disabled:opacity-30">
          <Plus size={12} />
        </button>
      </div>
    </div>
  );
}

const WRITEUP = [
  {
    name: "Find the bottleneck",
    complexity: "utilization = arrivals ÷ capacity",
    body: "Every tier has a fixed capacity. Under it, waiting grows like ρ/(1−ρ): fine at 50%, painful at 90%. Over it, the line never drains, so requests pile up until they time out. Push the traffic up and watch which box turns red first; that tier is the whole system's ceiling, and scaling anything else does nothing.",
  },
  {
    name: "Cache what's popular",
    complexity: "hit ratio = H(c) / H(n) for Zipf traffic",
    body: "Real traffic is skewed, so a cache holding 5% of keys can answer about 70% of requests and take that load off the database. But a new cache starts empty: turn it on during an overload and the database keeps failing until the cache warms up, which is why teams pre-warm caches and fear a cache restart under load.",
  },
  {
    name: "Scale the right tier",
    complexity: "app servers are easy; the database is not",
    body: "Stateless app servers scale out by adding boxes behind the load balancer. The database is shared state, so it scales with read replicas (for reads), caching, or sharding, each with a cost. Timeouts turn a slow overload into fast, honest errors instead of a pile of requests that all eventually fail.",
  },
];

export default function SandboxLab() {
  const reduceMotion = usePrefersReducedMotion();
  const [playChoice, setPlayChoice] = useState<boolean | null>(null);
  const playing = playChoice ?? !reduceMotion;

  // settings can come from a shared link (?sd-rps=600&sd-servers=4&sd-cache=2000&sd-replicas=1)
  const urlRps = useUrlNumber("sd-rps", 50, 1500);
  const urlServers = useUrlNumber("sd-servers", 1, 8);
  const urlCache = useUrlNumber("sd-cache", 0, 2000);
  const urlReplicas = useUrlNumber("sd-replicas", 0, 3);
  const [rpsC, setRps] = useState<number | null>(null);
  const [serversC, setServers] = useState<number | null>(null);
  const [cacheC, setCache] = useState<number | null>(null);
  const [replicasC, setReplicas] = useState<number | null>(null);
  const rps = rpsC ?? urlRps ?? 150;
  const servers = serversC ?? urlServers ?? 2;
  const cacheKeys = cacheC ?? urlCache ?? 0;
  const replicas = replicasC ?? urlReplicas ?? 0;
  const cfg: SandboxConfig = { rps, servers, cache: cacheKeys > 0, cacheKeys: cacheKeys || 500, replicas };

  const cfgRef = useRef(cfg);
  const pipe = useRef(new Pipeline());
  const spikeUntil = useRef(0);
  const dots = useRef<Dot[]>([]);
  const history = useRef<Sample[]>([]);
  const [view, setView] = useState<{ m: PipelineMetrics; t: number; dots: Dot[]; hist: Sample[]; spiking: boolean } | null>(null);
  const [visible, setVisible] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    cfgRef.current = cfg;
  });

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
    let lastSample = 0;
    let owed = 0;
    let nextId = 1;
    let rand = 0x9e3779b9;
    const rnd = () => {
      rand ^= rand << 13;
      rand ^= rand >>> 17;
      rand ^= rand << 5;
      return (rand >>> 0) / 4294967296;
    };
    let m: PipelineMetrics | null = null;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min((now - last) / 1000, 0.1);
      last = now;
      const p = pipe.current;
      const c = cfgRef.current;
      const spiking = p.t < spikeUntil.current;
      // a little noise, so it looks like traffic and not a flat line
      const offered = c.rps * (spiking ? 3 : 1) * (0.92 + 0.16 * rnd());
      m = p.step(c, dt, offered);

      // dots: one per ~12 requests, each with a fate drawn from what the pipeline just did
      owed += (offered / RPS_PER_DOT) * dt;
      while (owed >= 1) {
        owed--;
        if (dots.current.length >= MAX_DOTS) continue;
        const r = rnd();
        const appDrop = m.app.queue >= SANDBOX.timeoutS * c.servers * SANDBOX.appRps * 0.98;
        const fate: Dot["fate"] =
          r < m.errorRate ? (appDrop ? "drop-app" : "drop-db") : rnd() < m.hit ? "hit" : "db";
        dots.current.push({ id: nextId++, born: p.t, fate, lane: Math.floor(rnd() * Math.max(1, c.servers)) });
      }
      dots.current = dots.current.filter((d) => p.t - d.born < 1.6);

      if (p.t - lastSample > 0.5) {
        lastSample = p.t;
        history.current.push({ lat: m.latencyMs, err: m.errorRate });
        if (history.current.length > HISTORY_S * 2) history.current.shift();
      }
      if (now - lastView > 33) {
        lastView = now;
        setView({ m, t: p.t, dots: dots.current.slice(), hist: history.current.slice(), spiking });
      }
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [playing, visible]);

  const reset = () => {
    pipe.current = new Pipeline();
    dots.current = [];
    history.current = [];
    spikeUntil.current = 0;
    setView(null);
  };

  const m = view?.m;
  const t = view?.t ?? 0;
  // utilization from the settings (not the noisy instant traffic), so the numbers hold still enough to read
  const offered = rps * (view?.spiking ? 3 : 1);
  const appU = offered / (servers * SANDBOX.appRps);
  const dbU = (offered * (1 - (m?.hit ?? 0))) / ((1 + replicas) * SANDBOX.dbRps);
  const appRows = Math.max(1, servers);
  // the diagram grows with the number of app servers
  const H = Math.max(112, appRows * 15 + 62);
  const MID = H / 2;
  const appY = (i: number) => MID - ((appRows - 1) * 15) / 2 + i * 15;
  const dbCount = 1 + replicas;
  const dbY = (i: number) => MID - ((dbCount - 1) * 22) / 2 + i * 22;

  // where a dot is after travelling for `age` seconds (0.25 s per hop)
  const dotPos = (d: Dot): { x: number; y: number; red: boolean; o: number } | null => {
    const age = t - d.born;
    const hop = 0.28;
    const lerp = (a: number, b: number, f: number) => a + (b - a) * f;
    const ay = appY(d.lane % appRows);
    const legs: [number, number, number, number][] = [
      [X.client, MID, X.lb, MID],
      [X.lb, MID, X.app, ay],
      [X.app, ay, X.cache, MID],
      [X.cache, MID, X.db, MID],
    ];
    const stop = d.fate === "drop-app" ? 2 : d.fate === "hit" ? 3 : 4;
    const k = Math.floor(age / hop);
    if (k >= stop) {
      // dropped requests flash red at the tier that timed them out
      if (d.fate.startsWith("drop") && age < stop * hop + 0.5) {
        const [, , x, y] = legs[stop - 1];
        return { x, y: y - 10 - (age - stop * hop) * 30, red: true, o: 1 - (age - stop * hop) * 2 };
      }
      return null;
    }
    const [x1, y1, x2, y2] = legs[k];
    const f = (age - k * hop) / hop;
    return { x: lerp(x1, x2, f), y: lerp(y1, y2, f), red: false, o: 1 };
  };

  const worst = appU >= dbU ? { name: "App servers", u: appU } : { name: "Database", u: dbU };
  const verdict =
    worst.u > 1
      ? `${worst.name} at ${Math.round(worst.u * 100)}% of capacity: the queue never drains, so requests wait until they time out.`
      : worst.u > 0.85
        ? `${worst.name} at ${Math.round(worst.u * 100)}%: no errors yet, but waiting climbs steeply this close to 100%.`
        : m && m.hit < (cfg.cache ? 0.6 : 0) && cfg.cache
          ? "The cache is still warming up, so most reads still reach the database."
          : `Healthy: the busiest tier (${worst.name.toLowerCase()}) is at ${Math.round(worst.u * 100)}%. Push the traffic up and find what breaks first.`;

  const ms = (x: number) => (x >= 1000 ? `${(x / 1000).toFixed(1)} s` : `${Math.round(x)} ms`);
  const hist = view?.hist ?? [];
  const spark = (vals: number[], max: number) =>
    vals.map((v, i) => `${(i / (HISTORY_S * 2 - 1)) * 100},${24 - Math.min(1, v / max) * 22}`).join(" ");
  const latMax = Math.max(200, ...hist.map((h) => h.lat));

  return (
    <div>
      <p className="mb-5 max-w-3xl text-sm leading-relaxed text-slate-300">
        A web service end to end: clients, a load balancer, app servers, a cache and a database. Each box is a queue with
        a fixed capacity. Push the traffic until something gives, then fix it the way you would in production: more
        servers, a cache, or read replicas.
      </p>

      <div ref={wrapRef} className="rounded-2xl border border-white/[0.06] bg-gradient-to-br from-white/[0.03] to-transparent p-4 sm:p-6">
        <svg viewBox={`0 0 400 ${H}`} className="w-full" role="img" aria-label={verdict}>
          {/* links */}
          <g stroke="rgba(148,163,184,0.18)" strokeWidth={1}>
            <line x1={X.client} y1={MID} x2={X.lb} y2={MID} />
            {Array.from({ length: appRows }, (_, i) => (
              <line key={`a${i}`} x1={X.lb} y1={MID} x2={X.app} y2={appY(i)} />
            ))}
            {Array.from({ length: appRows }, (_, i) => (
              <line key={`b${i}`} x1={X.app} y1={appY(i)} x2={X.cache} y2={MID} />
            ))}
            <line x1={X.cache} y1={MID} x2={X.db} y2={MID} />
          </g>
          {/* requests */}
          {view?.dots.map((d) => {
            const p = dotPos(d);
            if (!p) return null;
            return <circle key={d.id} cx={p.x} cy={p.y} r={p.red ? 2.6 : 2} fill={p.red ? "#fb7185" : d.fate === "hit" ? "#a78bfa" : "#67e8f9"} opacity={Math.max(0, p.o)} />;
          })}
          {/* clients */}
          <g>
            <circle cx={X.client} cy={MID} r={14} fill="rgb(6,10,22)" stroke="#94a3b8" strokeWidth={1.5} />
            <text x={X.client} y={MID + 3} textAnchor="middle" fontSize={8} fill="#e2e8f0" className="font-mono">
              users
            </text>
            <text x={X.client} y={MID + 30} textAnchor="middle" fontSize={8} fill="#94a3b8" className="font-mono">
              {Math.round(rps * (view?.spiking ? 3 : 1))}/s
            </text>
          </g>
          {/* load balancer */}
          <g>
            <rect x={X.lb - 15} y={MID - 13} width={30} height={26} rx={6} fill="rgb(6,10,22)" stroke="#22d3ee" strokeWidth={1.5} />
            <text x={X.lb} y={MID + 3} textAnchor="middle" fontSize={8} fill="#e2e8f0" className="font-mono">
              LB
            </text>
          </g>
          {/* app servers */}
          {Array.from({ length: appRows }, (_, i) => (
            <rect key={i} x={X.app - 16} y={appY(i) - 5.5} width={32} height={11} rx={3} fill="rgb(6,10,22)" stroke={utilColor(appU)} strokeWidth={1.4} />
          ))}
          <text x={X.app} y={appY(appRows - 1) + 20} textAnchor="middle" fontSize={8} fill={utilColor(appU)} className="font-mono">
            app {Math.round(appU * 100)}%
          </text>
          <text x={X.app} y={appY(0) - 11} textAnchor="middle" fontSize={7.5} fill="#94a3b8" className="font-mono">
            {servers} server{servers > 1 ? "s" : ""}
          </text>
          {/* cache */}
          <g opacity={cfg.cache ? 1 : 0.35}>
            <rect x={X.cache - 18} y={MID - 13} width={36} height={26} rx={6} fill="rgb(6,10,22)" stroke="#a78bfa" strokeWidth={1.5} strokeDasharray={cfg.cache ? undefined : "3 3"} />
            <text x={X.cache} y={MID + 3} textAnchor="middle" fontSize={8} fill="#e2e8f0" className="font-mono">
              cache
            </text>
            <text x={X.cache} y={MID + 30} textAnchor="middle" fontSize={8} fill="#c4b5fd" className="font-mono">
              {cfg.cache ? `${Math.round((m?.hit ?? 0) * 100)}% hits` : "off"}
            </text>
          </g>
          {/* database */}
          {Array.from({ length: dbCount }, (_, i) => (
            <g key={i}>
              <ellipse cx={X.db} cy={dbY(i) - 7} rx={15} ry={4} fill="rgb(6,10,22)" stroke={utilColor(dbU)} strokeWidth={1.4} />
              <path d={`M${X.db - 15} ${dbY(i) - 7}v13a15 4 0 0 0 30 0v-13`} fill="rgb(6,10,22)" stroke={utilColor(dbU)} strokeWidth={1.4} />
            </g>
          ))}
          <text x={X.db} y={dbY(dbCount - 1) + 22} textAnchor="middle" fontSize={8} fill={utilColor(dbU)} className="font-mono">
            db {Math.round(dbU * 100)}%
          </text>
          <text x={X.db} y={dbY(0) - 17} textAnchor="middle" fontSize={7.5} fill="#94a3b8" className="font-mono">
            {replicas ? `primary + ${replicas}` : "primary"}
          </text>
        </svg>

        <p className={`mt-2 min-h-[2.5rem] text-sm font-medium leading-snug ${worst.u > 1 ? "text-rose-200" : worst.u > 0.85 ? "text-amber-100" : "text-emerald-100"}`} aria-live="polite">
          {verdict}
        </p>

        <div className="mt-3 grid grid-cols-2 gap-2 font-mono sm:grid-cols-4">
          {[
            { k: "served", v: m ? `${Math.round(m.served)}/s` : "…", c: "text-white" },
            { k: "avg latency", v: m ? ms(m.latencyMs) : "…", c: m && m.latencyMs > 500 ? "text-rose-300" : "text-white" },
            { k: "errors", v: m ? `${Math.round(m.errorRate * 100)}%` : "…", c: m && m.errorRate > 0.01 ? "text-rose-300" : "text-emerald-300" },
            { k: "cache hits", v: m ? (cfg.cache ? `${Math.round(m.hit * 100)}%` : "no cache") : "…", c: "text-violet-200" },
          ].map((s) => (
            <div key={s.k} className="rounded-lg border border-white/[0.06] bg-black/20 px-3 py-2">
              <div className="text-[10px] uppercase tracking-widest text-slate-400">{s.k}</div>
              <div className={`text-lg font-bold ${s.c}`}>{s.v}</div>
            </div>
          ))}
        </div>

        {/* the last 30 seconds */}
        <div className="mt-2 grid grid-cols-2 gap-2">
          <div>
            <svg viewBox="0 0 100 26" preserveAspectRatio="none" className="h-7 w-full" aria-hidden="true">
              <polyline points={spark(hist.map((h) => h.lat), latMax)} fill="none" stroke="#67e8f9" strokeWidth={1.2} vectorEffect="non-scaling-stroke" />
            </svg>
            <div className="font-mono text-[10px] text-slate-400">latency, last 30 s (peak {ms(latMax)})</div>
          </div>
          <div>
            <svg viewBox="0 0 100 26" preserveAspectRatio="none" className="h-7 w-full" aria-hidden="true">
              <polyline points={spark(hist.map((h) => h.err), 1)} fill="none" stroke="#fb7185" strokeWidth={1.2} vectorEffect="non-scaling-stroke" />
            </svg>
            <div className="font-mono text-[10px] text-slate-400">errors, last 30 s</div>
          </div>
        </div>

        {/* controls */}
        <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <label className="flex items-center gap-2 rounded-lg border border-white/[0.07] bg-black/20 px-2.5 py-1.5 sm:col-span-2">
            <span className="whitespace-nowrap text-xs text-slate-400">Traffic</span>
            <input
              type="range"
              min={50}
              max={1500}
              step={10}
              value={rps}
              onChange={(e) => setRps(Number(e.target.value))}
              aria-valuetext={`${rps} requests per second`}
              className="w-full accent-cyan-400"
            />
            <span className="w-16 text-right font-mono text-sm text-cyan-200">{rps}/s</span>
          </label>
          <Stepper label="App servers" value={servers} set={setServers} min={1} max={8} />
          <Stepper label="DB replicas" value={replicas} set={setReplicas} min={0} max={3} />
          <div className="flex items-center gap-1 rounded-lg border border-white/[0.07] bg-black/20 p-1 sm:col-span-2" role="group" aria-label="Cache size">
            <span className="px-1.5 text-xs text-slate-400">Cache</span>
            {[
              [0, "Off"],
              [500, "500 keys"],
              [2000, "2,000 keys"],
            ].map(([v, l]) => (
              <button
                key={v}
                type="button"
                aria-pressed={cacheKeys === v}
                onClick={() => setCache(v as number)}
                className={`flex-1 rounded-md px-2 py-1 text-xs ${cacheKeys === v ? "bg-violet-400/20 text-violet-100" : "text-slate-400 hover:text-slate-200"}`}
              >
                {l}
              </button>
            ))}
          </div>
          <div className="flex gap-2 sm:col-span-2">
            <button
              type="button"
              onClick={() => (spikeUntil.current = pipe.current.t + SPIKE_S)}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg border border-amber-300/40 bg-amber-300/10 px-3 py-2 text-sm text-amber-100 hover:bg-amber-300/20"
            >
              <Zap size={14} /> Spike ×3
            </button>
            <button
              type="button"
              onClick={() => setPlayChoice(!playing)}
              aria-pressed={!playing}
              className="inline-flex items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-sm text-slate-200 hover:bg-white/[0.05]"
            >
              {playing ? <Pause size={14} /> : <Play size={14} />} {playing ? "Pause" : "Play"}
            </button>
            <button type="button" onClick={reset} aria-label="Reset the system" className="rounded-lg border border-white/10 px-3 py-2 text-slate-200 hover:bg-white/[0.05]">
              <RotateCcw size={14} />
            </button>
          </div>
        </div>
        <p className="mt-3 font-mono text-[10px] leading-relaxed text-slate-300">
          Each app server handles {SANDBOX.appRps} requests/s, each database {SANDBOX.dbRps}/s; requests give up after{" "}
          {SANDBOX.timeoutS} s in a queue. <span className="text-cyan-300">●</span> request <span className="text-violet-300">●</span> cache hit{" "}
          <span className="text-rose-300">●</span> timed out
        </p>
      </div>

      <CodeDrawer
        id="sandbox"
        tabs={[
          { label: "Pipeline", names: ["Pipeline"] },
          { label: "Queueing", names: ["queueFactor"] },
          { label: "Cache hit ratio", names: ["zipfHitRatio"] },
        ]}
      >
        <ShareLink section="sandbox" params={{ "sd-rps": rps, "sd-servers": servers, "sd-cache": cacheKeys, "sd-replicas": replicas }} />
      </CodeDrawer>
      <Explainers items={WRITEUP} />
    </div>
  );
}
