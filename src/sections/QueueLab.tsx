"use client";

import { useRef, useState } from "react";
import { Pause, Play, RotateCcw } from "lucide-react";
import CodeDrawer from "@/components/CodeDrawer";
import Explainers from "@/components/Explainers";
import { Btn, Stat, useTicker, useVisible } from "@/components/LabBits";
import { MessageQueue, type QueueConfig } from "@/lib/queue";

const WRITEUP = [
  {
    name: "Why queues",
    complexity: "decouple producer from consumer",
    body: "A queue lets the part of a system that creates work (taking orders, say) run at its own pace while workers handle it at theirs. Short bursts are soaked up by the queue. But if work keeps arriving faster than workers finish it, no queue is big enough: it fills, and something has to give.",
  },
  {
    name: "Backpressure",
    complexity: "slow the sender, don't lose the work",
    body: "When the queue is full you can drop new messages (fast, but work is lost) or push back on the producers so they wait (nothing is lost, but they slow down). Pushing back is backpressure. It keeps the whole system honest about how much work it can really do.",
  },
  {
    name: "Retries and dead letters",
    complexity: "delay = 0.25 s × 2^(attempt−1)",
    body: "Some failures pass on their own, like a timeout, so the message is tried again after a delay that doubles each time, which stops a struggling service from being hammered. Some never pass, like bad data. After a few tries those go to a dead-letter queue, a holding area where a person can look at them, instead of blocking everything else forever.",
  },
];

const INITIAL: QueueConfig = { produceRate: 14, consumers: 2, serviceRate: 6, capacity: 40, failRate: 0.15, poisonRate: 0.04, maxRetries: 3, backpressure: false };

