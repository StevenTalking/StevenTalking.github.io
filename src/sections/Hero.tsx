"use client";

import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Mail, ChevronRight } from "lucide-react";

function GithubIcon({ size = 17 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4" />
      <path d="M9 18c-4.51 2-5-2-7-2" />
    </svg>
  );
}

function InstagramIcon({ size = 17 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
      <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
    </svg>
  );
}
import { SOCIAL_LINKS } from "@/lib/data";
import dynamic from "next/dynamic";

// The background loads in its own chunk after the page, so it never delays the first paint.
const PathfindingBackground = dynamic(() => import("@/components/PathfindingBackground"), { ssr: false });
// on big screens, this visit's real load time and frame rate sit in the hero's corner
const VisitStatsChip = dynamic(() => import("@/components/VisitStats").then((m) => m.VisitStatsChip), { ssr: false });

function TypingEffect({ texts }: { texts: string[] }) {
  const longest = texts.reduce((a, b) => (b.length > a.length ? b : a), "");
  const [textIndex, setTextIndex] = useState(0);
  const [charIndex, setCharIndex] = useState(0);
  const [isDeleting, setIsDeleting] = useState(false);
  const reduceMotion = usePrefersReducedMotion();

  useEffect(() => {
    if (reduceMotion) {
      // show the first phrase whole, without typing; set after hydration so server and client match
      const t = setTimeout(() => {
        setTextIndex(0);
        setCharIndex(texts[0].length);
      }, 0);
      return () => clearTimeout(t);
    }
    const currentText = texts[textIndex];
    const timeout = setTimeout(
      () => {
        if (!isDeleting) {
          if (charIndex < currentText.length) {
            setCharIndex(charIndex + 1);
          } else {
            setTimeout(() => setIsDeleting(true), 2200);
          }
        } else {
          if (charIndex > 0) {
            setCharIndex(charIndex - 1);
          } else {
            setIsDeleting(false);
            setTextIndex((textIndex + 1) % texts.length);
          }
        }
      },
      isDeleting ? 25 : 55
    );
    return () => clearTimeout(timeout);
  }, [charIndex, isDeleting, textIndex, texts, reduceMotion]);

  return (
    // The longest phrase sits invisibly in the same grid cell, so the line
    // keeps its height while the text types and wraps (no layout shift).
    <span className="relative inline-grid font-mono text-cyan-400 align-top">
      <span className="invisible col-start-1 row-start-1" aria-hidden="true">
        {longest}
      </span>
      <span className="col-start-1 row-start-1" aria-hidden="true">
        {texts[textIndex].slice(0, charIndex)}
        <motion.span
          animate={{ opacity: [1, 0] }}
          transition={{ duration: 0.5, repeat: Infinity, repeatType: "reverse" }}
          className="ml-0.5 inline-block h-[1.1em] w-[2px] bg-cyan-400 align-middle"
        />
      </span>
      <span className="sr-only">{texts.join(", ")}</span>
    </span>
  );
}

