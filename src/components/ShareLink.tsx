"use client";

import { useState } from "react";
import { Check, Link2 } from "lucide-react";

/**
 * "Copy link" button: copies an address that reopens this section with the
 * settings passed in, so a demo can be shared exactly as it looks.
 */
export default function ShareLink({
  section,
  params,
  label = "Copy link",
}: {
  section: string;
  params: Record<string, string | number | boolean>;
  label?: string;
}) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) q.set(k, String(v));
    const url = `${window.location.origin}${window.location.pathname}?${q.toString()}#${section}`;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // clipboard blocked: fall back to putting the link in the address bar
      window.history.replaceState(null, "", url);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  return (
    <button
      type="button"
      onClick={copy}
      className="inline-flex items-center gap-2 rounded-lg border border-white/10 px-4 py-2 font-mono text-xs text-slate-300 transition-colors hover:border-cyan-400/40 hover:text-cyan-300"
      aria-live="polite"
    >
      {copied ? <Check size={14} className="text-emerald-300" /> : <Link2 size={14} />}
      {copied ? "Link copied" : label}
    </button>
  );
}
