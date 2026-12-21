"use client";

import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { TokenBucket, LRUCache, zipfSampler, ringLoad, mulberry32 } from "@/lib/simulations";

// ─── Utility ─────────────────────────────────────────────────────────────────

function pushRolling(arr: number[], val: number, max = 22): number[] {
  return [...arr.slice(-(max - 1)), val];
}

// ─── Sparkline ────────────────────────────────────────────────────────────────

function Sparkline({ uid, data, color, w = 148, h = 36 }: {
  uid: string; data: number[]; color: string; w?: number; h?: number;
}) {
  if (data.length < 2) return null;
  const min = Math.min(...data), max = Math.max(...data), range = max - min || 1, pad = 4;
  const pts = data.map((v, i) => [
    (i / (data.length - 1)) * w,
    h - pad - ((v - min) / range) * (h - pad * 2),
  ] as [number, number]);
  const line = pts.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const [lx, ly] = pts[pts.length - 1];
  return (
    <svg width={w} height={h} className="overflow-visible">
      <defs>
        <linearGradient id={`sg-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.35" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${line} L${w},${h} L0,${h}Z`} fill={`url(#sg-${uid})`} />
      <path d={line} fill="none" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={lx} cy={ly} r={3} fill={color} />
      <circle cx={lx} cy={ly} r={7} fill={color} fillOpacity={0.15} />
    </svg>
  );
}

// ─── Bar chart ────────────────────────────────────────────────────────────────

function BarChart({ data, color, w = 148, h = 36 }: {
  data: number[]; color: string; w?: number; h?: number;
}) {
  if (!data.length) return null;
  const max = Math.max(...data, 1), gap = 2;
  const bw = Math.max((w - gap * (data.length - 1)) / data.length, 2);
  return (
    <svg width={w} height={h}>
      {data.map((v, i) => {
        const bh = Math.max((v / max) * (h - 4), 3);
        return <rect key={i} x={i * (bw + gap)} y={h - bh} width={bw} height={bh}
          rx={1.5} fill={color} fillOpacity={0.3 + (v / max) * 0.6} />;
      })}
    </svg>
  );
}

// ─── Data card ────────────────────────────────────────────────────────────────

interface CardCfg {
  id: string; title: string; note: string;
  metrics: Array<{ label: string; value: string }>;
  chart: "sparkline" | "bar" | "none";
  history: number[]; color: string;
  pos: React.CSSProperties; delay: number;
}

function DataCard({ cfg }: { cfg: CardCfg }) {
  const multi = cfg.metrics.length > 1;
  return (
    <motion.div
      initial={{ opacity: 0, y: 10, scale: 0.93 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.8, delay: cfg.delay, ease: [0.22, 1, 0.36, 1] }}
      className="absolute hidden lg:block"
      style={cfg.pos}
    >
      <div className="absolute -left-1 -top-1 h-2 w-2 rounded-full"
        style={{ background: cfg.color, boxShadow: `0 0 8px ${cfg.color}, 0 0 16px ${cfg.color}66` }} />
      <div className="rounded-xl px-4 py-3" style={{
        background: "rgba(3,7,18,0.82)",
        border: `1px solid ${cfg.color}30`,
        boxShadow: `0 0 32px ${cfg.color}12, 0 8px 32px rgba(0,0,0,0.6), inset 0 1px 0 ${cfg.color}18`,
        minWidth: 172, backdropFilter: "blur(16px)",
      }}>
        <div className="mb-2 font-mono text-[9px] font-bold tracking-[0.2em] uppercase"
          style={{ color: `${cfg.color}99` }}>{cfg.title}</div>
        <div className="-mt-1.5 mb-2 font-mono text-[8px] tracking-wider text-slate-600">{cfg.note}</div>
        <div className={multi ? "mb-2.5 space-y-1.5" : cfg.chart !== "none" ? "mb-2.5" : ""}>
          {cfg.metrics.map((m) => (
            <div key={m.label} className="flex items-center justify-between gap-8">
              <span className="font-mono text-[10px] text-slate-500">{m.label}</span>
              <span className="font-mono font-bold tabular-nums leading-none"
                style={{ color: cfg.color, fontSize: multi ? "0.88rem" : "1.1rem",
                  textShadow: `0 0 20px ${cfg.color}80` }}>{m.value}</span>
            </div>
          ))}
        </div>
        {cfg.chart === "sparkline" && cfg.history.length > 1 &&
          <Sparkline uid={cfg.id} data={cfg.history} color={cfg.color} />}
        {cfg.chart === "bar" && cfg.history.length > 1 &&
          <BarChart data={cfg.history} color={cfg.color} />}
      </div>
    </motion.div>
  );
}

