"use client";

import { useEffect, useState, useMemo } from "react";
import { motion, useMotionValue, useSpring } from "framer-motion";
import { ArrowDown, Github, Instagram, Mail, ChevronRight } from "lucide-react";
import { SOCIAL_LINKS } from "@/lib/data";

function TypingEffect({ texts }: { texts: string[] }) {
  const [textIndex, setTextIndex] = useState(0);
  const [charIndex, setCharIndex] = useState(0);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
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
  }, [charIndex, isDeleting, textIndex, texts]);

  return (
    <span className="font-mono text-cyan-400">
      {texts[textIndex].slice(0, charIndex)}
      <motion.span
        animate={{ opacity: [1, 0] }}
        transition={{ duration: 0.5, repeat: Infinity, repeatType: "reverse" }}
        className="ml-0.5 inline-block h-[1.1em] w-[2px] bg-cyan-400 align-middle"
      />
    </span>
  );
}

function FloatingOrb({
  delay,
  size,
  x,
  y,
  color,
}: {
  delay: number;
  size: number;
  x: string;
  y: string;
  color: string;
}) {
  return (
    <motion.div
      className="absolute rounded-full"
      style={{
        width: size,
        height: size,
        left: x,
        top: y,
        background: `radial-gradient(circle, ${color} 0%, transparent 70%)`,
      }}
      animate={{
        y: [0, -20, 0, 15, 0],
        x: [0, 10, -8, 5, 0],
        scale: [1, 1.05, 0.95, 1.02, 1],
      }}
      transition={{
        duration: 8 + delay * 2,
        delay,
        repeat: Infinity,
        ease: "easeInOut",
      }}
    />
  );
}

