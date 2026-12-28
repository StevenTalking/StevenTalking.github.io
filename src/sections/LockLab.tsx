"use client";

import { useRef, useState } from "react";
import { FastForward, RotateCcw, StepForward } from "lucide-react";
import CodeDrawer from "@/components/CodeDrawer";
import Explainers from "@/components/Explainers";
import { Btn, Seg } from "@/components/LabBits";
import { Scheduler, type Instr, type ScenarioId } from "@/lib/concurrency";

const OPTIONS: { id: ScenarioId; label: string }[] = [
  { id: "race", label: "1. No lock" },
  { id: "locked", label: "2. With a lock" },
  { id: "deadlock", label: "3. Two locks" },
  { id: "ordered", label: "4. Same lock order" },
];

const SETUP: Record<ScenarioId, string> = {
  race: "A bank balance of 100. One thread adds 50, the other takes 30, so it should end at 120. Each thread reads the balance, works out the new number, then writes it back. Run it a few times.",
  locked: "Same two updates, but each thread takes a lock first. Only one thread can hold it, so the other has to wait its turn.",
  deadlock: "Two transfers between Alice and Bob, in opposite directions. Each locks the account it takes money from, then the other one.",
  ordered: "The same two transfers, but both always lock Alice's account first, then Bob's.",
};

const WRITEUP = [
  {
    name: "Race condition",
    complexity: "read, change, write is three steps",
    body: "The computer can pause a thread between any two steps and run the other. If both read the balance before either writes, the second write wipes out the first: a lost update. It only happens with some timings, which is why these bugs pass testing and show up in production.",
  },
  {
    name: "Locks",
    complexity: "mutual exclusion",
    body: "A lock lets only one thread into a block of code at a time. The read, change and write then happen as one unit, so no update is lost. The cost is waiting: while one thread holds the lock, the other stands still.",
  },
  {
    name: "Deadlock",
    complexity: "a cycle of waiting",
    body: "With two locks, each thread can grab one and then wait forever for the other's. Neither can move again. The standard fix is to always take locks in the same order everywhere, which makes the cycle impossible. Databases detect deadlocks and cancel one of the transactions instead.",
  },
];

const fmt = (i: Instr) =>
  i.op === "read" ? `read ${i.v}` : i.op === "add" ? `${i.n > 0 ? "add" : "subtract"} ${Math.abs(i.n)}` : i.op === "write" ? `write ${i.v}` : `${i.op} ${i.l}`;

export default function LockLab() {
  const [scenario, setScenario] = useState<ScenarioId>("race");
  const seed = useRef(3);
  const [sched, setSched] = useState(() => new Scheduler("race", 3));
  const [, force] = useState(0);

  const restart = (id = scenario) => {
    seed.current++;
    setSched(new Scheduler(id, seed.current));
  };
  const pick = (id: ScenarioId) => {
    setScenario(id);
    restart(id);
  };
  const step = (which?: number) => {
    sched.step(which);
    force((n) => n + 1);
  };
  const runAll = () => {
    sched.run();
    force((n) => n + 1);
  };

  const state = sched.state();
  const expected = sched.expected();
  const vars = Object.entries(sched.vars);
  const wrong = state === "done" && vars.some(([k, v]) => expected[k] !== v);
  const last = sched.log[sched.log.length - 1];

  let verdict: React.ReactNode = <span className="text-slate-400">Step one instruction at a time, or let the scheduler pick the order.</span>;
  if (state === "deadlock")
    verdict = (
      <span className="text-rose-200">
        Deadlock. {sched.threads[0].name} holds one lock and waits for the other; {sched.threads[1].name} holds that one and waits for the first. Neither can ever move. Try option 4.
      </span>
    );
  else if (wrong)
    verdict = (
      <span className="text-rose-200">
        Lost update: it should be {Object.values(expected).join(" and ")}, but it is {vars.map(([, v]) => v).join(" and ")}. Both threads read the old value before either wrote. Try option 2.
      </span>
    );
  else if (state === "done")
    verdict = <span className="text-emerald-300">Correct: {vars.map(([k, v]) => `${k} = ${v}`).join(", ")}. {scenario === "race" ? "This time the timing was lucky. Run it again." : ""}</span>;
  else if (last) verdict = <span className="text-slate-200">{sched.threads[last.thread].name} {last.note}.</span>;

  return (
    <div>
      <div className="rounded-2xl border border-white/[0.06] bg-gradient-to-br from-white/[0.03] to-transparent p-4 sm:p-6">
        <Seg label="Scenario" value={scenario} set={pick} options={OPTIONS} />
        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-slate-300">{SETUP[scenario]}</p>

        <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto_1fr]">
          {sched.threads.map((t, i) => (
            <div key={t.name} className={`min-w-0 rounded-xl border p-3 ${i === 0 ? "border-cyan-400/20 sm:order-1" : "border-amber-400/20 sm:order-3"}`}>
              <div className="mb-2 flex items-baseline justify-between">
                <span className={`text-sm font-semibold ${i === 0 ? "text-cyan-200" : "text-amber-200"}`}>{t.name}</span>
                <span className="font-mono text-[10px] text-slate-500">holds {Object.entries(sched.held).filter(([, h]) => h === i).map(([l]) => l).join(", ") || "nothing"} · working copy {t.reg}</span>
              </div>
              <ol className="space-y-0.5 font-mono text-[11px]">
                {t.prog.map((ins, j) => (
                  <li
                    key={j}
                    className={`rounded px-2 py-0.5 ${j < t.pc ? "text-slate-600 line-through decoration-slate-700" : j === t.pc ? (sched.canRun(i) ? "bg-white/[0.08] text-white" : "bg-rose-400/15 text-rose-200") : "text-slate-400"}`}
                  >
                    {j === t.pc ? "▶ " : "  "}
                    {fmt(ins)}
                    {j === t.pc && !sched.canRun(i) && t.pc < t.prog.length ? "  (waiting)" : ""}
                  </li>
                ))}
              </ol>
              <button
                type="button"
                disabled={!sched.canRun(i)}
                onClick={() => step(i)}
                className="mt-2 w-full rounded-lg border border-white/10 px-3 py-1.5 text-xs text-slate-300 transition-colors hover:bg-white/[0.05] disabled:opacity-30"
              >
                Run {t.name}&apos;s next step
              </button>
            </div>
          ))}
          <div className="flex flex-row items-center justify-center gap-3 sm:order-2 sm:flex-col">
            {vars.map(([k, v]) => (
              <div key={k} className="rounded-xl border border-white/[0.08] bg-black/30 px-4 py-2 text-center">
                <div className="text-[10px] uppercase tracking-widest text-slate-500">{k}</div>
                <div className="font-mono text-xl font-bold text-white">{v}</div>
              </div>
            ))}
          </div>
        </div>

        <p className="mt-4 min-h-[2.5rem] text-sm" aria-live="polite">{verdict}</p>

        <div className="mt-3 flex flex-wrap gap-2">
          <Btn primary disabled={state !== "running"} onClick={() => step()}><StepForward size={14} /> Random next step</Btn>
          <Btn disabled={state !== "running"} onClick={runAll}><FastForward size={14} /> Run to the end</Btn>
          <Btn onClick={() => restart()}><RotateCcw size={14} /> Run again</Btn>
        </div>
      </div>

      <CodeDrawer id="locks" tabs={[{ label: "Scheduler", names: ["Scheduler"] }]} />
      <Explainers items={WRITEUP} />
    </div>
  );
}
