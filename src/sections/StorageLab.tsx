"use client";

import { useState } from "react";
import { Layers, PenLine, RotateCcw, Search } from "lucide-react";
import CodeDrawer from "@/components/CodeDrawer";
import Explainers from "@/components/Explainers";
import { Btn, Stat } from "@/components/LabBits";
import { mulberry32 } from "@/lib/simulations";
import { BTree, LSMTree } from "@/lib/storage";

const WRITEUP = [
  {
    name: "B-tree",
    complexity: "O(log n) pages per read and per write",
    body: "Postgres and MySQL keep data in a B-tree: sorted pages that point to more sorted pages, a few levels deep. A read walks one path from the top. A write walks the same path and rewrites the page where the key lives, in place. Reads are cheap and predictable; every write is a small random write to disk, and a full page has to split.",
  },
  {
    name: "LSM-tree",
    complexity: "writes batched, reads check several tables",
    body: "RocksDB, Cassandra and many newer databases use a log-structured merge tree. Writes go to a sorted table in memory, which is written to disk in one go when it fills and never changed after. That makes writes very cheap. The cost moves to reads, which may have to look in several tables, newest first.",
  },
  {
    name: "Compaction and Bloom filters",
    complexity: "merge tables, skip the ones that can't match",
    body: "Left alone, the tables pile up and reads slow down, so a background job merges them into one, keeping only the newest value of each key. Each table also carries a Bloom filter (see the Bloom filter demo in this tab), so a read can skip any table that definitely doesn't hold the key without touching the disk.",
  },
];

// both engines start with the same 24 writes, so there is something to look at
const fresh = () => {
  let n = 0;
  const st = { b: new BTree(4), l: new LSMTree(4, 3), rand: mulberry32(21), next: () => `#${++n}` };
  for (let i = 0; i < 24; i++) {
    const k = Math.floor(st.rand() * 100);
    const v = st.next();
    st.b.put(k, v);
    st.l.put(k, v);
  }
  return st;
};
type Last = { key: number; found: boolean; bReads: number; lReads: number; skipped: number } | null;