function CodeSnippet() {
  const lines = [
    { indent: 0, content: [{ text: "const ", color: "text-[#c586c0]" }, { text: "developer", color: "text-[#9cdcfe]" }, { text: " = {", color: "text-slate-300" }] },
    { indent: 1, content: [{ text: "name", color: "text-[#9cdcfe]" }, { text: ": ", color: "text-slate-400" }, { text: '"Steven Baran"', color: "text-[#ce9178]" }, { text: ",", color: "text-slate-400" }] },
    { indent: 1, content: [{ text: "role", color: "text-[#9cdcfe]" }, { text: ": ", color: "text-slate-400" }, { text: '"Software Engineer"', color: "text-[#ce9178]" }, { text: ",", color: "text-slate-400" }] },
    { indent: 1, content: [{ text: "stack", color: "text-[#9cdcfe]" }, { text: ": ", color: "text-slate-400" }, { text: "[", color: "text-yellow-300" }, { text: '"React"', color: "text-[#ce9178]" }, { text: ", ", color: "text-slate-400" }, { text: '"TypeScript"', color: "text-[#ce9178]" }, { text: ", ", color: "text-slate-400" }, { text: '"Next.js"', color: "text-[#ce9178]" }, { text: "]", color: "text-yellow-300" }, { text: ",", color: "text-slate-400" }] },
    { indent: 1, content: [{ text: "focus", color: "text-[#9cdcfe]" }, { text: ": ", color: "text-slate-400" }, { text: '"Data Visualization"', color: "text-[#ce9178]" }, { text: ",", color: "text-slate-400" }] },
    { indent: 1, content: [{ text: "coffee", color: "text-[#9cdcfe]" }, { text: ": ", color: "text-slate-400" }, { text: "Infinity", color: "text-[#b5cea8]" }, { text: ",", color: "text-slate-400" }] },
    { indent: 0, content: [{ text: "};", color: "text-slate-300" }] },
  ];

  return (
    <motion.div
      initial={{ opacity: 0, x: 50 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 1, delay: 1.2, ease: [0.22, 1, 0.36, 1] }}
      className="hidden w-full max-w-[400px] overflow-hidden rounded-xl border border-white/[0.08] shadow-2xl shadow-black/40 backdrop-blur-sm lg:block"
      style={{ background: "rgba(30, 30, 46, 0.85)" }}
    >
      {/* VS Code title bar */}
      <div className="border-b border-white/[0.06]" style={{ background: "rgba(24, 24, 38, 0.95)" }}>
        {/* Traffic lights + title */}
        <div className="flex items-center gap-3 px-4 py-2.5">
          <div className="flex items-center gap-1.5">
            <div className="h-3 w-3 rounded-full bg-[#ff5f57]" />
            <div className="h-3 w-3 rounded-full bg-[#febc2e]" />
            <div className="h-3 w-3 rounded-full bg-[#28c840]" />
          </div>
          <span className="flex-1 text-center font-mono text-[10px] text-slate-500">
            portfolio.tsx — VS Code
          </span>
        </div>
        {/* File tab row */}
        <div className="flex text-[11px]">
          <div className="flex items-center gap-2 border-r border-white/[0.06] border-t border-t-cyan-400/60 bg-[rgba(30,30,46,0.85)] px-4 py-1.5 text-slate-200">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" className="text-cyan-400">
              <path d="M13.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8.5L13.5 2z" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
              <path d="M13 2v7h7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
            portfolio.tsx
          </div>
          <div className="flex items-center px-4 py-1.5 text-slate-600">
            index.ts
          </div>
        </div>
      </div>

      {/* Code area */}
      <div className="px-0 py-3 font-mono text-[12.5px]">
        {lines.map((line, lineIndex) => (
          <motion.div
            key={lineIndex}
            initial={{ opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 1.5 + lineIndex * 0.09, duration: 0.35 }}
            className="flex items-center px-1 py-[1px] hover:bg-white/[0.03]"
          >
            <span className="mr-4 w-6 shrink-0 select-none text-right text-[10px] text-slate-600">
              {lineIndex + 1}
            </span>
            <span style={{ paddingLeft: `${line.indent * 18}px` }}>
              {line.content.map((segment, segIndex) => (
                <span key={segIndex} className={segment.color}>
                  {segment.text}
                </span>
              ))}
            </span>
          </motion.div>
        ))}
      </div>

      {/* VS Code status bar */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 2.4 }}
        className="flex items-center justify-between border-t border-white/[0.05] px-4 py-1.5"
        style={{ background: "rgba(34, 211, 238, 0.12)" }}
      >
        <div className="flex items-center gap-3 font-mono text-[9px] text-cyan-400/70">
          <span className="flex items-center gap-1">
            <svg width="9" height="9" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 1 0 0 20A10 10 0 0 0 12 2zm0 18a8 8 0 1 1 0-16 8 8 0 0 1 0 16z" opacity=".3"/><path d="M12 7a1 1 0 0 0-1 1v4a1 1 0 0 0 .553.894l3 1.5a1 1 0 1 0 .894-1.788L13 11.382V8a1 1 0 0 0-1-1z"/></svg>
            TypeScript
          </span>
          <span>UTF-8</span>
        </div>
        <div className="flex items-center gap-1.5 font-mono text-[9px] text-cyan-400/70">
          <motion.span
            animate={{ opacity: [1, 0] }}
            transition={{ duration: 0.9, repeat: Infinity, repeatType: "reverse" }}
            className="inline-block h-2 w-1 bg-green-400/70"
          />
          <span>Ready</span>
        </div>
      </motion.div>
    </motion.div>
  );
}

