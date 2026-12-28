"use client";

import { useRef, useState } from "react";
import { BookOpen, Pause, Pencil, Play } from "lucide-react";
import CodeDrawer from "@/components/CodeDrawer";
import Explainers from "@/components/Explainers";
import { Btn, Seg, Stat, useTicker, useVisible } from "@/components/LabBits";
import { QuorumStore, type QuorumResult } from "@/lib/quorum";

const N = 5;
const PRESETS = [
  { id: "strong", label: "Consistent (R3 W3)", r: 3, w: 3 },
  { id: "reads", label: "Fast reads (R1 W5)", r: 1, w: 5 },
  { id: "loose", label: "Always up (R1 W1)", r: 1, w: 1 },
] as const;

const WRITEUP = [
  {
    name: "Why copies",
    complexity: "N replicas",
    body: "A database keeps several copies of every piece of data on different machines, so losing one machine loses nothing. The hard part is keeping the copies in agreement while machines crash and networks drop messages.",
  },
  {
    name: "Quorums",
    complexity: "R + W > N ⇒ every read sees the last write",
    body: "A write counts as done once W copies confirm it. A read asks R copies and keeps the newest answer. If R + W is more than N, any group you read from must overlap the group that took the last write, so you can never read old data. Dynamo-style stores such as Cassandra let you pick R and W per request.",
  },
  {
    name: "The trade-off",
    complexity: "consistency vs availability",
    body: "Bigger quorums are safer but need more machines up: with W = 5, one crashed copy blocks every write. Smaller quorums keep working through failures but can return stale data. Read repair helps: when a read spots an old copy, it updates it on the spot.",
  },
];

type Counts = { writes: number; failedWrites: number; reads: number; stale: number; failedReads: number };
const ZERO: Counts = { writes: 0, failedWrites: 0, reads: 0, stale: 0, failedReads: 0 };

