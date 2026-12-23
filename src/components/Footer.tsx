"use client";

import { Github, Instagram, Mail } from "lucide-react";
import dynamic from "next/dynamic";
import { SOCIAL_LINKS } from "@/lib/data";

// this visit's real load time and frame rate, measured in the browser
const VisitStatsLine = dynamic(() => import("@/components/VisitStats").then((m) => m.VisitStatsLine), { ssr: false });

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

        {/* live status of the test suite that runs on every push */}
        <div className="flex items-center gap-4 font-mono text-[11px] text-slate-500">
          <a href="/how-it-works/" className="transition-colors hover:text-cyan-400">
            How the hero works
          </a>
          <a
            href="https://github.com/StevenTalking/StevenTalking.github.io/actions/workflows/tests.yml"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center opacity-80 transition-opacity hover:opacity-100"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="https://github.com/StevenTalking/StevenTalking.github.io/actions/workflows/tests.yml/badge.svg?branch=main"
              alt="Tests"
              width={108}
              height={20}
              loading="lazy"
              // if GitHub can't be reached, show nothing rather than a broken image
              onError={(e) => (e.currentTarget.style.display = "none")}
            />
          </a>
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
      <div className="mx-auto mt-5 max-w-6xl px-6 text-center sm:text-left lg:px-8">
        <VisitStatsLine />
      </div>
    </footer>
  );
}