export default function Hero() {
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const springX = useSpring(mouseX, { stiffness: 20, damping: 15 });
  const springY = useSpring(mouseY, { stiffness: 20, damping: 15 });

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      mouseX.set((e.clientX - window.innerWidth / 2) * 0.02);
      mouseY.set((e.clientY - window.innerHeight / 2) * 0.02);
    };
    window.addEventListener("mousemove", handleMouseMove);
    return () => window.removeEventListener("mousemove", handleMouseMove);
  }, [mouseX, mouseY]);

  const orbs = useMemo(
    () => [
      { delay: 0, size: 500, x: "15%", y: "20%", color: "rgba(34, 211, 238, 0.04)" },
      { delay: 2, size: 400, x: "65%", y: "30%", color: "rgba(139, 92, 246, 0.03)" },
      { delay: 4, size: 350, x: "80%", y: "60%", color: "rgba(34, 211, 238, 0.025)" },
    ],
    []
  );

  return (
    <section id="hero" className="relative flex min-h-screen items-center overflow-hidden">
      {/* Animated background orbs */}
      <div className="pointer-events-none absolute inset-0">
        {orbs.map((orb, i) => (
          <FloatingOrb key={i} {...orb} />
        ))}
      </div>

      {/* Grid pattern */}
      <motion.div
        style={{ x: springX, y: springY }}
        className="pointer-events-none absolute inset-0 opacity-[0.025]"
      >
        <div
          className="h-full w-full"
          style={{
            backgroundImage: `linear-gradient(rgba(34, 211, 238, 0.4) 1px, transparent 1px),
              linear-gradient(90deg, rgba(34, 211, 238, 0.4) 1px, transparent 1px)`,
            backgroundSize: "60px 60px",
          }}
        />
      </motion.div>

      {/* Gradient overlay at bottom */}
      <div className="pointer-events-none absolute bottom-0 left-0 right-0 h-40 bg-gradient-to-t from-navy-950 to-transparent" />

      <div className="relative mx-auto flex w-full max-w-6xl flex-col items-center gap-16 px-6 pt-28 pb-20 lg:flex-row lg:items-center lg:justify-between lg:px-8 lg:pt-0">
        {/* Text content */}
        <div className="max-w-2xl text-center lg:text-left">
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
            initial={{ opacity: 0, y: 30 }}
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
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.6 }}
            className="mt-5 text-xl text-slate-400 sm:text-2xl"
          >
            I build{" "}
            <TypingEffect
              texts={[
                "performant web applications",
                "data-driven dashboards",
                "beautiful user interfaces",
                "scalable frontend systems",
              ]}
            />
          </motion.div>

          {/* Sub-description */}
          <motion.p
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.8 }}
            className="mx-auto mt-6 max-w-lg text-base leading-relaxed text-slate-400/90 sm:text-lg lg:mx-0"
          >
            Full Stack Software Engineer specializing in algorithmic design and server architecture.
            I craft polished, performant technologies that turn complex data into clear insights.
          </motion.p>

          {/* CTA buttons */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 1 }}
            className="mt-10 flex flex-wrap items-center justify-center gap-4 lg:justify-start"
          >
            <a
              href="#projects"
              className="group relative inline-flex items-center gap-2 overflow-hidden rounded-xl bg-gradient-to-r from-cyan-400 to-cyan-500 px-7 py-3.5 text-sm font-semibold text-navy-950 transition-all duration-300 hover:shadow-[0_0_40px_rgba(34,211,238,0.35)]"
            >
              <span className="relative z-10">View Projects</span>
              <ChevronRight
                size={16}
                className="relative z-10 transition-transform duration-300 group-hover:translate-x-1"
              />
              <span className="absolute inset-0 -translate-x-full bg-gradient-to-r from-white/0 via-white/25 to-white/0 transition-transform duration-700 group-hover:translate-x-full" />
            </a>
            <a
              href="#contact"
              className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.02] px-7 py-3.5 text-sm font-semibold text-slate-300 backdrop-blur-sm transition-all duration-300 hover:border-cyan-400/30 hover:bg-white/[0.05] hover:text-white hover:shadow-[0_0_20px_rgba(34,211,238,0.1)]"
            >
              Get in Touch
            </a>
            <a
              href="/resume.pdf"
              target="_blank"
              rel="noopener noreferrer"
              className="group inline-flex items-center gap-2 rounded-xl px-4 py-3.5 text-sm font-medium text-slate-400 transition-all duration-300 hover:text-cyan-400"
            >
              Resume
              <ArrowDown
                size={14}
                className="transition-transform duration-300 group-hover:translate-y-0.5"
              />
            </a>
          </motion.div>

          {/* Social links */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.6, delay: 1.3 }}
            className="mt-10 flex items-center justify-center gap-3 lg:justify-start"
          >
            <span className="mr-2 text-xs text-slate-600">Find me on</span>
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
                className="group flex h-10 w-10 items-center justify-center rounded-xl border border-white/[0.06] bg-white/[0.02] text-slate-500 transition-all duration-300 hover:border-cyan-400/30 hover:bg-cyan-400/[0.06] hover:text-cyan-400 hover:shadow-[0_0_15px_rgba(34,211,238,0.1)]"
              >
                <Icon size={17} />
              </a>
            ))}
          </motion.div>
        </div>

        {/* Code snippet */}
        <CodeSnippet />
      </div>

      {/* Scroll indicator */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 2.5 }}
        className="absolute bottom-10 left-1/2 -translate-x-1/2"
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