export default function QuorumLab() {
  const [s] = useState(() => new QuorumStore(N, 3, 3));
  const [, force] = useState(0);
  const [last, setLast] = useState<{ kind: "read" | "write"; res: QuorumResult } | null>(null);
  const [counts, setCounts] = useState(ZERO);
  const [auto, setAuto] = useState(true);
  const [ref, visible] = useVisible<HTMLDivElement>();
  const clock = useRef(0);
  const nextWrite = useRef(true);

  const doWrite = () => {
    const res = s.write(`v${s.latest + 1}`);
    setLast({ kind: "write", res });
    setCounts((c) => (res.ok ? { ...c, writes: c.writes + 1 } : { ...c, failedWrites: c.failedWrites + 1 }));
  };
  const doRead = () => {
    const res = s.read();
    setLast({ kind: "read", res });
    setCounts((c) => (!res.ok ? { ...c, failedReads: c.failedReads + 1 } : { ...c, reads: c.reads + 1, stale: c.stale + (res.stale ? 1 : 0) }));
  };

  useTicker((dt) => {
    clock.current += dt;
    if (clock.current < 0.7) return;
    clock.current = 0;
    if (nextWrite.current) doWrite();
    else doRead();
    nextWrite.current = !nextWrite.current;
  }, auto && visible);

  const preset = PRESETS.find((p) => p.r === s.r && p.w === s.w)?.id ?? "strong";
  const setRW = (r: number, w: number) => {
    s.setQuorum(r, w);
    setCounts(ZERO);
    force((n) => n + 1);
  };
  const toggle = (id: number) => {
    s.setUp(id, !s.replicas[id].up);
    force((n) => n + 1);
  };
  const live = s.up().length;
  const acked = new Set(last?.res.acked ?? []);

  return (
    <div ref={ref}>
      <div className="rounded-2xl border border-white/[0.06] bg-gradient-to-br from-white/[0.03] to-transparent p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Seg label="Quorum sizes" value={preset} set={(id) => { const p = PRESETS.find((x) => x.id === id)!; setRW(p.r, p.w); }} options={PRESETS.map((p) => ({ id: p.id, label: p.label }))} />
          <span className={`rounded-full px-3 py-1 font-mono text-[11px] ${s.strong() ? "bg-emerald-400/10 text-emerald-300" : "bg-amber-400/10 text-amber-200"}`}>
            R {s.r} + W {s.w} {s.strong() ? ">" : "≤"} N {N}: {s.strong() ? "reads always fresh" : "reads can be stale"}
          </span>
        </div>

        {/* the replicas */}
        <div className="mt-5 grid grid-cols-5 gap-2 sm:gap-4">
          {s.replicas.map((x) => {
            const hit = acked.has(x.id);
            const behind = x.up && x.version < s.latest;
            return (
              <button
                key={x.id}
                type="button"
                onClick={() => toggle(x.id)}
                aria-label={`Replica ${x.id + 1}, ${x.up ? "up" : "down"}, holds ${x.value}. Click to ${x.up ? "crash" : "restart"} it.`}
                className={`rounded-xl border p-2 text-center transition-colors sm:p-3 ${
                  !x.up ? "border-rose-400/30 bg-rose-400/[0.06] opacity-60" : hit ? "border-cyan-300/60 bg-cyan-400/[0.12]" : "border-white/[0.08] bg-black/20 hover:border-white/20"
                }`}
              >
                <div className="text-[10px] uppercase tracking-widest text-slate-500">copy {x.id + 1}</div>
                <div className={`mt-1 font-mono text-sm font-bold ${!x.up ? "text-rose-300" : behind ? "text-amber-200" : "text-white"}`}>{x.up ? x.value : "down"}</div>
                <div className="mt-0.5 hidden font-mono text-[10px] text-slate-500 sm:block">{x.up ? (behind ? "behind" : "current") : "click to restart"}</div>
              </button>
            );
          })}
        </div>
        <p className="mt-2 font-mono text-[10px] text-slate-500">Click a copy to crash it or bring it back. Highlighted copies answered the last request. Newest write: v{s.latest}.</p>

        <p className="mt-3 min-h-[2.5rem] text-sm" aria-live="polite">
          {!last ? (
            <span className="text-slate-400">Writing and reading every 0.7 s…</span>
          ) : !last.res.ok ? (
            <span className="text-rose-200">The {last.kind} failed: {last.res.reason}. That is the price of a big quorum when machines are down.</span>
          ) : last.kind === "write" ? (
            <span className="text-cyan-100">Wrote {last.res.value}: {last.res.acked.length} copies confirmed it (needed {s.w}).</span>
          ) : last.res.stale ? (
            <span className="text-amber-200">Read returned {last.res.value}, but the newest is v{s.latest}. A stale read: none of the {s.r} copies asked had the last write.</span>
          ) : (
            <span className="text-emerald-300">
              Read returned {last.res.value}, the newest value.{last.res.repaired?.length ? ` Read repair updated ${last.res.repaired.length} old cop${last.res.repaired.length > 1 ? "ies" : "y"}.` : ""}
            </span>
          )}
        </p>

        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat label="writes ok" value={counts.writes} />
          <Stat label="failed" value={counts.failedWrites + counts.failedReads} tone={counts.failedWrites + counts.failedReads ? "text-rose-300" : "text-white"} />
          <Stat label="reads" value={counts.reads} />
          <Stat label="stale reads" value={counts.stale} tone={counts.stale ? "text-amber-200" : "text-emerald-300"} />
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <Btn primary onClick={doWrite}><Pencil size={14} /> Write</Btn>
          <Btn onClick={doRead}><BookOpen size={14} /> Read</Btn>
          <Btn onClick={() => setAuto(!auto)}>{auto ? <Pause size={14} /> : <Play size={14} />} {auto ? "Pause" : "Auto"}</Btn>
          <span className="self-center font-mono text-[11px] text-slate-500">{live} of {N} copies up</span>
        </div>
      </div>

      <CodeDrawer id="quorum" tabs={[{ label: "Quorum store", names: ["QuorumStore"] }]} />
      <Explainers items={WRITEUP} />
    </div>
  );
}
