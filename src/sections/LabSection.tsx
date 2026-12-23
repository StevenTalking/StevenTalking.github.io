"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import SectionHeading from "@/components/SectionHeading";

// One lab at a time, picked from the tabs. Each lab loads in the browser only when its tab opens,
// so none of it holds up the first paint of the page above.
const loading = () => <div className="min-h-[460px] rounded-2xl border border-white/[0.06] bg-white/[0.015]" />;
const TABS = [
  { id: "sandbox", label: "System design", topic: "find the bottleneck", Lab: dynamic(() => import("@/sections/SandboxLab"), { loading, ssr: false }) },
  { id: "raft", label: "Consensus", topic: "Raft", Lab: dynamic(() => import("@/sections/RaftLab"), { loading, ssr: false }) },
  { id: "balancer", label: "Load balancing", topic: "p99 latency", Lab: dynamic(() => import("@/sections/LoadBalancerLab"), { loading, ssr: false }) },
  { id: "rate-limiter", label: "Rate limiting", topic: "token bucket", Lab: dynamic(() => import("@/sections/Lab"), { loading, ssr: false }) },
  { id: "hashing", label: "Sharding", topic: "hash ring", Lab: dynamic(() => import("@/sections/HashRingLab"), { loading, ssr: false }) },
  { id: "lru", label: "Caching", topic: "LRU", Lab: dynamic(() => import("@/sections/LruLab"), { loading, ssr: false }) },
  { id: "bloom", label: "Membership", topic: "Bloom filter", Lab: dynamic(() => import("@/sections/BloomLab"), { loading, ssr: false }) },
  { id: "race", label: "Graph search", topic: "race", Lab: dynamic(() => import("@/sections/SearchRaceLab"), { loading, ssr: false }) },
  { id: "collab", label: "Collaboration", topic: "CRDT merge", Lab: dynamic(() => import("@/sections/CollabLab"), { loading, ssr: false }) },
] as const;
export type LabTab = (typeof TABS)[number]["id"];
const IDS = TABS.map((t) => t.id) as readonly string[];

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
  if (IDS.includes(h)) return h;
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
  const active = (fromUrl || "sandbox") as LabTab;
  const current = TABS.find((t) => t.id === active)!;
  const Lab = current.Lab;
  const barRef = useRef<HTMLDivElement>(null);
  // on phones the tab row scrolls sideways: keep the open tab in view
  useEffect(() => {
    const bar = barRef.current;
    const el = bar?.querySelector<HTMLElement>(`#tab-${active}`);
    if (bar && el && bar.scrollWidth > bar.clientWidth) bar.scrollTo({ left: el.offsetLeft - 24, behavior: "smooth" });
  }, [active]);

  return (
    <section id="lab" className="relative py-20 sm:py-28">
      <div className="pointer-events-none absolute top-0 left-1/2 h-px w-3/4 -translate-x-1/2 bg-gradient-to-r from-transparent via-white/[0.04] to-transparent" />
      {/* every tab has an anchor here, so #balancer and friends scroll to the Lab */}
      {TABS.map((t) => (
        <span key={t.id} id={t.id} className="absolute top-0 scroll-mt-20" aria-hidden="true" />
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
            const on = t.id === active;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                id={`tab-${t.id}`}
                aria-selected={on}
                aria-controls="lab-panel"
                onClick={() => openLabTab(t.id)}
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

        <div id="lab-panel" role="tabpanel" aria-labelledby={`tab-${active}`} className="min-h-[460px]">
          <Lab key={active} />
        </div>
      </div>
    </section>
  );
}