export default function Hero() {
  return (
    <section id="hero" className="relative flex min-h-screen items-center overflow-hidden">
      {/* A live shortest-path search across a random graph: five algorithms, pick your own route, step through it */}
      <PathfindingBackground />

      {/* Hero content — left-anchored */}
      {/* the empty space around the words passes clicks through to the graph */}
      <div className="pointer-events-none relative mx-auto w-full max-w-6xl px-6 pb-14 pt-28 lg:px-8 lg:pb-20 lg:pt-0">
        {/* words pass taps through to the graph behind them; only the buttons and links catch them */}
        <div data-hero-text className="pointer-events-none max-w-2xl text-center lg:text-left">

          {/* Status badge */}
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.5, delay: 0.2 }}
            className="mb-6 inline-flex items-center gap-2.5 rounded-full border border-cyan-400/20 bg-cyan-400/[0.06] px-4 py-2 font-mono text-xs text-cyan-400 shadow-[0_0_20px_rgba(34,211,238,0.08)]"
          >
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-cyan-400 opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-cyan-400" />
            </span>
            Available for opportunities
          </motion.div>

          {/* Heading */}
          <motion.h1
            initial={{ y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.4, ease: [0.22, 1, 0.36, 1] }}
            className="text-4xl font-extrabold leading-[1.1] tracking-tight text-white sm:text-5xl lg:text-[3.5rem]"
          >
            Hi, I&apos;m{" "}
            <span className="relative inline-block">
              <span className="animated-gradient-text relative z-10 bg-gradient-to-r from-cyan-400 via-sky-300 to-cyan-400 bg-clip-text text-transparent">
                Steven Baran
              </span>
              <motion.span
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ duration: 0.6, delay: 1 }}
                className="absolute -bottom-1 left-0 h-3 w-full origin-left -skew-x-3 bg-cyan-400/10"
              />
            </span>
          </motion.h1>

          {/* Typing effect */}
          <motion.div
            initial={{ y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.6 }}
            className="mt-5 text-xl text-slate-200 sm:text-2xl"
          >
            I build{" "}
            <TypingEffect
              texts={[
                "systems that scale",
                "fast, correct algorithms",
                "reliable data pipelines",
                "performant web applications",
              ]}
            />
          </motion.div>

          {/* Sub-description */}
          <motion.p
            initial={{ y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.8 }}
            className="mx-auto mt-6 max-w-xl text-lg leading-relaxed text-slate-200 sm:text-xl lg:mx-0"
          >
            <span className="font-semibold text-white">Full Stack Software Engineer</span> specializing in{" "}
            <span className="font-semibold text-cyan-300">algorithmic design</span> and{" "}
            <span className="font-semibold text-cyan-300">server architecture</span>. I craft polished, performant
            technologies that turn complex data into <span className="font-semibold text-white">clear insights</span>.
          </motion.p>

          {/* CTA buttons */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 1 }}
            className="pointer-events-auto mx-auto mt-10 flex w-fit flex-wrap items-center justify-center gap-4 lg:mx-0 lg:justify-start"
          >
            <a
              href="#projects"
              className="group inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/[0.04] px-7 py-3.5 text-sm font-semibold text-white backdrop-blur-sm transition-all duration-300 hover:border-cyan-400/40 hover:bg-white/[0.07] hover:shadow-[0_0_20px_rgba(34,211,238,0.12)]"
            >
              View Projects
              <ChevronRight size={16} className="transition-transform duration-300 group-hover:translate-x-1" />
            </a>
            <a
              href="#contact"
              className="group relative inline-flex items-center gap-2 overflow-hidden rounded-xl bg-gradient-to-r from-cyan-400 to-cyan-500 px-7 py-3.5 text-sm font-semibold text-navy-950 transition-all duration-300 hover:shadow-[0_0_40px_rgba(34,211,238,0.35)]"
            >
              <span className="relative z-10">Get in Touch</span>
              <span className="absolute inset-0 -translate-x-full bg-gradient-to-r from-white/0 via-white/25 to-white/0 transition-transform duration-700 group-hover:translate-x-full" />
            </a>
          </motion.div>

          {/* Social links */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.6, delay: 1.3 }}
            className="pointer-events-auto mx-auto mt-10 flex w-fit items-center justify-center gap-3 lg:mx-0"
          >
            <span className="mr-2 text-xs text-slate-400">Find me on</span>
            {[
              { icon: GithubIcon, href: SOCIAL_LINKS.github, label: "GitHub" },
              { icon: InstagramIcon, href: SOCIAL_LINKS.instagram, label: "Instagram" },
              { icon: Mail, href: `mailto:${SOCIAL_LINKS.email}`, label: "Email" },
            ].map(({ icon: Icon, href, label }) => (
              <a
                key={label}
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={label}
                className="group flex h-10 w-10 items-center justify-center rounded-xl border border-white/[0.06] bg-white/[0.02] text-slate-500 transition-all duration-300 hover:border-cyan-400/30 hover:bg-cyan-400/[0.06] hover:text-cyan-400 hover:shadow-[0_0_15px_rgba(34,211,238,0.1)]"
              >
                <Icon size={17} />
              </a>
            ))}
          </motion.div>
        </div>
        {/* phones: the note on the live search goes here, in flow, filled in by the background */}
        <div id="hero-caption" className="mx-auto mt-8 min-h-[5.25rem] max-w-md lg:hidden" />
      </div>

      <div className="absolute bottom-6 left-6 z-10 hidden lg:block">
        <VisitStatsChip />
      </div>

      {/* Scroll indicator (big screens only; on phones the hero runs past one screen) */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 2.5 }}
        className="absolute bottom-10 left-1/2 hidden -translate-x-1/2 lg:block"
      >
        <a href="#about" aria-label="Scroll to about section">
          <motion.div
            animate={{ y: [0, 8, 0] }}
            transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
            className="flex flex-col items-center gap-2 text-slate-600 transition-colors duration-300 hover:text-slate-400"
          >
            <span className="font-mono text-[10px] tracking-[0.2em] uppercase">Scroll</span>
            <div className="flex h-7 w-4 items-start justify-center rounded-full border border-slate-700 p-1">
              <motion.div
                animate={{ y: [0, 6, 0] }}
                transition={{ duration: 1.5, repeat: Infinity }}
                className="h-1.5 w-1 rounded-full bg-slate-500"
              />
            </div>
          </motion.div>
        </a>
      </motion.div>
    </section>
  );
}
