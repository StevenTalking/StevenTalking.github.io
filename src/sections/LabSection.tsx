"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import SectionHeading from "@/components/SectionHeading";

// One lab at a time, picked from the tabs. Each lab loads in the browser only when its tab opens,
// so none of it holds up the first paint of the page above.
const loading = () => <div className="min-h-[460px] rounded-2xl border border-white/[0.06] bg-white/[0.015]" />;
const lab = (load: () => Promise<{ default: React.ComponentType }>) => dynamic(load, { loading, ssr: false });

// Each tab holds one or two demos. "plain" is the one-paragraph version for a visitor who has never
// heard of the idea: what they're looking at, and why anyone cares.
type Part = { id: string; label: string; plain: string; why: string; Lab: React.ComponentType };
const TABS: { label: string; topic: string; parts: Part[] }[] = [
  { label: "System design", topic: "find the bottleneck", parts: [
    { id: "sandbox", label: "Find the bottleneck", Lab: lab(() => import("@/sections/SandboxLab")),
      plain: "A pretend website under load. Visitors' requests flow left to right through the pieces every web service has, and each piece can only handle so many at once.",
      why: "When an app slows down, the first job is finding which piece is overwhelmed, because adding power anywhere else changes nothing." },
  ] },
  { label: "Consensus", topic: "Raft", parts: [
    { id: "raft", label: "Raft", Lab: lab(() => import("@/sections/RaftLab")),
      plain: "Five servers that must agree on the same list of changes, even while some crash. They vote for a leader, and the leader copies every change to the others.",
      why: "This is how databases and cloud systems stay correct when machines fail, which they do every day at scale." },
  ] },
  { label: "Load balancing", topic: "p99 latency", parts: [
    { id: "balancer", label: "Load balancing", Lab: lab(() => import("@/sections/LoadBalancerLab")),
      plain: "Incoming requests being handed out to a group of servers, using a few different rules for who gets the next one.",
      why: "A smarter rule keeps the slowest 1% of requests fast, and those slow ones are the requests people notice and complain about." },
  ] },
  { label: "Traffic control", topic: "rate limits · queues", parts: [
    { id: "rate-limiter", label: "Rate limiter", Lab: lab(() => import("@/sections/Lab")),
      plain: "Three ways a service decides how many requests one user may send per second, shown against the same burst of traffic.",
      why: "Limits keep one noisy user, or an attacker, from slowing the service down for everyone else." },
    { id: "queues", label: "Queues & retries", Lab: lab(() => import("@/sections/QueueLab")),
      plain: "A line of jobs waiting between the part of an app that creates work and the workers that do it. Push the senders faster than the workers can go and watch the line fill up.",
      why: "Every large app sends work through queues like this, such as orders, emails and payments, and the hard part is what to do when they overflow or a job keeps failing." },
  ] },
  { label: "Sharding", topic: "hash ring · replicas", parts: [
    { id: "hashing", label: "Hash ring", Lab: lab(() => import("@/sections/HashRingLab")),
      plain: "Data split across several servers. Add or remove a server and see how much of the data has to move.",
      why: "Big databases split data this way, and a good method moves only a small slice when the cluster changes size." },
    { id: "quorum", label: "Replicas & quorums", Lab: lab(() => import("@/sections/QuorumLab")),
      plain: "Five copies of the same piece of data on five machines. Crash some of them and keep writing and reading, then see whether you ever get an old answer back.",
      why: "Copies keep data safe when machines die, but you have to choose between always answering and always being right. This shows that choice." },
  ] },
  { label: "Caching", topic: "LRU", parts: [
    { id: "lru", label: "LRU cache", Lab: lab(() => import("@/sections/LruLab")),
      plain: "A small, fast memory in front of a slow database. When it fills, it throws out whatever was used least recently.",
      why: "Caches are the cheapest way to make an app fast, and their size decides how often the slow database gets hit." },
  ] },
  { label: "Storage", topic: "Bloom filter · LSM vs B-tree", parts: [
    { id: "bloom", label: "Bloom filter", Lab: lab(() => import("@/sections/BloomLab")),
      plain: "A tiny summary of a set that answers \"definitely not here\" or \"probably here\" using a few bits per item.",
      why: "Databases ask one before touching the disk, so they skip files that can't hold what you're looking for." },
    { id: "storage", label: "Storage engines", Lab: lab(() => import("@/sections/StorageLab")),
      plain: "The two main ways a database keeps data on disk, side by side and fed the same writes. One edits data where it sits; the other writes new data in batches and tidies up later.",
      why: "This choice decides whether a database is better at writing or at reading, which is a big part of picking the right one." },
  ] },
  { label: "Algorithms", topic: "search · heaps, tries, DP", parts: [
    { id: "race", label: "Graph search", Lab: lab(() => import("@/sections/SearchRaceLab")),
      plain: "Five route-finding methods racing across the same map, from the same start to the same goal.",
      why: "Maps, games and network routing all run on these, and the smart ones find the best route while looking at far less of the map." },
    { id: "structures", label: "Heaps, tries & DP", Lab: lab(() => import("@/sections/StructuresLab")),
      plain: "Three classic building blocks you can poke at: a heap that always knows its smallest item, a trie that powers autocomplete, and a table that works out how different two words are.",
      why: "These sit inside schedulers, search boxes and spell checkers, and they turn slow brute-force work into fast lookups." },
  ] },
  { label: "Concurrency", topic: "CRDTs · locks", parts: [
    { id: "collab", label: "CRDT merge", Lab: lab(() => import("@/sections/CollabLab")),
      plain: "The same note open on a laptop and a phone. Take them offline, edit both, then reconnect and watch them merge.",
      why: "This is how apps like Google Docs and Figma let several people edit at once without overwriting each other." },
    { id: "locks", label: "Locks & deadlocks", Lab: lab(() => import("@/sections/LockLab")),
      plain: "Two parts of a program updating the same bank balance at the same moment, one tiny step at a time, so you can see exactly where it goes wrong.",
      why: "These timing bugs lose money and data in real systems, and they only show up sometimes, which makes them hard to catch." },
  ] },
];
export type LabTab = string;
const PART_IDS = TABS.flatMap((t) => t.parts.map((p) => p.id));

