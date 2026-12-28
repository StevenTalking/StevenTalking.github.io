// Two threads sharing memory, run one instruction at a time by a scheduler that may switch between them anywhere.
// It shows a lost update (a race), the lock that fixes it, and the deadlock two locks can cause.
import { mulberry32 } from "./simulations";

export type Instr =
  | { op: "read"; v: string } // copy a shared variable into this thread's register
  | { op: "add"; n: number } // change the register
  | { op: "write"; v: string } // store the register back
  | { op: "lock"; l: string }
  | { op: "unlock"; l: string };

export type Thread = { name: string; prog: Instr[]; pc: number; reg: number };
export type Event = { thread: number; instr: Instr; note: string };
export type RunState = "running" | "done" | "deadlock";

export const SCENARIOS = {
  race: {
    vars: { balance: 100 },
    progs: [
      [{ op: "read", v: "balance" }, { op: "add", n: 50 }, { op: "write", v: "balance" }],
      [{ op: "read", v: "balance" }, { op: "add", n: -30 }, { op: "write", v: "balance" }],
    ],
  },
  locked: {
    vars: { balance: 100 },
    progs: [
      [{ op: "lock", l: "A" }, { op: "read", v: "balance" }, { op: "add", n: 50 }, { op: "write", v: "balance" }, { op: "unlock", l: "A" }],
      [{ op: "lock", l: "A" }, { op: "read", v: "balance" }, { op: "add", n: -30 }, { op: "write", v: "balance" }, { op: "unlock", l: "A" }],
    ],
  },
  // two transfers in opposite directions, each locking its "from" account first
  deadlock: {
    vars: { alice: 100, bob: 100 },
    progs: [
      [{ op: "lock", l: "alice" }, { op: "lock", l: "bob" }, { op: "read", v: "alice" }, { op: "add", n: -20 }, { op: "write", v: "alice" }, { op: "read", v: "bob" }, { op: "add", n: 20 }, { op: "write", v: "bob" }, { op: "unlock", l: "bob" }, { op: "unlock", l: "alice" }],
      [{ op: "lock", l: "bob" }, { op: "lock", l: "alice" }, { op: "read", v: "bob" }, { op: "add", n: -10 }, { op: "write", v: "bob" }, { op: "read", v: "alice" }, { op: "add", n: 10 }, { op: "write", v: "alice" }, { op: "unlock", l: "alice" }, { op: "unlock", l: "bob" }],
    ],
  },
  // the fix: both transfers take the locks in the same (alphabetical) order
  ordered: {
    vars: { alice: 100, bob: 100 },
    progs: [
      [{ op: "lock", l: "alice" }, { op: "lock", l: "bob" }, { op: "read", v: "alice" }, { op: "add", n: -20 }, { op: "write", v: "alice" }, { op: "read", v: "bob" }, { op: "add", n: 20 }, { op: "write", v: "bob" }, { op: "unlock", l: "bob" }, { op: "unlock", l: "alice" }],
      [{ op: "lock", l: "alice" }, { op: "lock", l: "bob" }, { op: "read", v: "bob" }, { op: "add", n: -10 }, { op: "write", v: "bob" }, { op: "read", v: "alice" }, { op: "add", n: 10 }, { op: "write", v: "alice" }, { op: "unlock", l: "bob" }, { op: "unlock", l: "alice" }],
    ],
  },
} satisfies Record<string, { vars: Record<string, number>; progs: Instr[][] }>;
export type ScenarioId = keyof typeof SCENARIOS;

export class Scheduler {
  vars: Record<string, number>;
  threads: Thread[];
  held: Record<string, number> = {}; // lock name -> thread index holding it
  log: Event[] = [];
  private rand: () => number;
  constructor(readonly scenario: ScenarioId, seed = 1, readonly names = ["Thread 1", "Thread 2"]) {
    const s = SCENARIOS[scenario];
    this.vars = { ...s.vars };
    this.threads = s.progs.map((prog, i) => ({ name: names[i], prog: prog as Instr[], pc: 0, reg: 0 }));
    this.rand = mulberry32(seed);
  }

  /** A thread can run unless it is finished or waiting for a lock someone else holds. */
  canRun(i: number) {
    const t = this.threads[i];
    if (t.pc >= t.prog.length) return false;
    const ins = t.prog[t.pc];
    return !(ins.op === "lock" && this.held[ins.l] !== undefined && this.held[ins.l] !== i);
  }

  state(): RunState {
    if (this.threads.every((t) => t.pc >= t.prog.length)) return "done";
    return this.threads.some((_, i) => this.canRun(i)) ? "running" : "deadlock";
  }

  /** Runs one instruction of the given thread, or of a random runnable one. */
  step(which?: number): Event | null {
    const ready = this.threads.map((_, i) => i).filter((i) => this.canRun(i));
    if (!ready.length) return null;
    const i = which !== undefined && ready.includes(which) ? which : ready[Math.floor(this.rand() * ready.length)];
    const t = this.threads[i];
    const ins = t.prog[t.pc++];
    let note = "";
    if (ins.op === "read") {
      t.reg = this.vars[ins.v];
      note = `reads ${ins.v} = ${t.reg}`;
    } else if (ins.op === "add") {
      t.reg += ins.n;
      note = `computes ${t.reg}`;
    } else if (ins.op === "write") {
      this.vars[ins.v] = t.reg;
      note = `writes ${ins.v} = ${t.reg}`;
    } else if (ins.op === "lock") {
      this.held[ins.l] = i;
      note = `locks ${ins.l}`;
    } else {
      delete this.held[ins.l];
      note = `unlocks ${ins.l}`;
    }
    const e = { thread: i, instr: ins, note };
    this.log.push(e);
    return e;
  }

  run(limit = 100) {
    while (this.state() === "running" && limit-- > 0) this.step();
    return this.state();
  }

  /** What the variables should hold if the threads had run one after the other. */
  expected(): Record<string, number> {
    const s = new Scheduler(this.scenario, 0, this.names);
    for (let i = 0; i < s.threads.length; i++) while (s.canRun(i)) s.step(i);
    return s.vars;
  }
}