export default function QueueLab() {
  const [cfg, setCfg] = useState(INITIAL);
  const [playing, setPlaying] = useState(true);
  const [q, setQ] = useState(() => new MessageQueue());
  const [, force] = useState(0);
  const [ref, visible] = useVisible<HTMLDivElement>();
  const acc = useRef(0);

  useTicker((dt) => {
    q.step(cfg, dt);
    acc.current += dt;
    if (acc.current > 0.1) {
      acc.current = 0;
      force((n) => n + 1);
    }
  }, playing && visible);

  const cap = q.capacityPerSecond(cfg);
  const over = cfg.produceRate > cap;
  const fill = q.queue.length / cfg.capacity;
  const set = (patch: Partial<QueueConfig>) => setCfg((c) => ({ ...c, ...patch }));
  const reset = () => {
    setQ(new MessageQueue());
  };

  const verdict = over
    ? cfg.backpressure
      ? `Producers want ${cfg.produceRate}/s but workers finish ${cap}/s. The queue is full, so producers are told to wait: nothing is lost, they just slow down.`
      : `Producers send ${cfg.produceRate}/s but workers finish only ${cap}/s. The queue fills up and new messages are thrown away. Turn on backpressure or add workers.`
    : `Workers finish up to ${cap}/s and producers send ${cfg.produceRate}/s, so the queue stays short.`;

  return (
    <div ref={ref}>
      <div className="rounded-2xl border border-white/[0.06] bg-gradient-to-br from-white/[0.03] to-transparent p-4 sm:p-6">
        {/* the pipeline */}
        <div className="grid items-center gap-3 sm:grid-cols-[auto_1fr_auto]">
          <div className="rounded-xl border border-cyan-400/20 bg-cyan-400/[0.05] px-3 py-2 text-center">
            <div className="text-xs text-slate-400">producers</div>
            <div className="font-mono text-sm text-cyan-200">{cfg.produceRate}/s</div>
          </div>
          <div>
            <div className="mb-1 flex justify-between font-mono text-[10px] text-slate-500">
              <span>queue {q.queue.length}/{cfg.capacity}</span>
              <span>{q.waiting.length} waiting to retry</span>
            </div>
            <div className="flex h-8 gap-[2px] overflow-hidden rounded-lg border border-white/[0.08] bg-black/30 p-1" role="img" aria-label={`Queue holds ${q.queue.length} of ${cfg.capacity} messages`}>
              {Array.from({ length: cfg.capacity }, (_, i) => {
                const m = q.queue[i];
                return (
                  <span
                    key={i}
                    className="h-full flex-1 rounded-[2px] transition-colors"
                    style={{ background: !m ? "rgba(255,255,255,0.03)" : m.poison ? "#fb7185" : m.attempts > 0 ? "#fbbf24" : "#22d3ee" }}
                  />
                );
              })}
            </div>
            <div className="mt-1 h-1 overflow-hidden rounded-full bg-white/[0.05]">
              <div className="h-full transition-all" style={{ width: `${Math.min(100, fill * 100)}%`, background: fill > 0.9 ? "#fb7185" : fill > 0.6 ? "#fbbf24" : "#34d399" }} />
            </div>
          </div>
          <div className="rounded-xl border border-emerald-400/20 bg-emerald-400/[0.05] px-3 py-2 text-center">
            <div className="text-xs text-slate-400">{cfg.consumers} workers</div>
            <div className="font-mono text-sm text-emerald-200">{cap}/s max</div>
          </div>
        </div>
        <p className={`mt-4 text-sm ${over && !cfg.backpressure ? "text-rose-200" : over ? "text-amber-200" : "text-emerald-200"}`} aria-live="polite">
          {verdict}
        </p>

        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-5">
          <Stat label="done" value={q.totals.done} tone="text-emerald-300" />
          <Stat label="dropped" value={q.totals.dropped} tone={q.totals.dropped ? "text-rose-300" : "text-white"} />
          <Stat label="held back" value={q.totals.throttled} tone={q.totals.throttled ? "text-amber-200" : "text-white"} />
          <Stat label="retries" value={q.totals.retried} tone="text-amber-200" />
          <Stat label="dead letters" value={q.totals.dead} tone={q.totals.dead ? "text-rose-300" : "text-white"} />
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <label className="flex items-center gap-3 text-sm text-slate-300">
            <span className="w-28 shrink-0">Producers</span>
            <input type="range" min={2} max={30} value={cfg.produceRate} onChange={(e) => set({ produceRate: +e.target.value })} className="w-full accent-cyan-400" aria-valuetext={`${cfg.produceRate} messages per second`} />
            <span className="w-12 shrink-0 text-right font-mono text-xs text-slate-400">{cfg.produceRate}/s</span>
          </label>
          <label className="flex items-center gap-3 text-sm text-slate-300">
            <span className="w-28 shrink-0">Workers</span>
            <input type="range" min={1} max={6} value={cfg.consumers} onChange={(e) => set({ consumers: +e.target.value })} className="w-full accent-cyan-400" aria-valuetext={`${cfg.consumers} workers`} />
            <span className="w-12 shrink-0 text-right font-mono text-xs text-slate-400">{cfg.consumers}</span>
          </label>
          <label className="flex items-center gap-3 text-sm text-slate-300">
            <span className="w-28 shrink-0">Passing failures</span>
            <input type="range" min={0} max={50} value={Math.round(cfg.failRate * 100)} onChange={(e) => set({ failRate: +e.target.value / 100 })} className="w-full accent-amber-400" aria-valuetext={`${Math.round(cfg.failRate * 100)} percent`} />
            <span className="w-12 shrink-0 text-right font-mono text-xs text-slate-400">{Math.round(cfg.failRate * 100)}%</span>
          </label>
          <label className="flex items-center gap-3 text-sm text-slate-300">
            <span className="w-28 shrink-0">Bad messages</span>
            <input type="range" min={0} max={20} value={Math.round(cfg.poisonRate * 100)} onChange={(e) => set({ poisonRate: +e.target.value / 100 })} className="w-full accent-rose-400" aria-valuetext={`${Math.round(cfg.poisonRate * 100)} percent`} />
            <span className="w-12 shrink-0 text-right font-mono text-xs text-slate-400">{Math.round(cfg.poisonRate * 100)}%</span>
          </label>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Btn pressed={cfg.backpressure} onClick={() => set({ backpressure: !cfg.backpressure })}>
            Backpressure {cfg.backpressure ? "on" : "off"}
          </Btn>
          <Btn onClick={() => setPlaying(!playing)} label={playing ? "Pause" : "Play"}>
            {playing ? <Pause size={14} /> : <Play size={14} />} {playing ? "Pause" : "Play"}
          </Btn>
          <Btn onClick={reset} label="Reset the counters">
            <RotateCcw size={14} />
          </Btn>
        </div>
        <p className="mt-3 font-mono text-[10px] leading-relaxed text-slate-500">
          Each worker handles {cfg.serviceRate} messages/s. A failed message waits 0.25 s, then 0.5 s, then 1 s before its next try; after {cfg.maxRetries} retries it goes to the dead-letter queue.
          <span className="ml-2 text-cyan-300">■</span> new <span className="text-amber-300">■</span> retry <span className="text-rose-300">■</span> bad data
        </p>
      </div>

      <CodeDrawer id="queues" tabs={[{ label: "Message queue", names: ["MessageQueue"] }]} />
      <Explainers items={WRITEUP} />
    </div>
  );
}
