"use client";

import { useEffect, useId, useState } from "react";
import dynamic from "next/dynamic";
import { Code2 } from "lucide-react";

export type CodeTab = { label: string; names: string[] };

// The code itself, its highlighter and tabs load the first time a drawer opens.
const CodePanel = dynamic(() => import("@/components/CodePanel"), {
  ssr: false,
  loading: () => <div className="mt-3 rounded-xl border border-white/[0.08] px-4 py-3 font-mono text-xs text-slate-600">Loading…</div>,
});

/** "Show the code" drawer: the real implementation behind a demo, copied from the source at build time. */
export default function CodeDrawer({ tabs, id, children }: { tabs: CodeTab[]; id: string; children?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState(0);
  const panelId = useId();

  // The command menu can open a drawer on a given tab.
  useEffect(() => {
    const onOpen = (e: Event) => {
      const d = (e as CustomEvent<{ id: string; tab?: number }>).detail;
      if (d?.id !== id) return;
      setOpen(true);
      if (typeof d.tab === "number") setTab(d.tab);
    };
    window.addEventListener("open-code-drawer", onOpen);
    return () => window.removeEventListener("open-code-drawer", onOpen);
  }, [id]);

  return (
    <div id={`code-${id}`} className="mt-6 scroll-mt-28">
      <div className="flex flex-wrap gap-2">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-controls={panelId}
        className="inline-flex items-center gap-2 rounded-lg border border-white/10 px-4 py-2 font-mono text-xs text-slate-300 transition-colors hover:border-cyan-400/40 hover:text-cyan-300"
      >
        <Code2 size={14} />
        {open ? "Hide the code" : "Show the code"}
      </button>
      {children}
      </div>
      {open && <CodePanel tabs={tabs} tab={tab} setTab={setTab} panelId={panelId} />}
    </div>
  );
}
