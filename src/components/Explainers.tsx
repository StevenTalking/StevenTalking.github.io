import { ChevronDown } from "lucide-react";

export type Explainer = { name: string; complexity: string; body: string };

/**
 * The write-up under a lab, folded away by default so the Lab section stays
 * short. It is plain HTML (details/summary), so the text is in the page for
 * search engines and screen readers even while closed.
 */
export default function Explainers({ items, label = "How each one works" }: { items: Explainer[]; label?: string }) {
  return (
    <details className="group mt-4 rounded-xl border border-white/[0.06] bg-white/[0.015]">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm text-slate-300 transition-colors hover:text-white [&::-webkit-details-marker]:hidden">
        <span>
          {label}
          <span className="ml-2 font-mono text-[11px] text-slate-500">{items.map((i) => i.name).join(" · ")}</span>
        </span>
        <ChevronDown size={16} className="shrink-0 text-slate-500 transition-transform group-open:rotate-180" />
      </summary>
      <div className="grid gap-4 border-t border-white/[0.05] p-4 md:grid-cols-3">
        {items.map((w) => (
          <article key={w.name}>
            <h3 className="text-base font-semibold text-white">{w.name}</h3>
            <p className="mt-1 font-mono text-[11px] text-cyan-400/80">{w.complexity}</p>
            <p className="mt-2 text-sm leading-relaxed text-slate-400">{w.body}</p>
          </article>
        ))}
      </div>
    </details>
  );
}
