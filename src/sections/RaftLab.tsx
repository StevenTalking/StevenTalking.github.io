"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Play, Power, RotateCcw, Send } from "lucide-react";
import CodeDrawer from "@/components/CodeDrawer";
import Explainers from "@/components/Explainers";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { RaftCluster, type InFlight, type RaftNode } from "@/lib/raft";
import { mulberry32 } from "@/lib/simulations";

const N = 5;
const CX = 200;
const CY = 128;
const R = 96;
const NODE_R = 25;
const AUTO_WRITE_S = 2.6;
const pos = (i: number) => {
  const a = -Math.PI / 2 + (i * 2 * Math.PI) / N;
  return [CX + R * Math.cos(a), CY + R * Math.sin(a)] as const;
};

const ROLE_COLOR = { leader: "#fbbf24", candidate: "#a78bfa", follower: "#22d3ee" } as const;
// each term gets its own hue in the log strips, so you can see which leader wrote what
const termColor = (term: number) => `hsl(${(term * 67 + 190) % 360} 70% 62%)`;

const WRITEUP = [
  {
    name: "Leader election",
    complexity: "randomized timeouts, one vote per term",
    body: "Every follower waits a random 1.6 to 3.2 seconds to hear from a leader. The first to give up becomes a candidate, bumps the term and asks for votes; each server votes once per term, so at most one candidate can collect a majority. Stop the leader and watch the timer rings: one runs out first, and a new leader takes over in a later term.",
  },
  {
    name: "Log replication",
    complexity: "commits on a majority",
    body: "Writes go to the leader, which appends them to its log and sends them out with its heartbeats. An entry is committed once a majority stores it, and only then is it safe to apply. A follower that missed entries is caught up by the leader backing up one entry at a time until their logs agree, then sending the rest.",
  },
  {
    name: "Why a majority",
    complexity: "tolerates ⌊(n−1)/2⌋ failures",
    body: "Any two majorities of five share at least one server, so a new leader always overlaps with whoever stored the last committed entry, and a vote is only granted to a candidate whose log is at least as up to date. That is why committed writes survive a leader crash. Stop three servers and writes stop committing: safety holds, availability does not.",
  },
];

type Snapshot = {
  t: number;
  nodes: RaftNode[];
  msgs: InFlight[];
  events: { t: number; text: string }[];
};

function snapshot(c: RaftCluster): Snapshot {
  return {
    t: c.t,
    nodes: c.nodes.map((n) => ({ ...n, log: n.log.slice(), votes: new Set(n.votes) })),
    msgs: c.inFlight.slice(),
    events: c.events.slice(-3),
  };
}

const CMDS = ["x=1", "y=7", "x=4", "z=2", "y=9", "x=6", "z=5", "y=3"];

