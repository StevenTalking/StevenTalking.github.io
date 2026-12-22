"use client";

import { Fragment } from "react";
import { ExternalLink } from "lucide-react";
import { SNIPPETS } from "@/lib/snippets.generated";
import type { CodeTab } from "@/components/CodeDrawer";

const FILE = "src/lib/simulations.ts";
const BLOB = `https://github.com/StevenTalking/StevenTalking.github.io/blob/main/${FILE}`;

// A deliberately small TypeScript highlighter: comments, strings, numbers,
// keywords, types and calls. Enough to read the code, with no library to ship.
const KEYWORDS = new Set(
  "export class function const let return if else while for of new private readonly this constructor true false undefined as type".split(" ")
);
const TOKEN =
  /(\/\/.*|\/\*[\s\S]*?\*\/)|(`(?:[^`\\]|\\.)*`|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')|(\b0x[0-9a-fA-F]+\b|\b\d+(?:\.\d+)?\b)|([A-Za-z_$][\w$]*)/g;

function highlight(line: string) {
  const out: React.ReactNode[] = [];
  let last = 0;
  let k = 0;
  for (const m of line.matchAll(TOKEN)) {
    const i = m.index ?? 0;
    if (i > last) out.push(line.slice(last, i));
    const [text, comment, str, num, word] = m;
    let cls = "";
    if (comment) cls = "text-slate-500 italic";
    else if (str) cls = "text-emerald-300";
    else if (num) cls = "text-amber-300";
    else if (word && KEYWORDS.has(word)) cls = "text-violet-300";
    else if (word && /^[A-Z]/.test(word)) cls = "text-cyan-300";
    else if (word && line[i + text.length] === "(") cls = "text-sky-300";
    out.push(cls ? <span key={k++} className={cls}>{text}</span> : text);
    last = i + text.length;
  }
  if (last < line.length) out.push(line.slice(last));
  return out;
}

/** The open drawer: tabs and the real source, loaded only when someone opens it. */
export default function CodePanel({
  tabs,
  tab,
  setTab,
  panelId,
}: {
  tabs: CodeTab[];
  tab: number;
  setTab: (i: number) => void;
  panelId: string;
}) {
  const parts = tabs[tab].names.map((n) => SNIPPETS[n]);
  const from = Math.min(...parts.map((p) => p.from));
  const to = Math.max(...parts.map((p) => p.to));

  return (
    <div id={panelId} className="mt-3 overflow-hidden rounded-xl border border-white/[0.08] bg-[rgb(5,9,20)]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] px-3 py-2">
        <div className="flex flex-wrap gap-1" role="tablist" aria-label="Implementation">
          {tabs.map((t, i) => (
            <button
              key={t.label}
              type="button"
              role="tab"
              aria-selected={i === tab}
              onClick={() => setTab(i)}
              className={`rounded-md px-2.5 py-1 font-mono text-[11px] transition-colors ${
                i === tab ? "bg-cyan-400/10 text-cyan-300" : "text-slate-500 hover:text-slate-200"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <a
          href={`${BLOB}#L${from}-L${to}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 font-mono text-[11px] text-slate-500 transition-colors hover:text-cyan-300"
        >
          {FILE}:{from}–{to} <ExternalLink size={11} />
        </a>
      </div>
      <pre className="max-h-[440px] overflow-auto py-3 font-mono text-[12px] leading-[1.65]" role="tabpanel">
        <code>
          {parts.map((p, pi) => (
            <Fragment key={pi}>
              {pi > 0 && <div className="select-none px-4 text-slate-700">⋮</div>}
              {p.code.split("\n").map((line, li) => (
                <div key={li} className="flex px-4 hover:bg-white/[0.02]">
                  <span className="mr-4 w-7 shrink-0 select-none text-right text-slate-600 tabular-nums">{p.from + li}</span>
                  <span className="whitespace-pre text-slate-200">{highlight(line)}</span>
                </div>
              ))}
            </Fragment>
          ))}
        </code>
      </pre>
    </div>
  );
}
