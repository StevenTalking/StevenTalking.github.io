"use client";

import { useMemo, useState } from "react";
import { Plus, RotateCcw, Search } from "lucide-react";
import CodeDrawer from "@/components/CodeDrawer";
import Explainers from "@/components/Explainers";
import ShareLink from "@/components/ShareLink";
import { useUrlNumber } from "@/hooks/useUrlParam";
import { BloomFilter, bloomBestK, bloomFalsePositiveRate } from "@/lib/bloom";

const M = 128; // bits: small on purpose, so false positives show up quickly
const WORDS = [
  "redis", "kafka", "envoy", "nginx", "etcd", "consul", "spark", "flink", "druid", "presto", "trino", "hbase",
  "cassandra", "dynamo", "spanner", "bigtable", "kinesis", "pulsar", "zookeeper", "postgres", "mysql", "sqlite",
  "mongo", "elastic", "lucene", "vitess", "citus", "neon", "clickhouse", "pinot", "airflow", "dagster", "kubernetes",
  "docker", "linkerd", "istio", "haproxy", "traefik", "caddy", "varnish", "memcached", "rocksdb", "leveldb",
  "badger", "bolt", "raft", "paxos", "gossip", "chord", "kademlia",
];
// words that are never added: the filter's false positives are measured on these
const PROBES = Array.from({ length: 2000 }, (_, i) => `probe-${i}`);

const WRITEUP = [
  {
    name: "What it answers",
    complexity: "O(k) time, a few bits per item",
    body: "A Bloom filter stores no items, only bits. Adding an item sets k bits; checking an item looks at the same k bits. One bit still 0 proves the item was never added, so it never misses something that is there. All k set means probably: other items may have set those bits. Databases like Cassandra and RocksDB ask one before reading a file from disk, to skip files that can't hold the key.",
  },
  {
    name: "False positives",
    complexity: "(1 − e^(−kn/m))^k",
    body: "As items go in, more bits fill, and an item that was never added finds all its bits set by chance more often. The rate depends only on bits per item (m/n) and k. Add words above and watch the measured rate, tested on 2,000 words that were never added, track the formula.",
  },
  {
    name: "Choosing k",
    complexity: "best k = (m/n)·ln 2",
    body: "More hash functions check more bits, which catches more strangers, but each item also fills more bits. The best k balances the two at (m/n)·ln 2, which leaves about half the bits set. At about 10 bits per item that gives roughly a 1% false positive rate, which is why that ratio is a common default.",
  },
];