export default function RaftLab() {
  const reduceMotion = usePrefersReducedMotion();
  const [playChoice, setPlayChoice] = useState<boolean | null>(null);
  const playing = playChoice ?? !reduceMotion;
  const cluster = useRef<RaftCluster | null>(null);
  const [view, setView] = useState<Snapshot | null>(null);
  const [visible, setVisible] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const writes = useRef({ next: 1.5, i: 0 });

  const make = () => {
    const c = new RaftCluster(N, mulberry32(Math.floor(Math.random() * 1e9)));
    writes.current = { next: 1.5, i: 0 };
    return c;
  };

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
      if (!cluster.current) cluster.current = make();
      const c = cluster.current;
      c.advance(dt);
      // a client keeps writing, so there is always something to replicate
      if (c.t >= writes.current.next) {
        writes.current.next = c.t + AUTO_WRITE_S;
        if (c.leader()) c.write(CMDS[writes.current.i++ % CMDS.length]);
      }
      if (now - lastView > 33) {
        lastView = now;
        setView(snapshot(c));
      }
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [playing, visible]);

  const act = (f: (c: RaftCluster) => void) => {
    if (!cluster.current) cluster.current = make();
    f(cluster.current);
    setView(snapshot(cluster.current));
  };
  const toggle = (id: number) => act((c) => (c.nodes[id].alive ? c.stop(id) : c.restart(id)));

  const nodes = view?.nodes;
  const leader = nodes?.find((n) => n.alive && n.role === "leader") ?? null;
  const up = nodes ? nodes.filter((n) => n.alive).length : N;
  const committed = nodes ? Math.max(0, ...nodes.filter((n) => n.alive).map((n) => n.commit)) : 0;
  const t = view?.t ?? 0;
  const maxLog = 12;

  return (
    <div>
      <p className="mb-5 max-w-3xl text-sm leading-relaxed text-slate-300">
        Five servers agree on one log with the Raft protocol (the one inside etcd, Consul and CockroachDB). Tap a
        server to stop it. Stop the leader and the rest elect a new one; stop three and writes can no longer commit.
      </p>

      <div
        ref={wrapRef}
        className="rounded-2xl border border-white/[0.06] bg-gradient-to-br from-white/[0.03] to-transparent p-4 sm:p-6"
      >
        <div className="grid gap-5 lg:grid-cols-[1.15fr_1fr]">
          <svg viewBox="0 0 400 262" className="w-full" role="img" aria-label={`Raft cluster: ${leader ? `server ${leader.id + 1} leads term ${leader.term}` : "no leader"}, ${up} of ${N} servers up`}>
            {/* links */}
            {Array.from({ length: N }, (_, i) =>
              Array.from({ length: N }, (_, j) => {
                if (j <= i) return null;
                const [x1, y1] = pos(i);
                const [x2, y2] = pos(j);
                return <line key={`${i}-${j}`} x1={x1} y1={y1} x2={x2} y2={y2} stroke="rgba(148,163,184,0.08)" />;
              })
            )}
            {/* messages in flight */}
            {view?.msgs.map((m, k) => {
              const [x1, y1] = pos(m.from);
              const [x2, y2] = pos(m.to);
              const p = Math.min(1, Math.max(0, (t - m.sentAt) / (m.arriveAt - m.sentAt)));
              const x = x1 + (x2 - x1) * p;
              const y = y1 + (y2 - y1) * p;
              const msg = m.msg;
              const color =
                msg.kind === "vote-request" ? "#a78bfa"
                : msg.kind === "vote" ? (msg.granted ? "#34d399" : "#fb7185")
                : msg.kind === "append" ? (msg.entries.length ? "#fbbf24" : "#22d3ee")
                : "rgba(148,163,184,0.6)";
              const r = msg.kind === "append" && msg.entries.length ? 4 : msg.kind === "append-reply" ? 2 : 3;
              return <circle key={k} cx={x} cy={y} r={r} fill={color} />;
            })}
            {/* servers */}
            {(nodes ?? Array.from({ length: N }, (_, id) => ({ id, alive: true, role: "follower", term: 0 }) as RaftNode)).map((n) => {
              const [x, y] = pos(n.id);
              const color = n.alive ? ROLE_COLOR[n.role] : "#475569";
              const span = n.electionAt - n.timerFrom;
              const left = n.alive && n.role !== "leader" && span > 0 ? Math.max(0, (n.electionAt - t) / span) : 0;
              const C = 2 * Math.PI * (NODE_R + 5);
              return (
                <g
                  key={n.id}
                  role="button"
                  tabIndex={0}
                  aria-label={`Server ${n.id + 1}, ${n.alive ? n.role : "stopped"}, term ${n.term}. Press to ${n.alive ? "stop" : "restart"} it.`}
                  onClick={() => toggle(n.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      toggle(n.id);
                    }
                  }}
                  className="cursor-pointer outline-none [&:focus-visible>circle:first-of-type]:stroke-white"
                >
                  {n.role === "leader" && n.alive && <circle cx={x} cy={y} r={NODE_R + 9} fill="#fbbf24" opacity={0.12} />}
                  <circle cx={x} cy={y} r={NODE_R} fill="rgb(6,10,22)" stroke={color} strokeWidth={2} opacity={n.alive ? 1 : 0.6} />
                  {/* election timer: the ring empties until this server gives up on the leader */}
                  {left > 0 && (
                    <circle
                      cx={x}
                      cy={y}
                      r={NODE_R + 5}
                      fill="none"
                      stroke={color}
                      strokeOpacity={0.45}
                      strokeWidth={2}
                      strokeDasharray={`${C * left} ${C}`}
                      transform={`rotate(-90 ${x} ${y})`}
                    />
                  )}
                  <text x={x} y={y - 3} textAnchor="middle" className="fill-white font-mono" fontSize={12} fontWeight={600}>
                    S{n.id + 1}
                  </text>
                  <text x={x} y={y + 11} textAnchor="middle" className="font-mono" fontSize={8.5} fill={n.alive ? color : "#64748b"}>
                    {n.alive ? (n.role === "leader" ? "leader" : n.role === "candidate" ? "candidate" : "follower") : "stopped"}
                  </text>
                  <text x={x} y={y + NODE_R + 17} textAnchor="middle" className="font-mono" fontSize={8} fill="#64748b">
                    term {n.term}
                  </text>
                  {!n.alive && (
                    <path d={`M${x + 13} ${y - 25}l9 9m0 -9l-9 9`} stroke="#fb7185" strokeWidth={2.2} strokeLinecap="round" />
                  )}
                </g>
              );
            })}
          </svg>

          <div className="flex min-w-0 flex-col gap-4">
            <div className="grid grid-cols-3 gap-2 font-mono">
              <div className="rounded-lg border border-white/[0.06] bg-black/20 px-3 py-2">
                <div className="text-[10px] uppercase tracking-widest text-slate-500">leader</div>
                <div className={`text-lg font-bold ${leader ? "text-amber-300" : "text-rose-300"}`}>{leader ? `S${leader.id + 1}` : "none"}</div>
              </div>
              <div className="rounded-lg border border-white/[0.06] bg-black/20 px-3 py-2">
                <div className="text-[10px] uppercase tracking-widest text-slate-500">servers up</div>
                <div className={`text-lg font-bold ${up >= 3 ? "text-white" : "text-rose-300"}`}>{up} of {N}</div>
              </div>
              <div className="rounded-lg border border-white/[0.06] bg-black/20 px-3 py-2">
                <div className="text-[10px] uppercase tracking-widest text-slate-500">committed</div>
                <div className="text-lg font-bold text-emerald-300">{committed}</div>
              </div>
            </div>

            {/* each server's log: filled squares are committed */}
            <div className="space-y-1.5" aria-label="Each server's log">
              {nodes?.map((n) => {
                const from = Math.max(0, n.log.length - maxLog);
                return (
                  <div key={n.id} className="flex items-center gap-2">
                    <span className={`w-6 font-mono text-[11px] ${n.alive ? "text-slate-400" : "text-slate-600 line-through"}`}>S{n.id + 1}</span>
                    <div className="flex gap-1">
                      {n.log.slice(from).map((e, k) => {
                        const idx = from + k + 1;
                        const done = idx <= n.commit;
                        return (
                          <span
                            key={idx}
                            title={`entry ${idx}: ${e.cmd}, term ${e.term}${done ? ", committed" : ""}`}
                            className="h-3.5 w-3.5 rounded-[3px] border sm:h-4 sm:w-4"
                            style={{ borderColor: termColor(e.term), background: done ? termColor(e.term) : "transparent", opacity: n.alive ? 1 : 0.45 }}
                          />
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            <ul className="min-h-[3.6rem] space-y-0.5 font-mono text-[11px] leading-snug text-slate-400" aria-live="polite">
              {view?.events.slice().reverse().map((e, k) => (
                <li key={`${e.t}-${k}`} className={k === 0 ? "text-slate-200" : ""}>
                  <span className="text-slate-600">{e.t.toFixed(1)}s</span> {e.text}
                </li>
              ))}
            </ul>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={!leader}
                onClick={() => leader && act((c) => c.stop(leader.id))}
                className="inline-flex items-center gap-2 rounded-lg border border-rose-400/40 bg-rose-400/10 px-3.5 py-2 text-sm text-rose-200 transition-colors hover:bg-rose-400/20 disabled:opacity-40"
              >
                <Power size={14} /> Stop the leader
              </button>
              <button
                type="button"
                disabled={!leader}
                onClick={() => act((c) => c.write(CMDS[writes.current.i++ % CMDS.length]))}
                className="inline-flex items-center gap-2 rounded-lg border border-white/10 px-3.5 py-2 text-sm text-slate-300 transition-colors hover:bg-white/[0.05] disabled:opacity-40"
              >
                <Send size={14} /> Write
              </button>
              <button
                type="button"
                onClick={() => setPlayChoice(!playing)}
                aria-pressed={!playing}
                className="inline-flex items-center gap-2 rounded-lg border border-white/10 px-3.5 py-2 text-sm text-slate-300 transition-colors hover:bg-white/[0.05]"
              >
                {playing ? <Pause size={14} /> : <Play size={14} />} {playing ? "Pause" : "Play"}
              </button>
              <button
                type="button"
                aria-label="Restart the cluster"
                onClick={() => {
                  cluster.current = make();
                  setView(snapshot(cluster.current));
                }}
                className="rounded-lg border border-white/10 px-3 py-2 text-slate-300 transition-colors hover:bg-white/[0.05]"
              >
                <RotateCcw size={14} />
              </button>
            </div>
          </div>
        </div>
        <p className="mt-3 font-mono text-[10px] leading-relaxed text-slate-400">
          <span className="text-violet-300">●</span> vote request <span className="ml-2 text-emerald-300">●</span> vote{" "}
          <span className="ml-2 text-cyan-300">●</span> heartbeat <span className="ml-2 text-amber-300">●</span> new entries. Rings
          around followers are their election timers.
        </p>
      </div>

      <CodeDrawer id="raft" tabs={[{ label: "Raft cluster", names: ["RaftCluster"] }]} />
      <Explainers items={WRITEUP} />
    </div>
  );
}
