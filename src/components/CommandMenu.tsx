"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, BookOpen, Code2, Copy, CornerDownLeft, ExternalLink, Footprints, Hash, Link2, Mail, Pause, Search, Shuffle } from "lucide-react";
import { SOCIAL_LINKS } from "@/lib/data";
import { openLabTab } from "@/sections/LabSection";

type Item = {
  group: "Go to" | "Show the code" | "Background" | "Links";
  label: string;
  hint?: string;
  keywords?: string;
  icon: React.ReactNode;
  run: () => void;
};

const REPO = "https://github.com/StevenTalking/StevenTalking.github.io";

function scrollTo(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  history.replaceState(null, "", `#${id}`);
}

function openLab(tab: string) {
  openLabTab(tab);
  document.getElementById("lab")?.scrollIntoView({ behavior: "smooth", block: "start" });
}

function openCode(id: string, tab: number, lab: string) {
  openLabTab(lab);
  // the lab's code loads when its tab opens: wait for its drawer, then open it and scroll to it
  const started = performance.now();
  const tryOpen = () => {
    if (!document.getElementById(`code-${id}`)) {
      if (performance.now() - started < 4000) requestAnimationFrame(tryOpen);
      return;
    }
    window.dispatchEvent(new CustomEvent("open-code-drawer", { detail: { id, tab } }));
    requestAnimationFrame(() => document.getElementById(`code-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };
  tryOpen();
}

/**
 * Fuzzy match: every character of the query must appear in order. Matches at
 * the start of a word and runs of consecutive characters score higher.
 * Returns -1 for no match.
 */
function score(query: string, text: string) {
  const q = query.toLowerCase();
  const t = text.toLowerCase();
  if (!q) return 0;
  let s = 0;
  let ti = 0;
  let run = 0;
  for (const c of q) {
    const at = t.indexOf(c, ti);
    if (at === -1) return -1;
    run = at === ti ? run + 1 : 0;
    s += 1 + run * 2 + (at === 0 || t[at - 1] === " " ? 3 : 0);
    ti = at + 1;
  }
  return s - t.length * 0.01;
}

export default function CommandMenu({ onClose }: { onClose: () => void }) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [copied, setCopied] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const items: Item[] = useMemo(() => {
    const go = (label: string, id: string, keywords = ""): Item => ({
      group: "Go to",
      label,
      keywords,
      icon: <Hash size={15} />,
      run: () => scrollTo(id),
    });
    const lab = (label: string, tab: string, keywords = ""): Item => ({
      group: "Go to",
      label,
      keywords,
      icon: <Hash size={15} />,
      run: () => openLab(tab),
    });
    const code = (label: string, id: string, tab: number, labTab: string, keywords = "", file = "simulations.ts"): Item => ({
      group: "Show the code",
      label,
      hint: file,
      keywords,
      icon: <Code2 size={15} />,
      run: () => openCode(id, tab, labTab),
    });
    const link = (label: string, href: string, icon: React.ReactNode, keywords = ""): Item => ({
      group: "Links",
      label,
      keywords,
      icon,
      run: () => window.open(href, href.startsWith("mailto:") ? "_self" : "_blank", "noopener,noreferrer"),
    });
    return [
      go("Home", "hero", "top hero shortest path"),
      go("About", "about"),
      go("Projects", "projects", "work coming soon"),
      go("Lab", "lab", "demos systems"),
      lab("System design sandbox", "sandbox", "load balancer cache database bottleneck scaling architecture demo"),
      lab("Collaborative editing lab", "collab", "crdt offline merge google docs sync demo"),
      lab("Raft consensus lab", "raft", "leader election log replication distributed demo"),
      lab("Load balancer lab", "balancer", "round robin least connections two choices p99 demo"),
      lab("Rate limiter lab", "rate-limiter", "token bucket window demo"),
      lab("Consistent hashing lab", "hashing", "ring vnodes sharding demo"),
      lab("LRU cache lab", "lru", "eviction zipf caching demo"),
      lab("Bloom filter lab", "bloom", "false positive probabilistic membership demo"),
      lab("Search race lab", "race", "dijkstra a* shortest path compare demo"),
      lab("Storage engines lab", "storage", "b-tree lsm tree compaction database disk demo"),
      lab("Replicas and quorums lab", "quorum", "replication consistency availability cap read write demo"),
      lab("Queues and retries lab", "queues", "backpressure dead letter queue kafka sqs demo"),
      lab("Locks and deadlocks lab", "locks", "race condition mutex threads concurrency demo"),
      lab("Heaps, tries and dynamic programming lab", "structures", "priority queue autocomplete edit distance demo"),
      go("Skills", "skills", "tools stack"),
      go("Contact", "contact", "email hire"),
      code("System design pipeline model", "sandbox", 0, "sandbox", "queue capacity latency", "sandbox.ts"),
      code("Text CRDT (RGA)", "collab", 0, "collab", "merge offline", "crdt.ts"),
      code("Raft cluster", "raft", 0, "raft", "consensus election", "raft.ts"),
      code("Fixed window counter", "rate-limiters", 0, "rate-limiter", "rate limiter"),
      code("Sliding window log", "rate-limiters", 1, "rate-limiter", "rate limiter"),
      code("Token bucket", "rate-limiters", 2, "rate-limiter", "rate limiter"),
      code("Consistent hash ring lookup", "hashing", 0, "hashing", "binary search"),
      code("FNV-1a hash", "hashing", 1, "hashing"),
      code("Hash mod N", "hashing", 2, "hashing", "modulo"),
      code("LRU cache", "lru", 0, "lru", "map eviction"),
      code("Zipf traffic sampler", "lru", 1, "lru", "skew distribution"),
      code("Random and round-robin balancing", "balancer", 0, "balancer", "load balancer"),
      code("Least connections", "balancer", 1, "balancer", "load balancer"),
      code("Power of two choices", "balancer", 2, "balancer", "load balancer p2c"),
      code("Server pool simulation", "balancer", 3, "balancer", "queue latency"),
      code("Bloom filter", "bloom", 0, "bloom", "bits hash", "bloom.ts"),
      code("Shortest-path search (Dijkstra, A*, BFS, greedy)", "race", 0, "race", "graph", "pathfinding.ts"),
      code("Bidirectional Dijkstra", "race", 1, "race", "graph", "pathfinding.ts"),
      code("Binary heap priority queue", "race", 2, "race", "min heap", "pathfinding.ts"),
      {
        group: "Background",
        label: "Pick a new route",
        keywords: "shortest path dijkstra a* bfs greedy",
        icon: <Shuffle size={15} />,
        run: () => {
          scrollTo("hero");
          window.dispatchEvent(new Event("hero-new-route"));
        },
      },
      {
        group: "Background",
        label: "Step through the search",
        hint: "→ steps",
        keywords: "pause priority queue walk through dijkstra",
        icon: <Footprints size={15} />,
        run: () => {
          scrollTo("hero");
          window.dispatchEvent(new Event("hero-step"));
        },
      },
      {
        group: "Background",
        label: "Copy a link to the current route",
        keywords: "share url shortest path",
        icon: <Link2 size={15} />,
        run: () => window.dispatchEvent(new Event("hero-copy-link")),
      },
      {
        group: "Background",
        label: "Pause or resume the search",
        keywords: "shortest path animation stop",
        icon: <Pause size={15} />,
        run: () => window.dispatchEvent(new Event("hero-toggle-pause")),
      },
      {
        group: "Links",
        label: "How the hero works",
        hint: "write-up",
        keywords: "article explain a* admissible bidirectional",
        icon: <BookOpen size={15} />,
        run: () => {
          window.location.href = "/how-it-works/";
        },
      },
      link("Test results on GitHub", `${REPO}/actions/workflows/tests.yml`, <ExternalLink size={15} />, "ci tests passing"),
      link("Shortest-path code on GitHub", `${REPO}/blob/main/src/lib/pathfinding.ts`, <ExternalLink size={15} />, "dijkstra a* bidirectional source"),
      link("This site's source on GitHub", REPO, <ExternalLink size={15} />, "repo code"),
      link("GitHub profile", SOCIAL_LINKS.github, <ExternalLink size={15} />),
      link("Email Steven", `mailto:${SOCIAL_LINKS.email}`, <Mail size={15} />, "contact"),
      {
        group: "Links",
        label: "Copy email address",
        hint: SOCIAL_LINKS.email,
        keywords: "contact",
        icon: <Copy size={15} />,
        run: () => {
          navigator.clipboard?.writeText(SOCIAL_LINKS.email);
        },
      },
    ];
  }, []);

  const results = useMemo(() => {
    if (!query.trim()) return items;
    return items
      .map((it) => ({ it, s: Math.max(score(query, it.label), score(query, `${it.label} ${it.keywords ?? ""}`) - 1) }))
      .filter((r) => r.s >= 0)
      .sort((a, b) => b.s - a.s)
      // drop weak scattered matches once there is a strong one
      .filter((r, _, all) => r.s >= all[0].s * 0.5)
      .map((r) => r.it);
  }, [items, query]);

  const current = Math.min(active, Math.max(0, results.length - 1));

  // focus the search box, lock page scroll, give focus back on close
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    inputRef.current?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
      before?.focus?.();
    };
  }, []);

  useEffect(() => {
    listRef.current?.querySelector(`[data-index="${current}"]`)?.scrollIntoView({ block: "nearest" });
  }, [current]);

  const choose = (it: Item | undefined) => {
    if (!it) return;
    if (it.label === "Copy email address") {
      it.run();
      setCopied(true);
      window.setTimeout(onClose, 700);
      return;
    }
    onClose();
    // run after the dialog is gone so scrolling and focus land on the page
    window.setTimeout(it.run, 0);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((current + 1) % Math.max(1, results.length));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((current - 1 + results.length) % Math.max(1, results.length));
    } else if (e.key === "Enter") {
      e.preventDefault();
      choose(results[current]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    } else if (e.key === "Tab") {
      // keep focus inside the dialog
      e.preventDefault();
      inputRef.current?.focus();
    }
  };

  const showHeaders = !query.trim();
  return (
    <div className="fixed inset-0 z-[100] flex items-start justify-center px-4 pt-[14vh]" onKeyDown={onKeyDown}>
      <div className="cmdk-fade absolute inset-0 bg-[rgb(3,7,18)]/70 backdrop-blur-sm" onClick={onClose} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Command menu"
        className="cmdk-pop relative w-full max-w-xl overflow-hidden rounded-2xl border border-white/[0.1] bg-[rgb(8,13,28)]/95 shadow-2xl shadow-black/60"
      >
        <div className="flex items-center gap-3 border-b border-white/[0.06] px-4">
          <Search size={16} className="shrink-0 text-slate-500" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            placeholder="Jump to a section, demo or piece of code…"
            className="h-14 w-full bg-transparent text-[15px] text-white placeholder:text-slate-500 focus:outline-none"
            role="combobox"
            aria-expanded="true"
            aria-controls="cmdk-list"
            aria-activedescendant={results.length ? `cmdk-${current}` : undefined}
            aria-autocomplete="list"
          />
          <kbd className="hidden shrink-0 rounded border border-white/10 px-1.5 py-0.5 font-mono text-[10px] text-slate-500 sm:block">esc</kbd>
        </div>

        <ul ref={listRef} id="cmdk-list" role="listbox" aria-label="Results" className="max-h-[52vh] overflow-y-auto p-2">
          {results.length === 0 && <li className="px-3 py-8 text-center text-sm text-slate-500">Nothing matches “{query}”.</li>}
          {results.map((it, i) => {
            const header = showHeaders && (i === 0 || results[i - 1].group !== it.group) ? it.group : null;
            const isActive = i === current;
            return (
              <li key={it.label} role="presentation">
                {header && (
                  <div className="px-3 pt-3 pb-1.5 font-mono text-[10px] uppercase tracking-[0.2em] text-slate-600">{header}</div>
                )}
                <div
                  id={`cmdk-${i}`}
                  data-index={i}
                  role="option"
                  aria-selected={isActive}
                  onMouseMove={() => setActive(i)}
                  onClick={() => choose(it)}
                  className={`flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors ${
                    isActive ? "bg-cyan-400/10 text-white" : "text-slate-300"
                  }`}
                >
                  <span className={isActive ? "text-cyan-300" : "text-slate-500"}>{it.icon}</span>
                  <span className="flex-1 truncate">
                    {copied && it.label === "Copy email address" ? "Copied" : it.label}
                  </span>
                  {it.hint && <span className="hidden truncate font-mono text-[11px] text-slate-600 sm:block">{it.hint}</span>}
                  {isActive && (it.group === "Go to" ? <ArrowRight size={14} className="text-cyan-300" /> : <CornerDownLeft size={14} className="text-cyan-300" />)}
                </div>
              </li>
            );
          })}
        </ul>

        <div className="hidden items-center gap-4 border-t border-white/[0.06] px-4 py-2.5 font-mono text-[10px] text-slate-600 sm:flex">
          <span>
            <kbd className="text-slate-400">↑↓</kbd> move
          </span>
          <span>
            <kbd className="text-slate-400">↵</kbd> open
          </span>
          <span className="ml-auto">fuzzy search, ranked by word starts and runs</span>
        </div>
      </div>
    </div>
  );
}
