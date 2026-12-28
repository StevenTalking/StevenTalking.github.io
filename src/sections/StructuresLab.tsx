"use client";

import { useMemo, useRef, useState } from "react";
import { ArrowDownToLine, ArrowUpFromLine, RotateCcw } from "lucide-react";
import CodeDrawer from "@/components/CodeDrawer";
import Explainers from "@/components/Explainers";
import { Btn, Seg } from "@/components/LabBits";
import { mulberry32 } from "@/lib/simulations";
import { BinaryHeap, Trie, editDistance } from "@/lib/structures";

type View = "heap" | "trie" | "dp";
const WORDS = [
  "cache", "cascade", "cassandra", "cast", "cluster", "compaction", "consensus", "consistent", "container", "queue", "quorum",
  "query", "raft", "range", "rate", "redis", "replica", "request", "retry", "router", "shard", "snapshot", "socket", "stream", "server",
];

const WRITEUP = [
  {
    name: "Heap",
    complexity: "O(log n) add and remove-smallest",
    body: "A heap always knows its smallest item. It is a tree stored in a plain array where every parent is smaller than its children. A new item bubbles up; when the smallest is taken, the last item moves to the top and sinks. Schedulers, timers and the Dijkstra search in this tab all run on one.",
  },
  {
    name: "Trie",
    complexity: "O(length of the word), whatever the size",
    body: "A trie, or prefix tree, stores words letter by letter so words that start the same share a path. Finding every word that starts with what you typed means walking one path, which is why search boxes use it for autocomplete.",
  },
  {
    name: "Dynamic programming",
    complexity: "O(n·m) cells, each from 3 neighbours",
    body: "Edit distance counts the fewest single-letter changes that turn one word into another, the idea behind spell check and DNA comparison. Trying every edit would take forever; instead each cell of the table reuses the answers already in the cells above and to the left. Solving small parts once and reusing them is dynamic programming.",
  },
];

function HeapView() {
  const [h] = useState(() => {
    const heap = new BinaryHeap();
    [42, 17, 63, 8, 25, 91, 33].forEach((x) => heap.push(x));
    heap.swaps = [];
    return heap;
  });
  const rand = useRef(mulberry32(4));
  const [, force] = useState(0);
  const [msg, setMsg] = useState("Add numbers and watch each one bubble up past any bigger parent.");
  const moved = new Set(h.swaps.flat());
  const add = () => {
    const x = 1 + Math.floor(rand.current() * 99);
    h.push(x);
    setMsg(h.swaps.length ? `Added ${x}: it swapped with its parent ${h.swaps.length} time${h.swaps.length > 1 ? "s" : ""} to reach its place.` : `Added ${x}: its parent was already smaller, so it stayed at the bottom.`);
    force((n) => n + 1);
  };
  const pop = () => {
    const x = h.pop();
    setMsg(x === undefined ? "The heap is empty." : `Took out ${x}, the smallest. The last item moved to the top and sank ${h.swaps.length} level${h.swaps.length === 1 ? "" : "s"}.`);
    force((n) => n + 1);
  };
  const rows: number[][] = [];
  for (let d = 0, i = 0; i < h.items.length; d++) {
    rows.push(h.items.slice(i, i + 2 ** d).map((_, k) => i + k));
    i += 2 ** d;
  }
  return (
    <div>
      <div className="space-y-2" role="img" aria-label={`Min-heap with ${h.items.length} items; the smallest is ${h.items[0] ?? "none"}`}>
        {rows.map((row, d) => (
          <div key={d} className="flex justify-center gap-1.5">
            {row.map((i) => (
              <span
                key={i}
                className={`flex h-8 w-8 items-center justify-center rounded-full border font-mono text-xs transition-colors sm:h-9 sm:w-9 ${
                  i === 0 ? "border-emerald-300/60 bg-emerald-400/15 text-emerald-100" : moved.has(i) ? "border-amber-300/60 bg-amber-400/15 text-amber-100" : "border-white/10 bg-black/30 text-slate-200"
                }`}
              >
                {h.items[i]}
              </span>
            ))}
          </div>
        ))}
      </div>
      <div className="mt-3 truncate text-center font-mono text-[10px] text-slate-500">as an array: [{h.items.join(", ")}]</div>
      <p className="mt-3 min-h-[2.5rem] text-sm text-slate-200" aria-live="polite">{msg}</p>
      <div className="flex flex-wrap gap-2">
        <Btn primary disabled={h.items.length >= 31} onClick={add}><ArrowDownToLine size={14} /> Add a number</Btn>
        <Btn disabled={!h.items.length} onClick={pop}><ArrowUpFromLine size={14} /> Take the smallest</Btn>
      </div>
    </div>
  );
}