// ─── Types ───────────────────────────────────────────────────────────────────

interface Particle {
  wx: number; wz: number;       // world position (X = left-right, Z = depth 0=close)
  vx: number; vz: number;       // world velocity
  radius: number; baseAlpha: number;
  pulsePhase: number; pulseSpeed: number;
  isHub: boolean; cv: number;
  // projected screen coords — updated every frame
  sx: number; sy: number; sc: number; depth: number;
}
interface Packet {
  swx: number; swz: number; ewx: number; ewz: number;
  progress: number; speed: number;
}

// ─── Simulation ──────────────────────────────────────────────────────────────

const TICK_MS = 1500;
const BUCKET_CAPACITY = 20;
const BUCKET_RATE = 8;
const LRU_SLOTS = 32;
const LRU_KEYS = 400;
const RING_NODES = 6;
const RING_VNODES = 64;
const RING_KEYS = 6000;

function createSimulation() {
  const rand = mulberry32(42);
  const bucket = new TokenBucket(BUCKET_CAPACITY, BUCKET_RATE, 0);
  const cache = new LRUCache<number, true>(LRU_SLOTS);
  const nextKey = zipfSampler(LRU_KEYS, 1.0, rand);
  let clock = 0;

  const state = {
    allowed: 0,
    rejected: 0,
    hitRatio: 0,
    tokenHist: [] as number[],
    hitHist: [] as number[],
    ring: ringLoad(RING_NODES, RING_VNODES, RING_KEYS),
    step() {
      // Bursty arrivals: quiet ticks and spikes, spread over the tick window.
      const arrivals = rand() < 0.25 ? 20 + Math.floor(rand() * 20) : 4 + Math.floor(rand() * 10);
      const times = Array.from({ length: arrivals }, () => clock + rand() * TICK_MS).sort((a, b) => a - b);
      let allowed = 0;
      for (const t of times) if (bucket.tryAcquire(t)) allowed++;
      clock += TICK_MS;
      state.allowed = allowed;
      state.rejected = arrivals - allowed;
      state.tokenHist = pushRolling(state.tokenHist, bucket.available(clock));

      cache.resetStats();
      for (let i = 0; i < 300; i++) {
        const key = nextKey();
        if (cache.get(key) === undefined) cache.put(key, true);
      }
      state.hitRatio = (100 * cache.hits) / (cache.hits + cache.misses);
      state.hitHist = pushRolling(state.hitHist, state.hitRatio);
    },
  };
  for (let i = 0; i < 16; i++) state.step(); // warm up so charts start full
  return state;
}

// ─── Main ─────────────────────────────────────────────────────────────────────

