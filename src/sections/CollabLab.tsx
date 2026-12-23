"use client";

import { useEffect, useRef, useState } from "react";
import { Laptop, PlayCircle, RotateCcw, Smartphone, Wifi, WifiOff } from "lucide-react";
import CodeDrawer from "@/components/CodeDrawer";
import Explainers from "@/components/Explainers";
import { TextCRDT, type Op } from "@/lib/crdt";

const SEED = "Meet at noon by the fountain.";
const LATENCY_MS = 350;
const SIDES = [
  { id: "laptop", name: "Laptop", Icon: Laptop, color: "#22d3ee" },
  { id: "phone", name: "Phone", Icon: Smartphone, color: "#fbbf24" },
] as const;
type SideId = (typeof SIDES)[number]["id"];

const WRITEUP = [
  {
    name: "Ids, not positions",
    complexity: "RGA: each character knows what it follows",
    body: "Sending \"insert 'x' at position 8\" breaks as soon as the other side has edited, because position 8 now means something else. Instead every character gets a unique id (a counter plus who typed it) and remembers the id of the character it was typed after. Deletes only mark a character as gone, so a reference to it never dangles.",
  },
  {
    name: "Same answer in any order",
    complexity: "commutative, idempotent merges",
    body: "When two people type after the same character, every copy orders them the same way: newer id first, ties broken by name. So operations can arrive late, out of order, or twice, and every copy still lands on identical text with nobody losing work. No server picks a winner; the data structure does.",
  },
  {
    name: "Why not last write wins",
    complexity: "what a plain sync would do",
    body: "The simple approach saves whichever copy changed last and throws the other away, which silently loses work every time two people edit offline. Locking avoids that but stops one of them from typing. CRDTs like this one sit behind local-first and collaborative apps that need both: edit anywhere, offline, and merge later.",
  },
];

function seeded(name: string) {
  const r = new TextCRDT(name);
  const seed = new TextCRDT("seed");
  seed.edit(SEED).forEach((o) => r.apply(o));
  return r;
}