function TrieView() {
  const trie = useMemo(() => {
    const t = new Trie();
    WORDS.forEach((w) => t.insert(w));
    return t;
  }, []);
  const [q, setQ] = useState("ca");
  const p = q.trim().toLowerCase();
  const res = trie.complete(p);
  const letters = WORDS.reduce((s, w) => s + w.length, 0);
  return (
    <div>
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Type the start of a word, like re or qu"
        aria-label="Type the start of a word"
        className="w-full rounded-xl border border-white/[0.08] bg-black/30 px-3 py-2 font-mono text-sm text-white placeholder:text-slate-600 focus:outline-none"
      />
      <div className="mt-3 flex min-h-[4.5rem] flex-wrap content-start gap-1.5" aria-live="polite">
        {res.words.map((w) => (
          <span key={w} className="rounded-lg border border-cyan-400/25 bg-cyan-400/[0.06] px-2 py-1 font-mono text-xs">
            <span className="text-cyan-200">{w.slice(0, p.length)}</span>
            <span className="text-slate-300">{w.slice(p.length)}</span>
          </span>
        ))}
        {p && !res.words.length && <span className="text-sm text-slate-400">No word starts with “{p}”.</span>}
      </div>
      <p className="mt-2 text-sm text-slate-200">
        Found by walking {res.visited} node{res.visited === 1 ? "" : "s"}, one per letter typed, instead of checking all {WORDS.length} words.
      </p>
      <p className="mt-1 font-mono text-[10px] text-slate-500">{WORDS.length} words, {letters} letters, stored in {trie.nodes} nodes because shared beginnings are stored once.</p>
    </div>
  );
}

function DpView() {
  const [a, setA] = useState("kitten");
  const [b, setB] = useState("sitting");
  const A = a.slice(0, 10).toLowerCase();
  const B = b.slice(0, 10).toLowerCase();
  const r = useMemo(() => editDistance(A, B), [A, B]);
  const onPath = new Set(r.path.map(([i, j]) => `${i},${j}`));
  return (
    <div>
      <div className="grid grid-cols-2 gap-2">
        <input value={a} onChange={(e) => setA(e.target.value)} aria-label="First word" className="rounded-xl border border-white/[0.08] bg-black/30 px-3 py-2 font-mono text-sm text-white focus:outline-none" />
        <input value={b} onChange={(e) => setB(e.target.value)} aria-label="Second word" className="rounded-xl border border-white/[0.08] bg-black/30 px-3 py-2 font-mono text-sm text-white focus:outline-none" />
      </div>
      <div className="mt-3 overflow-x-auto">
        <table className="mx-auto border-separate border-spacing-[2px] font-mono text-[10px] sm:text-xs" aria-label={`Edit distance table; the answer is ${r.table[A.length][B.length]}`}>
          <thead>
            <tr>
              <th />
              <th className="px-1 text-slate-600">·</th>
              {[...B].map((c, j) => <th key={j} className="px-1 text-amber-200">{c}</th>)}
            </tr>
          </thead>
          <tbody>
            {r.table.map((row, i) => (
              <tr key={i}>
                <th className="px-1 text-cyan-200">{i ? A[i - 1] : "·"}</th>
                {row.map((v, j) => (
                  <td
                    key={j}
                    className={`h-6 w-6 rounded text-center ${i === A.length && j === B.length ? "bg-emerald-400/25 font-bold text-emerald-100" : onPath.has(`${i},${j}`) ? "bg-cyan-400/15 text-cyan-100" : "bg-white/[0.03] text-slate-400"}`}
                  >
                    {v}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-sm text-slate-200" aria-live="polite">
        <b className="text-emerald-300">{r.table[A.length][B.length]}</b> edits turn “{A}” into “{B}”:{" "}
        {r.steps.filter((s) => s.op !== "keep").map((s, i) => (
          <span key={i} className="mr-2 font-mono text-xs text-slate-300">
            {s.op === "swap" ? `${s.a}→${s.b}` : s.op === "insert" ? `+${s.b}` : `−${s.a}`}
          </span>
        ))}
        {!r.steps.some((s) => s.op !== "keep") && "they already match."}
      </p>
      <p className="mt-1 font-mono text-[10px] text-slate-500">Each cell reuses the three cells above and to its left. The highlighted path is one cheapest way through.</p>
    </div>
  );
}

export default function StructuresLab() {
  const [view, setView] = useState<View>("heap");
  const [key, setKey] = useState(0);
  return (
    <div>
      <div className="rounded-2xl border border-white/[0.06] bg-gradient-to-br from-white/[0.03] to-transparent p-4 sm:p-6">
        <div className="mb-4 flex items-center justify-between gap-2">
          <Seg label="Structure" value={view} set={setView} options={[{ id: "heap", label: "Heap" }, { id: "trie", label: "Trie (autocomplete)" }, { id: "dp", label: "Dynamic programming" }]} />
          {view === "heap" && <Btn label="Start over" onClick={() => setKey((k) => k + 1)}><RotateCcw size={14} /></Btn>}
        </div>
        {view === "heap" ? <HeapView key={key} /> : view === "trie" ? <TrieView /> : <DpView />}
      </div>
      <CodeDrawer
        id="structures"
        tabs={[{ label: "Heap", names: ["BinaryHeap"] }, { label: "Trie", names: ["Trie"] }, { label: "Edit distance", names: ["editDistance"] }]}
      />
      <Explainers items={WRITEUP} />
    </div>
  );
}