export default function NetworkBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Real algorithms on simulated traffic. Seeded, so the server-rendered HTML
  // and the first client render agree.
  const sim = useRef<ReturnType<typeof createSimulation> | null>(null);
  if (sim.current === null) sim.current = createSimulation();
  const [, bump] = useState(0);

  useEffect(() => {
    const iv = setInterval(() => {
      sim.current!.step();
      bump((n) => n + 1);
    }, TICK_MS);
    return () => clearInterval(iv);
  }, []);

  const s = sim.current;
  const cards: CardCfg[] = [
    { id: "bucket", title: "Token bucket", note: `rate limiter · ${BUCKET_RATE} req/s, burst ${BUCKET_CAPACITY}`,
      metrics: [
        { label: "Allowed",  value: String(s.allowed)  },
        { label: "Rejected", value: String(s.rejected) },
      ],
      chart: "sparkline", history: s.tokenHist,
      color: "#22d3ee", pos: { top: "20%", left: "37%" }, delay: 1.0 },
    { id: "lru", title: "LRU cache", note: `${LRU_SLOTS} slots · Zipf traffic over ${LRU_KEYS} keys`,
      metrics: [{ label: "Hit ratio", value: `${s.hitRatio.toFixed(1)}%` }],
      chart: "sparkline", history: s.hitHist,
      color: "#67e8f9", pos: { top: "18%", right: "2.5%" }, delay: 1.2 },
    { id: "ring", title: "Consistent hash ring", note: `${RING_NODES} nodes × ${RING_VNODES} vnodes · ${RING_KEYS} keys`,
      metrics: [{ label: "Max/avg load", value: `${s.ring.maxOverAvg.toFixed(2)}×` }],
      chart: "bar", history: s.ring.counts,
      color: "#22d3ee", pos: { top: "52%", right: "12%" }, delay: 1.4 },
  ];

  // ─── Canvas ──────────────────────────────────────────────────────────────────

  useEffect(() => {
    if (!canvasRef.current) return;
    const canvas: HTMLCanvasElement = canvasRef.current;
    const ctxOrNull = canvas.getContext("2d");
    if (!ctxOrNull) return;
    const ctx: CanvasRenderingContext2D = ctxOrNull;

    let rafId: number;
    let mouseX = -9999, mouseY = -9999;
    let frame = 0, W = 0, H = 0;
    let VX = 0, VY = 0, WORLD_Z = 0;
    let particles: Particle[] = [];
    let packets:   Packet[]   = [];

    // Palette
    const COLS = [
      [34, 211, 238],  // cyan-400
      [56, 189, 248],  // sky-400
      [103,232, 249],  // cyan-300
    ] as const;
    function col(v: number, a: number) {
      const [r, g, b] = COLS[v % COLS.length];
      return `rgba(${r},${g},${b},${a.toFixed(3)})`;
    }

    // ── Perspective projection ────────────────────────────────────────────────
    // World: wx = left-right (0..W), wz = depth (0=close/bottom, WORLD_Z=far/horizon)
    // Vanishing point at (VX, VY). t=0 → bottom of screen, t=1 → vanishing point.
    function project(wx: number, wz: number) {
      const t = Math.min(wz / WORLD_Z, 0.99);
      return {
        x:     wx  + (VX - wx) * t,
        y:     H   + (VY - H)  * t,
        sc:    1   - t * 0.72,          // scale: close=1, far=0.28
        depth: t,
      };
    }

    // ── Particle builder ──────────────────────────────────────────────────────
    function buildParticles(w: number): Particle[] {
      const n = w < 768 ? 55 : 95;
      return Array.from({ length: n }, (): Particle => {
        const isHub = Math.random() < 0.17;
        // Bias 68% of desktop particles into the right 62% of the screen
        const rightBias = w >= 768 && Math.random() < 0.68;
        const wx = rightBias ? w * 0.38 + Math.random() * w * 0.62 : Math.random() * w;
        const wz = WORLD_Z * 0.06 + Math.random() * WORLD_Z * 0.86;
        const p  = project(wx, wz);
        return {
          wx, wz,
          vx: (Math.random() - 0.5) * 0.55,
          vz: (Math.random() - 0.5) * 0.4,
          radius:    isHub ? 4 + Math.random() * 2.5 : 1.4 + Math.random() * 1.8,
          baseAlpha: isHub ? 1.0 : 0.55 + Math.random() * 0.4,
          pulsePhase: Math.random() * Math.PI * 2,
          pulseSpeed: 0.005 + Math.random() * 0.012,
          isHub, cv: Math.floor(Math.random() * COLS.length),
          sx: p.x, sy: p.y, sc: p.sc, depth: p.depth,
        };
      });
    }

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = window.innerWidth;
      H = window.innerHeight;
      VX = W * 0.56;
      VY = H * 0.26;
      WORLD_Z = Math.min(W, H) * 0.85;
      canvas.width  = W * dpr;
      canvas.height = H * dpr;
      canvas.style.width  = `${W}px`;
      canvas.style.height = `${H}px`;
      ctx.scale(dpr, dpr);
      particles = buildParticles(W);
      packets   = [];
    }

    // ── Perspective grid ─────────────────────────────────────────────────────
    // Drawn once per frame as background layer — no shadowBlur, just lines.
    function drawGrid() {
      const VCOLS = 20;   // lines converging to vanishing point
      const VROWS = 16;   // horizontal cross-sections

      // Converging depth lines (wx = const, varying depth)
      for (let i = 0; i <= VCOLS; i++) {
        const wx   = (i / VCOLS) * W;
        const near = project(wx, WORLD_Z * 0.04);
        const far  = project(wx, WORLD_Z * 0.99);
        // Lines near edges fade out a bit
        const edgeFade = 0.5 + 0.5 * Math.sin((i / VCOLS) * Math.PI);
        ctx.beginPath();
        ctx.moveTo(near.x, near.y);
        ctx.lineTo(far.x,  far.y);
        ctx.strokeStyle = `rgba(34,211,238,${(0.04 + 0.05 * edgeFade).toFixed(3)})`;
        ctx.lineWidth   = 0.5;
        ctx.stroke();
      }

      // Cross-lines at perspective-compressed intervals
      for (let j = 1; j <= VROWS; j++) {
        const t   = Math.pow(j / VROWS, 1.7);   // compress toward horizon
        const wz  = WORLD_Z * 0.04 + (WORLD_Z * 0.95) * t;
        const lft = project(0, wz);
        const rgt = project(W, wz);
        const a   = (1 - t) * 0.10;             // fade out near horizon
        ctx.beginPath();
        ctx.moveTo(lft.x, lft.y);
        ctx.lineTo(rgt.x, rgt.y);
        ctx.strokeStyle = `rgba(34,211,238,${a.toFixed(3)})`;
        ctx.lineWidth   = 0.5;
        ctx.stroke();
      }
    }

    // ── Constants ─────────────────────────────────────────────────────────────
    const CONN   = 210;   // world-space connection radius
    const CONN2  = CONN * CONN;
    const REPEL  = 130;   // screen-space mouse repel radius
    const FORCE  = 0.30;
    const MXSPD  = 1.2;
    const MXPKT  = 22;
    const SPAWN  = 15;

    function spawnPacket() {
      if (packets.length >= MXPKT) return;
      const si = Math.floor(Math.random() * particles.length);
      const s  = particles[si];
      const near: number[] = [];
      for (let i = 0; i < particles.length; i++) {
        if (i === si) continue;
        const dx = s.wx - particles[i].wx, dz = s.wz - particles[i].wz;
        if (dx * dx + dz * dz < CONN2) near.push(i);
      }
      if (!near.length) return;
      const d = particles[near[Math.floor(Math.random() * near.length)]];
      packets.push({ swx: s.wx, swz: s.wz, ewx: d.wx, ewz: d.wz, progress: 0,
        speed: 0.009 + Math.random() * 0.008 });
    }

    // ── Draw edges ────────────────────────────────────────────────────────────
    // No gradient per edge — solid colour only. Key perf win.
    function drawEdges() {
      for (let i = 0; i < particles.length; i++) {
        const a = particles[i];
        for (let j = i + 1; j < particles.length; j++) {
          const b  = particles[j];
          const dx = a.wx - b.wx, dz = a.wz - b.wz;
          if (dx * dx + dz * dz > CONN2) continue;
          const t        = 1 - Math.sqrt(dx * dx + dz * dz) / CONN;
          const avgDepth = (a.depth + b.depth) * 0.5;
          const alpha    = (0.06 + t * 0.22) * (1 - avgDepth * 0.45);
          const lw       = (0.5  + t * 1.4)  * (1 - avgDepth * 0.35);
          ctx.beginPath();
          ctx.moveTo(a.sx, a.sy);
          ctx.lineTo(b.sx, b.sy);
          ctx.strokeStyle = col(a.cv, alpha);
          ctx.lineWidth   = Math.max(lw, 0.3);
          ctx.stroke();
        }
      }
    }

    // ── Draw packets ──────────────────────────────────────────────────────────
    function drawPackets() {
      for (let i = packets.length - 1; i >= 0; i--) {
        const p = packets[i];
        p.progress += p.speed;
        if (p.progress >= 1) { packets.splice(i, 1); continue; }

        const wx = p.swx + (p.ewx - p.swx) * p.progress;
        const wz = p.swz + (p.ewz - p.swz) * p.progress;
        const { x, y, sc } = project(wx, wz);

        const tb   = Math.max(0, p.progress - 0.12);
        const { x: tx, y: ty } = project(
          p.swx + (p.ewx - p.swx) * tb,
          p.swz + (p.ewz - p.swz) * tb,
        );

        // Trail — one gradient is fine, small count
        const trail = ctx.createLinearGradient(tx, ty, x, y);
        trail.addColorStop(0, "rgba(34,211,238,0)");
        trail.addColorStop(1, `rgba(34,211,238,${(0.85 * sc).toFixed(3)})`);
        ctx.beginPath();
        ctx.moveTo(tx, ty); ctx.lineTo(x, y);
        ctx.strokeStyle = trail;
        ctx.lineWidth   = 2 * sc;
        ctx.stroke();

        // Dot — tiny shadowBlur is OK for the small number of packets
        ctx.beginPath();
        ctx.arc(x, y, 3 * sc, 0, Math.PI * 2);
        ctx.fillStyle   = `rgba(200,248,255,${sc.toFixed(3)})`;
        ctx.shadowColor = "rgba(34,211,238,0.9)";
        ctx.shadowBlur  = 8;
        ctx.fill();
        ctx.shadowBlur  = 0;
      }
    }

    // ── Draw node ────────────────────────────────────────────────────────────
    // No shadowBlur — replaced with layered radial gradients (much faster).
    function drawNode(p: Particle) {
      const { sx, sy, sc, depth } = p;
      const pulse = Math.sin(p.pulsePhase + frame * p.pulseSpeed) * 0.12;
      const a     = Math.min(p.baseAlpha + pulse, 1) * (1 - depth * 0.32);
      const r     = (p.radius + (p.isHub ? Math.sin(p.pulsePhase + frame * p.pulseSpeed * 0.7) * 0.8 : 0)) * sc;

      if (p.isHub) {
        // Wide ambient bloom
        const bloom = ctx.createRadialGradient(sx, sy, 0, sx, sy, r * 16);
        bloom.addColorStop(0,    col(p.cv, a * 0.28));
        bloom.addColorStop(0.25, col(p.cv, a * 0.10));
        bloom.addColorStop(0.65, col(p.cv, a * 0.02));
        bloom.addColorStop(1,    col(p.cv, 0));
        ctx.beginPath(); ctx.arc(sx, sy, r * 16, 0, Math.PI * 2);
        ctx.fillStyle = bloom; ctx.fill();

        // Mid glow ring
        const ring = ctx.createRadialGradient(sx, sy, 0, sx, sy, r * 4.5);
        ring.addColorStop(0, col(p.cv, a * 0.65));
        ring.addColorStop(1, col(p.cv, 0));
        ctx.beginPath(); ctx.arc(sx, sy, r * 4.5, 0, Math.PI * 2);
        ctx.fillStyle = ring; ctx.fill();

        // Bright white-cyan core
        ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(218,252,255,${a.toFixed(3)})`; ctx.fill();
      } else {
        // Soft glow: two concentric circles — no gradient creation needed
        ctx.beginPath(); ctx.arc(sx, sy, r * 3.5, 0, Math.PI * 2);
        ctx.fillStyle = col(p.cv, a * 0.18); ctx.fill();
        ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fillStyle = col(p.cv, a);        ctx.fill();
      }
    }

    // ── Main loop ─────────────────────────────────────────────────────────────
    function step() {
      // 1. Own dark background
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = "rgb(3,7,18)";
      ctx.fillRect(0, 0, W, H);

      // 2. Perspective grid — behind network, source-over so it's subtle
      drawGrid();

      // 3. All network elements: additive blending for natural glow accumulation
      ctx.globalCompositeOperation = "lighter";

      if (frame % SPAWN === 0) spawnPacket();
      drawEdges();
      drawPackets();

      for (const p of particles) {
        // Re-project
        const proj = project(p.wx, p.wz);
        p.sx = proj.x; p.sy = proj.y; p.sc = proj.sc; p.depth = proj.depth;

        // Mouse repulsion (screen space → world space approx)
        const mdx = p.sx - mouseX, mdy = p.sy - mouseY;
        const md2 = mdx * mdx + mdy * mdy;
        if (md2 < REPEL * REPEL) {
          const md = Math.sqrt(md2), f = (1 - md / REPEL) * FORCE;
          p.vx += (mdx / md) * f;
          p.vz += (mdy / md) * f * 0.5;
        }

        p.vx *= 0.993; p.vz *= 0.993;
        const spd = Math.sqrt(p.vx * p.vx + p.vz * p.vz);
        if (spd > MXSPD) { p.vx = p.vx / spd * MXSPD; p.vz = p.vz / spd * MXSPD; }

        p.wx += p.vx; p.wz += p.vz;

        // Wrap world X; bounce world Z (don't let particles reach the horizon)
        if (p.wx < -W * 0.1)  p.wx = W * 1.1;
        else if (p.wx > W * 1.1) p.wx = -W * 0.1;
        if (p.wz < WORLD_Z * 0.03) { p.wz = WORLD_Z * 0.03; p.vz = Math.abs(p.vz); }
        else if (p.wz > WORLD_Z * 0.97) { p.wz = WORLD_Z * 0.97; p.vz = -Math.abs(p.vz); }

        drawNode(p);
      }

      // 4. Left-side fade — keep text area dark (desktop only)
      ctx.globalCompositeOperation = "source-over";
      if (W >= 768) {
        const lf = ctx.createLinearGradient(0, 0, W * 0.62, 0);
        lf.addColorStop(0,    "rgba(3,7,18,0.93)");
        lf.addColorStop(0.30, "rgba(3,7,18,0.65)");
        lf.addColorStop(0.60, "rgba(3,7,18,0.06)");
        lf.addColorStop(1,    "rgba(3,7,18,0)");
        ctx.fillStyle = lf;
        ctx.fillRect(0, 0, W, H);
      }

      frame++;
      rafId = requestAnimationFrame(step);
    }

    const onMM = (e: MouseEvent) => { mouseX = e.clientX; mouseY = e.clientY; };
    const onML = () => { mouseX = -9999; mouseY = -9999; };
    const onTM = (e: TouchEvent) => {
      if (e.touches.length) { mouseX = e.touches[0].clientX; mouseY = e.touches[0].clientY; }
    };
    const onTE = () => { mouseX = -9999; mouseY = -9999; };

    resize();
    step();

    window.addEventListener("resize",     resize);
    window.addEventListener("mousemove",  onMM);
    window.addEventListener("mouseleave", onML);
    window.addEventListener("touchmove",  onTM, { passive: true });
    window.addEventListener("touchend",   onTE);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize",     resize);
      window.removeEventListener("mousemove",  onMM);
      window.removeEventListener("mouseleave", onML);
      window.removeEventListener("touchmove",  onTM);
      window.removeEventListener("touchend",   onTE);
    };
  }, []);

  return (
    <div className="pointer-events-none absolute inset-0">
      <canvas ref={canvasRef} className="absolute inset-0" aria-hidden="true" />
      {cards.map(cfg => <DataCard key={cfg.id} cfg={cfg} />)}
    </div>
  );
}
