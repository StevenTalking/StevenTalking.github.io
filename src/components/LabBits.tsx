"use client";

import { useEffect, useRef, useState } from "react";

/** A small number card used across the labs. */
export function Stat({ label, value, tone = "text-white" }: { label: string; value: React.ReactNode; tone?: string }) {
  return (
    <div className="rounded-lg border border-white/[0.06] bg-black/20 px-3 py-2 font-mono">
      <div className="text-[10px] uppercase tracking-widest text-slate-500">{label}</div>
      <div className={`text-lg font-bold ${tone}`}>{value}</div>
    </div>
  );
}

export function Btn({
  children,
  onClick,
  primary,
  disabled,
  label,
  pressed,
}: {
  children: React.ReactNode;
  onClick: () => void;
  primary?: boolean;
  disabled?: boolean;
  label?: string;
  pressed?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      aria-pressed={pressed}
      className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-sm transition-colors disabled:opacity-40 ${
        primary || pressed
          ? "border-cyan-400/40 bg-cyan-400/10 text-cyan-100 hover:bg-cyan-400/20"
          : "border-white/10 text-slate-300 hover:bg-white/[0.05]"
      }`}
    >
      {children}
    </button>
  );
}

/** A row of mutually exclusive choices. */
export function Seg<T extends string>({ value, set, options, label }: { value: T; set: (v: T) => void; options: { id: T; label: string }[]; label: string }) {
  return (
    <div role="group" aria-label={label} className="inline-flex flex-wrap gap-1 rounded-lg border border-white/[0.07] bg-black/20 p-1">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={value === o.id}
          onClick={() => set(o.id)}
          className={`rounded-md px-3 py-1 text-xs transition-colors ${value === o.id ? "bg-cyan-400/15 text-cyan-100" : "text-slate-400 hover:text-slate-200"}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** True while the element is on screen, so animations stop when nobody can see them. */
export function useVisible<T extends Element>() {
  const ref = useRef<T>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return [ref, visible] as const;
}

/** Calls tick(dt) every animation frame while active, with dt capped so a background tab doesn't jump. */
export function useTicker(tick: (dt: number) => void, active: boolean) {
  const cb = useRef(tick);
  useEffect(() => {
    cb.current = tick;
  });
  useEffect(() => {
    if (!active) return;
    let raf = 0;
    let last = performance.now();
    const frame = (now: number) => {
      cb.current(Math.min(0.05, (now - last) / 1000));
      last = now;
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [active]);
}
