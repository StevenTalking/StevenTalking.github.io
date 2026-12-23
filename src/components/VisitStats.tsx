"use client";

import { useEffect, useRef, useState } from "react";
import { Activity, X } from "lucide-react";

type Stats = { load?: number; lcp?: number; js?: number; jsCached?: boolean; requests?: number; fps?: number };

/**
 * This visit's real numbers, read from the browser's own timing APIs: when the
 * page finished loading, when its largest element painted, how much code came
 * over the network, and the frame rate right now. Nothing is estimated and
 * nothing is sent anywhere.
 */
function useVisitStats(active: boolean) {
  const [s, setS] = useState<Stats>({});

  useEffect(() => {
    let lcpObs: PerformanceObserver | null = null;
    const read = () => {
      const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
      const res = performance.getEntriesByType("resource") as PerformanceResourceTiming[];
      const scripts = res.filter((r) => r.initiatorType === "script" || r.name.endsWith(".js"));
      const bytes = scripts.reduce((sum, r) => sum + (r.transferSize || 0), 0);
      setS((p) => ({
        ...p,
        load: nav && nav.loadEventEnd > 0 ? nav.loadEventEnd : p.load,
        js: bytes,
        jsCached: scripts.length > 0 && bytes === 0,
        requests: res.length + 1,
      }));
    };
    try {
      lcpObs = new PerformanceObserver((list) => {
        const last = list.getEntries().at(-1);
        if (last) setS((p) => ({ ...p, lcp: last.startTime }));
      });
      lcpObs.observe({ type: "largest-contentful-paint", buffered: true });
    } catch {
      // older browsers: no largest-paint timing
    }
    let t = 0;
    const onLoad = () => {
      t = window.setTimeout(read, 50);
    };
    if (document.readyState === "complete") onLoad();
    else window.addEventListener("load", onLoad, { once: true });
    // code loaded later (a lab tab, the command menu) counts too
    const iv = window.setInterval(read, 5000);
    return () => {
      lcpObs?.disconnect();
      window.clearTimeout(t);
      window.clearInterval(iv);
      window.removeEventListener("load", onLoad);
    };
  }, []);

  // frames per second, counted only while the numbers are on screen
  useEffect(() => {
    if (!active) return;
    let raf = 0;
    let frames = 0;
    let from = performance.now();
    const tick = (now: number) => {
      frames++;
      if (now - from >= 1000) {
        const fps = Math.round((frames * 1000) / (now - from));
        setS((p) => ({ ...p, fps }));
        frames = 0;
        from = now;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [active]);

  return s;
}

const sec = (ms?: number) => (ms === undefined ? "…" : ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(2)} s`);
const kb = (s: Stats) => (s.js === undefined ? "…" : s.jsCached ? "from cache" : `${Math.round(s.js / 1024)} KB`);

/** A small panel for the hero's corner on big screens: one line, and the details when opened. */
export function VisitStatsChip() {
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState(false);
  const s = useVisitStats(shown);

  // only on screens wide enough to show it
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const on = () => setShown(mq.matches && document.visibilityState === "visible");
    on();
    mq.addEventListener("change", on);
    document.addEventListener("visibilitychange", on);
    return () => {
      mq.removeEventListener("change", on);
      document.removeEventListener("visibilitychange", on);
    };
  }, []);

  return (
    <div className="font-mono">
      {open ? (
        <div className="w-64 rounded-xl border border-white/10 bg-[rgba(3,7,18,0.88)] p-3 text-[11px] text-slate-300 shadow-2xl backdrop-blur-md">
          <div className="mb-2 flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-[10px] uppercase tracking-widest text-cyan-300">
              <Activity size={12} /> This visit
            </span>
            <button type="button" onClick={() => setOpen(false)} aria-label="Close the visit stats" className="text-slate-500 hover:text-white">
              <X size={13} />
            </button>
          </div>
          <dl className="grid grid-cols-[1fr_auto] gap-y-1">
            <dt className="text-slate-400">Page loaded</dt>
            <dd className="text-right text-white">{sec(s.load)}</dd>
            <dt className="text-slate-400">Largest paint</dt>
            <dd className="text-right text-white">{sec(s.lcp)}</dd>
            <dt className="text-slate-400">Code downloaded</dt>
            <dd className="text-right text-white">{kb(s)}</dd>
            <dt className="text-slate-400">Requests</dt>
            <dd className="text-right text-white">{s.requests ?? "…"}</dd>
            <dt className="text-slate-400">Frame rate now</dt>
            <dd className={`text-right ${s.fps !== undefined && s.fps < 40 ? "text-amber-300" : "text-emerald-300"}`}>{s.fps ?? "…"} fps</dd>
          </dl>
          <p className="mt-2 text-[10px] leading-snug text-slate-400">
            Measured just now by your browser&apos;s own timing APIs. Nothing is sent anywhere.
          </p>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Show this visit's load time and frame rate"
          className="flex items-center gap-2 rounded-full border border-white/10 bg-[rgba(3,7,18,0.75)] px-3 py-1.5 text-[11px] text-slate-300 shadow-lg backdrop-blur-md transition-colors hover:border-cyan-400/40 hover:text-white"
        >
          <Activity size={12} className="text-cyan-300" />
          loaded in {sec(s.load)} <span className="text-slate-600">·</span>{" "}
          <span className={s.fps !== undefined && s.fps < 40 ? "text-amber-300" : "text-emerald-300"}>{s.fps ?? "…"} fps</span>
        </button>
      )}
    </div>
  );
}

/** The same numbers as one line in the footer, for every screen size. */
export function VisitStatsLine() {
  const ref = useRef<HTMLParagraphElement>(null);
  const [seen, setSeen] = useState(false);
  const s = useVisitStats(seen);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setSeen(e.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <p ref={ref} className="font-mono text-[11px] text-slate-400">
      This visit: loaded in <span className="text-slate-300">{sec(s.load)}</span>, largest paint{" "}
      <span className="text-slate-300">{sec(s.lcp)}</span>,{" "}
      {s.jsCached ? "code from cache" : <><span className="text-slate-300">{kb(s)}</span> of code</>}, running at{" "}
      <span className="text-slate-300">{s.fps ?? "…"} fps</span>.
    </p>
  );
}