export default function CollabLab() {
  const reps = useRef<Record<SideId, TextCRDT> | null>(null);
  const outbox = useRef<Record<SideId, Op[]>>({ laptop: [], phone: [] });
  const lastEdit = useRef<Record<SideId, number>>({ laptop: 0, phone: 0 });
  const offlineEdits = useRef<Record<SideId, number>>({ laptop: 0, phone: 0 });
  const timers = useRef<number[]>([]);
  const [online, setOnline] = useState(true);
  const onlineRef = useRef(true);
  const [texts, setTexts] = useState<Record<SideId, string>>({ laptop: SEED, phone: SEED });
  const [colored, setColored] = useState<{ k: string; ch: string; by: string }[]>([]);
  const [waiting, setWaiting] = useState<Record<SideId, number>>({ laptop: 0, phone: 0 });
  const [lww, setLww] = useState<{ kept: SideId; text: string; lost: number } | null>(null);
  const [playing, setPlaying] = useState(false);

  const get = () => {
    if (!reps.current) reps.current = { laptop: seeded("laptop"), phone: seeded("phone") };
    return reps.current;
  };

  const refresh = () => {
    const r = get();
    setTexts({ laptop: r.laptop.text(), phone: r.phone.text() });
    setColored(r.laptop.chars());
    setWaiting({ laptop: outbox.current.laptop.length, phone: outbox.current.phone.length });
  };

  const deliver = (from: SideId) => {
    const to: SideId = from === "laptop" ? "phone" : "laptop";
    const ops = outbox.current[from];
    outbox.current[from] = [];
    if (!ops.length) return;
    const t = window.setTimeout(() => {
      ops.forEach((o) => get()[to].apply(o));
      refresh();
    }, LATENCY_MS);
    timers.current.push(t);
  };

  const type = (side: SideId, next: string) => {
    const ops = get()[side].edit(next);
    if (!ops.length) return;
    outbox.current[side].push(...ops);
    lastEdit.current[side] = performance.now();
    if (onlineRef.current) deliver(side);
    else offlineEdits.current[side]++;
    setLww(null);
    refresh();
  };

  const setNetwork = (on: boolean) => {
    onlineRef.current = on;
    setOnline(on);
    if (on) {
      // what a naive sync would have done: keep whichever copy saved last, drop the other
      const r = get();
      const both = offlineEdits.current.laptop > 0 && offlineEdits.current.phone > 0;
      if (both) {
        const kept: SideId = lastEdit.current.laptop > lastEdit.current.phone ? "laptop" : "phone";
        const lost = offlineEdits.current[kept === "laptop" ? "phone" : "laptop"];
        setLww({ kept, text: r[kept].text(), lost });
      }
      offlineEdits.current = { laptop: 0, phone: 0 };
      deliver("laptop");
      deliver("phone");
    }
    refresh();
  };

  const reset = () => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
    reps.current = null;
    outbox.current = { laptop: [], phone: [] };
    offlineEdits.current = { laptop: 0, phone: 0 };
    onlineRef.current = true;
    setOnline(true);
    setLww(null);
    setPlaying(false);
    refresh();
  };

  // a scripted example for visitors who would rather watch than type
  const play = () => {
    reset();
    setPlaying(true);
    const steps: [number, () => void][] = [
      [400, () => setNetwork(false)],
      [900, () => type("laptop", "Meet at 1pm by the fountain.")],
      [900, () => type("phone", "Meet at noon by the big fountain.")],
      [900, () => type("phone", "Meet at noon by the big fountain. Bring coffee.")],
      [900, () => type("laptop", "Meet at 1pm by the fountain on Friday.")],
      [1200, () => setNetwork(true)],
      [LATENCY_MS + 200, () => setPlaying(false)],
    ];
    let at = 0;
    for (const [wait, f] of steps) {
      at += wait;
      timers.current.push(window.setTimeout(f, at));
    }
  };

  useEffect(() => {
    const ts = timers.current;
    return () => ts.forEach((t) => window.clearTimeout(t));
  }, []);

  const same = texts.laptop === texts.phone && !waiting.laptop && !waiting.phone;
  const pendingAny = waiting.laptop + waiting.phone;

  return (
    <div>
      <p className="mb-5 max-w-3xl text-sm leading-relaxed text-slate-300">
        One note open on two devices. Take them offline, edit both, then reconnect: they merge into the same text and
        keep everyone&apos;s changes, with no server deciding who wins. Type in either box, or play the example.
      </p>

      <div className="rounded-2xl border border-white/[0.06] bg-gradient-to-br from-white/[0.03] to-transparent p-4 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-pressed={!online}
            onClick={() => setNetwork(!online)}
            className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-sm transition-colors ${
              online ? "border-emerald-400/40 bg-emerald-400/10 text-emerald-100" : "border-rose-400/50 bg-rose-400/15 text-rose-100"
            }`}
          >
            {online ? <Wifi size={14} /> : <WifiOff size={14} />} {online ? "Online: go offline" : "Offline: reconnect"}
          </button>
          <button
            type="button"
            disabled={playing}
            onClick={play}
            className="inline-flex items-center gap-2 rounded-lg border border-cyan-400/40 bg-cyan-400/10 px-3.5 py-2 text-sm text-cyan-100 hover:bg-cyan-400/20 disabled:opacity-50"
          >
            <PlayCircle size={14} /> {playing ? "Playing…" : "Play the example"}
          </button>
          <button type="button" onClick={reset} aria-label="Start over" className="rounded-lg border border-white/10 px-3 py-2 text-slate-200 hover:bg-white/[0.05]">
            <RotateCcw size={14} />
          </button>
          <span
            className={`ml-auto rounded-md px-2 py-1 font-mono text-[11px] ${same ? "bg-emerald-400/10 text-emerald-200" : "bg-amber-300/10 text-amber-100"}`}
            aria-live="polite"
          >
            {same ? "both copies identical" : pendingAny ? `${pendingAny} edit${pendingAny === 1 ? "" : "s"} not synced yet` : "syncing…"}
          </span>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {SIDES.map(({ id, name, Icon, color }) => (
            <label key={id} className="block">
              <span className="mb-1.5 flex items-center gap-2 text-xs" style={{ color }}>
                <Icon size={14} /> {name}
                {waiting[id] > 0 && (
                  <span className="ml-auto font-mono text-[10px] text-slate-400">
                    {waiting[id]} change{waiting[id] === 1 ? "" : "s"} waiting to send
                  </span>
                )}
              </span>
              <textarea
                value={texts[id]}
                onChange={(e) => type(id, e.target.value)}
                rows={3}
                spellCheck={false}
                aria-label={`The note on the ${name.toLowerCase()}`}
                className="w-full resize-none rounded-xl border bg-black/40 px-3 py-2 font-mono text-sm leading-relaxed text-white focus:outline-none"
                style={{ borderColor: `${color}55` }}
              />
            </label>
          ))}
        </div>

        <div className="mt-4 rounded-xl border border-white/[0.06] bg-black/25 px-3 py-2.5">
          <div className="mb-1 font-mono text-[10px] uppercase tracking-widest text-slate-400">
            Merged note, by who typed each letter
          </div>
          <p className="font-mono text-sm leading-relaxed break-words">
            {colored.length
              ? colored.map((c) => (
                  <span key={c.k} style={{ color: c.by === "laptop" ? "#67e8f9" : c.by === "phone" ? "#fcd34d" : "#cbd5e1" }}>
                    {c.ch}
                  </span>
                ))
              : SEED}
          </p>
          <div className="mt-1 font-mono text-[10px] text-slate-400">
            <span className="text-slate-300">white</span> was there to begin with · <span className="text-cyan-300">cyan</span> typed on the laptop ·{" "}
            <span className="text-amber-300">amber</span> typed on the phone
          </div>
        </div>

        {lww && (
          <p className="mt-3 rounded-xl border border-rose-400/20 bg-rose-400/[0.06] px-3 py-2 text-sm leading-relaxed text-rose-100">
            A plain &quot;last save wins&quot; sync would have kept only the {lww.kept}&apos;s copy, &quot;{lww.text}&quot;, and
            thrown away {lww.lost} edit{lww.lost === 1 ? "" : "s"} from the {lww.kept === "laptop" ? "phone" : "laptop"}.
          </p>
        )}
      </div>

      <CodeDrawer id="collab" tabs={[{ label: "Text CRDT (RGA)", names: ["TextCRDT"] }, { label: "Id order", names: ["newer"] }]} />
      <Explainers items={WRITEUP} />
    </div>
  );
}