export default function BloomLab() {
  const urlK = useUrlNumber("bloom-k", 1, 8);
  const urlN = useUrlNumber("bloom-n", 0, WORDS.length);
  const [kChoice, setKChoice] = useState<number | null>(null);
  const [nChoice, setNChoice] = useState<number | null>(null);
  const k = kChoice ?? urlK ?? 3;
  const n = nChoice ?? urlN ?? 12;
  const [query, setQuery] = useState("");

  const filter = useMemo(() => {
    const f = new BloomFilter(M, k);
    WORDS.slice(0, n).forEach((w) => f.add(w));
    return f;
  }, [k, n]);
  const added = WORDS.slice(0, n);
  const measured = useMemo(() => PROBES.filter((p) => filter.mightContain(p)).length / PROBES.length, [filter]);
  const expected = bloomFalsePositiveRate(M, n, k);
  const best = bloomBestK(M, n);

  const q = query.trim().toLowerCase();
  const qBits = q ? filter.positions(q) : [];
  const qMaybe = q ? filter.mightContain(q) : false;
  const qReally = added.includes(q);
  const lastBits = n ? filter.positions(added[n - 1]) : [];
  const pct = (x: number) => `${(x * 100).toFixed(x < 0.1 ? 1 : 0)}%`;

  return (
    <div>
      <p className="mb-5 max-w-3xl text-sm leading-relaxed text-slate-400">
        A set of tool names squeezed into {M} bits. Add names, then check any word: the filter says &quot;definitely
        not&quot; or &quot;probably yes&quot;, and sometimes &quot;probably yes&quot; is wrong. Change k, the number of
        hash functions, and watch the error rate follow the formula.
      </p>

      <div className="rounded-2xl border border-white/[0.06] bg-gradient-to-br from-white/[0.03] to-transparent p-4 sm:p-6">
        <div className="grid gap-5 lg:grid-cols-[1.2fr_1fr]">
          <div className="min-w-0">
            {/* the bit array */}
            <div
              className="grid grid-cols-16 gap-[3px]"
              role="img"
              aria-label={`${M}-bit array with ${Math.round(filter.fill() * M)} bits set`}
            >
              {Array.from(filter.bits).map((b, i) => {
                const checked = qBits.includes(i);
                const fresh = !q && lastBits.includes(i);
                return (
                  <span
                    key={i}
                    className={`aspect-square rounded-[3px] transition-colors ${
                      checked ? (b ? "ring-2 ring-amber-300" : "ring-2 ring-rose-400") : fresh ? "ring-1 ring-cyan-200/70" : ""
                    }`}
                    style={{ background: b ? (checked ? "#fbbf24" : "#22d3ee") : checked ? "rgba(251,113,133,0.25)" : "rgba(255,255,255,0.04)" }}
                  />
                );
              })}
            </div>
            <div className="mt-2 flex justify-between font-mono text-[10px] text-slate-500">
              <span>{M} bits · {Math.round(filter.fill() * M)} set ({pct(filter.fill())})</span>
              <span>{q ? `${k} bits checked` : n ? `“${added[n - 1]}” set ${new Set(lastBits).size} bits` : ""}</span>
            </div>

            {/* check a word */}
            <label className="mt-4 flex items-center gap-2 rounded-xl border border-white/[0.08] bg-black/30 px-3 py-2">
              <Search size={15} className="text-slate-500" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Check a word, like redis or mongo"
                className="w-full bg-transparent text-sm text-white placeholder:text-slate-600 focus:outline-none"
                aria-label="Check a word against the filter"
              />
            </label>
            <div className="mt-2 min-h-[2.5rem] text-sm" aria-live="polite">
              {q &&
                (qMaybe ? (
                  qReally ? (
                    <span className="text-amber-200">Probably in the set, and it is: all {k} bits are set.</span>
                  ) : (
                    <span className="text-rose-200">
                      Probably in the set, but it was never added. That is a false positive: other words set all {k} of its bits.
                    </span>
                  )
                ) : (
                  <span className="text-emerald-300">
                    Definitely not in the set: at least one of its {k} bits is still 0.
                  </span>
                ))}
            </div>
          </div>

          <div className="flex min-w-0 flex-col gap-4">
            <div className="grid grid-cols-3 gap-2 font-mono">
              <div className="rounded-lg border border-white/[0.06] bg-black/20 px-3 py-2">
                <div className="text-[10px] uppercase tracking-widest text-slate-500">items</div>
                <div className="text-lg font-bold text-white">{n}</div>
              </div>
              <div className="rounded-lg border border-white/[0.06] bg-black/20 px-3 py-2">
                <div className="text-[10px] uppercase tracking-widest text-slate-500">measured</div>
                <div className={`text-lg font-bold ${measured > 0.2 ? "text-rose-300" : "text-amber-200"}`}>{pct(measured)}</div>
              </div>
              <div className="rounded-lg border border-white/[0.06] bg-black/20 px-3 py-2">
                <div className="text-[10px] uppercase tracking-widest text-slate-500">formula</div>
                <div className="text-lg font-bold text-slate-200">{pct(expected)}</div>
              </div>
            </div>
            <p className="-mt-2 font-mono text-[10px] leading-relaxed text-slate-500">
              False positives measured on 2,000 words never added, next to (1 − e^(−kn/m))^k.
            </p>

            <label className="flex items-center gap-3 text-sm text-slate-300">
              <span className="whitespace-nowrap">k = {k}</span>
              <input
                type="range"
                min={1}
                max={8}
                value={k}
                onChange={(e) => setKChoice(Number(e.target.value))}
                aria-valuetext={`${k} hash functions`}
                className="w-full accent-cyan-400"
              />
              <span className="whitespace-nowrap font-mono text-[11px] text-slate-500">best {best}</span>
            </label>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={n >= WORDS.length}
                onClick={() => setNChoice(Math.min(WORDS.length, n + 1))}
                className="inline-flex items-center gap-2 rounded-lg border border-cyan-400/40 bg-cyan-400/10 px-3.5 py-2 text-sm text-cyan-100 transition-colors hover:bg-cyan-400/20 disabled:opacity-40"
              >
                <Plus size={14} /> Add “{WORDS[Math.min(n, WORDS.length - 1)]}”
              </button>
              <button
                type="button"
                disabled={n >= WORDS.length}
                onClick={() => setNChoice(Math.min(WORDS.length, n + 10))}
                className="rounded-lg border border-white/10 px-3.5 py-2 text-sm text-slate-300 transition-colors hover:bg-white/[0.05] disabled:opacity-40"
              >
                Add 10
              </button>
              <button
                type="button"
                aria-label="Empty the filter"
                onClick={() => setNChoice(0)}
                className="rounded-lg border border-white/10 px-3 py-2 text-slate-300 transition-colors hover:bg-white/[0.05]"
              >
                <RotateCcw size={14} />
              </button>
            </div>

            <div className="font-mono text-[11px] leading-relaxed text-slate-500">
              <span className="text-slate-400">In the set:</span> {n ? added.join(", ") : "nothing yet"}
            </div>
          </div>
        </div>
      </div>

      <CodeDrawer
        id="bloom"
        tabs={[
          { label: "Bloom filter", names: ["BloomFilter"] },
          { label: "Hash", names: ["hash32"] },
          { label: "Error rate and best k", names: ["bloomFalsePositiveRate", "bloomBestK"] },
        ]}
      >
        <ShareLink section="bloom" params={{ "bloom-k": k, "bloom-n": n }} />
      </CodeDrawer>
      <Explainers items={WRITEUP} />
    </div>
  );
}