export default function StorageLab() {
  const [st, setSt] = useState(fresh);
  const [, force] = useState(0);
  const [bloom, setBloom] = useState(true);
  const [last, setLast] = useState<Last>(null);
  const { b, l, rand, next } = st;

  const write = (count: number) => {
    for (let i = 0; i < count; i++) {
      const k = Math.floor(rand() * 100);
      const v = next();
      b.put(k, v);
      l.put(k, v);
    }
    setLast(null);
    force((x) => x + 1);
  };
  const read = () => {
    const keys = [...new Set([...l.memtable.keys(), ...l.tables.flatMap((t) => t.keys)])];
    const key = keys.length && rand() < 0.8 ? keys[Math.floor(rand() * keys.length)] : Math.floor(rand() * 100);
    const br = b.io.reads;
    const lr = l.io.reads;
    const sk = l.skippedByBloom;
    l.setBloom(bloom);
    const found = b.get(key) !== undefined;
    l.get(key);
    setLast({ key, found, bReads: b.io.reads - br, lReads: l.io.reads - lr, skipped: l.skippedByBloom - sk });
  };
  const reset = () => {
    setSt(fresh());
    setLast(null);
  };
  const levels = b.levels();

  return (
    <div>
      <div className="rounded-2xl border border-white/[0.06] bg-gradient-to-br from-white/[0.03] to-transparent p-4 sm:p-6">
        <div className="flex flex-wrap gap-2">
          <Btn primary onClick={() => write(1)}><PenLine size={14} /> Write a key</Btn>
          <Btn onClick={() => write(10)}>Write 10</Btn>
          <Btn onClick={read}><Search size={14} /> Read a key</Btn>
          <Btn onClick={() => { l.compact(); force((x) => x + 1); }}><Layers size={14} /> Compact now</Btn>
          <Btn pressed={bloom} onClick={() => setBloom(!bloom)}>Bloom filters {bloom ? "on" : "off"}</Btn>
          <Btn onClick={reset} label="Start over"><RotateCcw size={14} /></Btn>
        </div>

        <p className="mt-3 min-h-[2.5rem] text-sm" aria-live="polite">
          {last ? (
            <span className="text-slate-200">
              Reading key {last.key}{last.found ? "" : " (not stored)"}: the B-tree read <b className="text-cyan-200">{last.bReads}</b> page{last.bReads === 1 ? "" : "s"}, one per level.
              The LSM-tree read <b className="text-violet-200">{last.lReads}</b> table{last.lReads === 1 ? "" : "s"}
              {last.skipped ? `, and its Bloom filters let it skip ${last.skipped} more` : ""}.
            </span>
          ) : (
            <span className="text-slate-400">Both engines have had the same 24 writes. Watch the disk counters: the B-tree pays on every write, the LSM-tree pays later, when it reads and compacts.</span>
          )}
        </p>

        <div className="mt-3 grid gap-4 lg:grid-cols-2">
          {/* B-tree */}
          <div className="min-w-0 rounded-xl border border-cyan-400/15 bg-black/20 p-3">
            <div className="mb-2 flex items-baseline justify-between">
              <span className="text-sm font-semibold text-cyan-200">B-tree</span>
              <span className="font-mono text-[10px] text-slate-500">{b.height()} level{b.height() > 1 ? "s" : ""} · {b.splits} page splits</span>
            </div>
            <div className="space-y-1.5 overflow-x-auto" role="img" aria-label={`B-tree with ${levels.flat().length} pages in ${levels.length} levels`}>
              {levels.map((row, d) => (
                <div key={d} className="flex justify-center gap-1">
                  {row.slice(0, 14).map((keys, i) => (
                    <span key={i} className="shrink-0 rounded border border-cyan-400/25 bg-cyan-400/[0.06] px-1 py-0.5 font-mono text-[9px] text-cyan-100">
                      {keys.join(" ") || "·"}
                    </span>
                  ))}
                  {row.length > 14 && <span className="font-mono text-[9px] text-slate-500">+{row.length - 14}</span>}
                </div>
              ))}
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Stat label="disk writes" value={b.io.writes} tone="text-rose-200" />
              <Stat label="disk reads" value={b.io.reads} />
            </div>
          </div>

          {/* LSM-tree */}
          <div className="min-w-0 rounded-xl border border-violet-400/15 bg-black/20 p-3">
            <div className="mb-2 flex items-baseline justify-between">
              <span className="text-sm font-semibold text-violet-200">LSM-tree</span>
              <span className="font-mono text-[10px] text-slate-500">{l.tables.length} table{l.tables.length === 1 ? "" : "s"} on disk · {l.compactions} compactions</span>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <span className="w-16 shrink-0 font-mono text-[10px] text-slate-500">memory</span>
                <span className="flex flex-1 gap-1">
                  {Array.from({ length: l.memtableSize }, (_, i) => {
                    const k = [...l.memtable.keys()].sort((x, y) => x - y)[i];
                    return <span key={i} className={`flex-1 rounded px-1 py-0.5 text-center font-mono text-[9px] ${k === undefined ? "bg-white/[0.03] text-slate-700" : "bg-amber-400/15 text-amber-100"}`}>{k ?? "·"}</span>;
                  })}
                </span>
              </div>
              {l.tables.slice(0, 5).map((t) => (
                <div key={t.id} className="flex items-center gap-2">
                  <span className="w-16 shrink-0 font-mono text-[10px] text-slate-500">{t.level === 0 ? "new" : "merged"} #{t.id}</span>
                  <span className="truncate rounded border border-violet-400/25 bg-violet-400/[0.06] px-1.5 py-0.5 font-mono text-[9px] text-violet-100">
                    {t.keys.length} keys · {t.keys[0]}…{t.keys[t.keys.length - 1]}
                  </span>
                </div>
              ))}
              {!l.tables.length && <div className="font-mono text-[10px] text-slate-600">No tables on disk yet: the first one is written when memory fills.</div>}
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Stat label="disk writes" value={l.io.writes} tone="text-emerald-300" />
              <Stat label="disk reads" value={l.io.reads} />
            </div>
          </div>
        </div>
        <p className="mt-3 font-mono text-[10px] leading-relaxed text-slate-500">
          Keys are 0 to 99. A B-tree page holds 4 keys. The LSM-tree keeps 4 keys in memory, and merges its tables once 3 new ones pile up. One disk write here is one page or one whole table.
        </p>
      </div>

      <CodeDrawer id="storage" tabs={[{ label: "B-tree", names: ["BTree"] }, { label: "LSM-tree", names: ["LSMTree"] }]} />
      <Explainers items={WRITEUP} />
    </div>
  );
}