// The open tab lives in the address (#balancer, #raft…), so links, the
// command menu and the back button all land on the right lab.
function subscribe(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  window.addEventListener("lab-tab", onChange);
  return () => {
    window.removeEventListener("hashchange", onChange);
    window.removeEventListener("lab-tab", onChange);
  };
}
function readTab(): string {
  const h = window.location.hash.slice(1);
  if (PART_IDS.includes(h)) return h;
  // links shared before the labs moved into tabs: ?rate=…#lab opened the rate limiter
  if (h === "lab" && new URLSearchParams(window.location.search).has("rate")) return "rate-limiter";
  return "";
}

/** Opens a lab tab from anywhere (the command menu uses this). */
export function openLabTab(id: string) {
  history.replaceState(null, "", `#${id}`);
  window.dispatchEvent(new Event("lab-tab"));
}

export default function LabSection() {
  const fromUrl = useSyncExternalStore(subscribe, readTab, () => "");
  const active = fromUrl || "sandbox";
  const current = TABS.find((t) => t.parts.some((p) => p.id === active))!;
  const part = current.parts.find((p) => p.id === active)!;
  const tabId = current.parts[0].id;
  const Lab = part.Lab;
  const barRef = useRef<HTMLDivElement>(null);
  // on phones the tab row scrolls sideways: keep the open tab in view
  useEffect(() => {
    const bar = barRef.current;
    const el = bar?.querySelector<HTMLElement>(`#tab-${tabId}`);
    if (bar && el && bar.scrollWidth > bar.clientWidth) bar.scrollTo({ left: el.offsetLeft - 24, behavior: "smooth" });
  }, [tabId]);

  return (
    <section id="lab" className="relative py-20 sm:py-28">
      <div className="pointer-events-none absolute top-0 left-1/2 h-px w-3/4 -translate-x-1/2 bg-gradient-to-r from-transparent via-white/[0.04] to-transparent" />
      {/* every tab has an anchor here, so #balancer and friends scroll to the Lab */}
      {PART_IDS.map((id) => (
        <span key={id} id={id} className="absolute top-0 scroll-mt-20" aria-hidden="true" />
      ))}

      <div className="relative mx-auto max-w-6xl px-6 lg:px-8">
        <SectionHeading label="Lab" title="Systems, Live" />

        <p className="mx-auto -mt-4 mb-8 max-w-3xl text-center text-base leading-relaxed text-slate-300">
          After 14+ years of building, these are my working notes as a subject-matter expert in{" "}
          <span className="text-slate-200">system design and algorithmic infrastructure</span>, as live data
          visualizations. Each one runs the real algorithm, and you can break it and read its code.
        </p>

        <div
          ref={barRef}
          role="tablist"
          aria-label="Labs"
          className="relative -mx-6 mb-6 flex snap-x gap-2 overflow-x-auto px-6 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:justify-center sm:px-0 [&::-webkit-scrollbar]:hidden"
        >
          {TABS.map((t) => {
            const id = t.parts[0].id;
            const on = t === current;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                id={`tab-${id}`}
                aria-selected={on}
                aria-controls="lab-panel"
                onClick={() => openLabTab(id)}
                className={`shrink-0 snap-start rounded-xl border px-3.5 py-2 text-left transition-colors ${
                  on
                    ? "border-cyan-400/40 bg-cyan-400/[0.08] text-white"
                    : "border-white/[0.07] text-slate-400 hover:border-white/15 hover:text-slate-200"
                }`}
              >
                <span className="block text-sm font-medium">{t.label}</span>
                <span className={`block font-mono text-[10px] ${on ? "text-cyan-300/80" : "text-slate-600"}`}>{t.topic}</span>
              </button>
            );
          })}
        </div>

        <div id="lab-panel" role="tabpanel" aria-labelledby={`tab-${tabId}`} className="min-h-[460px]">
          <div className="mb-5 flex flex-col gap-3 rounded-2xl border border-cyan-400/10 bg-cyan-400/[0.03] p-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="max-w-3xl text-sm leading-relaxed">
              <p className="text-slate-200">
                <span className="font-semibold text-cyan-300">What you&apos;re looking at: </span>
                {part.plain}
              </p>
              <p className="mt-1.5 text-slate-300">
                <span className="font-semibold text-cyan-300">Why it matters: </span>
                {part.why}
              </p>
            </div>
            {current.parts.length > 1 && (
              <div role="group" aria-label={`${current.label} demos`} className="inline-flex shrink-0 gap-1 self-start rounded-lg border border-white/[0.07] bg-black/20 p-1">
                {current.parts.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    aria-pressed={p.id === active}
                    onClick={() => openLabTab(p.id)}
                    className={`rounded-md px-3 py-1.5 text-xs transition-colors ${p.id === active ? "bg-cyan-400/15 text-cyan-100" : "text-slate-400 hover:text-slate-200"}`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            )}
          </div>
          <Lab key={active} />
        </div>
      </div>
    </section>
  );
}
