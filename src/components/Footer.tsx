"use client";

import { Github, Instagram, Mail } from "lucide-react";
import { SOCIAL_LINKS } from "@/lib/data";

export default function Footer() {
  return (
    <footer className="border-t border-white/[0.04] py-8">
      <div className="mx-auto flex max-w-6xl flex-col items-center gap-4 px-6 sm:flex-row sm:justify-between lg:px-8">
        <div className="font-mono text-xs text-slate-500">
          <span className="text-cyan-400/60">{"<"}</span>
          {" Steven Baran "}
          <span className="text-cyan-400/60">{"/>"}</span>
          {" "}
          <span className="text-slate-600">&copy; {new Date().getFullYear()}</span>
        </div>

        <div className="flex items-center gap-3">
          {[
            { icon: Github, href: SOCIAL_LINKS.github, label: "GitHub" },
            { icon: Instagram, href: SOCIAL_LINKS.instagram, label: "Instagram" },
            { icon: Mail, href: `mailto:${SOCIAL_LINKS.email}`, label: "Email" },
          ].map(({ icon: Icon, href, label }) => (
            <a
              key={label}
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={label}
              className="flex h-8 w-8 items-center justify-center rounded-md text-slate-600 transition-colors duration-300 hover:text-cyan-400"
            >
              <Icon size={15} />
            </a>
          ))}
        </div>
      </div>
    </footer>
  );
}
