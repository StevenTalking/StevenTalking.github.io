"use client";

import { motion } from "framer-motion";
import { ExternalLink, Github, ArrowUpRight, Sparkles } from "lucide-react";
import SectionHeading from "@/components/SectionHeading";
import GlowCard from "@/components/GlowCard";
import { PROJECTS } from "@/lib/data";

const PROJECT_ACCENTS = [
  {
    bar: "from-cyan-400 to-sky-500",
    bg: "rgba(34,211,238,0.04)",
    stripe: "rgba(34,211,238,0.08)",
  },
  {
    bar: "from-violet-400 to-purple-500",
    bg: "rgba(139,92,246,0.04)",
    stripe: "rgba(139,92,246,0.08)",
  },
  {
    bar: "from-amber-400 to-orange-500",
    bg: "rgba(245,158,11,0.04)",
    stripe: "rgba(245,158,11,0.08)",
  },
  {
    bar: "from-emerald-400 to-teal-500",
    bg: "rgba(52,211,153,0.04)",
    stripe: "rgba(52,211,153,0.08)",
  },
];

export default function Projects() {
  return (
    <section id="projects" className="relative py-28 sm:py-36">
      {/* Background accents */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute left-0 top-1/3 h-[500px] w-[700px] rounded-full bg-cyan-400/[0.015] blur-[120px]" />
        <div className="absolute right-0 bottom-1/4 h-[400px] w-[500px] rounded-full bg-purple-500/[0.015] blur-[100px]" />
      </div>

      {/* Subtle divider */}
      <div className="pointer-events-none absolute top-0 left-1/2 h-px w-3/4 -translate-x-1/2 bg-gradient-to-r from-transparent via-white/[0.04] to-transparent" />

      <div className="relative mx-auto max-w-6xl px-6 lg:px-8">
        <SectionHeading label="Work" title="Featured Projects" />

        {PROJECTS.length === 0 && <ComingSoon />}

        <div className={`grid gap-6 ${PROJECTS.length > 1 ? "md:grid-cols-2" : "mx-auto max-w-3xl"}`}>
          {PROJECTS.map((project, i) => {
            const accent = PROJECT_ACCENTS[i % PROJECT_ACCENTS.length];
            const url = project.github
              ? project.github.replace("https://github.com/", "github.com/")
              : null;
            return (
              <GlowCard key={project.title} delay={i * 0.12}>
                {/* Browser chrome — bleeds to card edges via negative margin */}
                <div className="-mx-6 -mt-6 mb-5 overflow-hidden sm:-mx-8 sm:-mt-8">
                  {/* Colored accent bar */}
                  <div className={`h-[3px] bg-gradient-to-r ${accent.bar}`} />
                  {/* Browser title bar */}
                  <div
                    className="flex items-center gap-2 border-b border-white/[0.05] px-3 py-2"
                    style={{ background: "rgba(15,15,25,0.6)" }}
                  >
                    <div className="flex items-center gap-1">
                      <div className="h-2 w-2 rounded-full bg-[#ff5f57]/60" />
                      <div className="h-2 w-2 rounded-full bg-[#febc2e]/60" />
                      <div className="h-2 w-2 rounded-full bg-[#28c840]/60" />
                    </div>
                    {url && (
                      <div className="mx-auto max-w-[55%] truncate rounded bg-white/[0.04] px-3 py-0.5 text-center font-mono text-[9px] text-slate-600">
                        {url}
                      </div>
                    )}
                  </div>
                  {/* Screenshot placeholder */}
                  <div
                    className="flex h-28 items-end justify-start px-4 pb-3"
                    style={{
                      background: `linear-gradient(135deg, ${accent.bg} 0%, transparent 70%)`,
                    }}
                  >
                    <div className="w-full space-y-1.5 opacity-50">
                      <div
                        className="h-1.5 w-1/2 rounded-full"
                        style={{ background: accent.stripe }}
                      />
                      <div
                        className="h-1 w-2/3 rounded-full"
                        style={{ background: accent.stripe, opacity: 0.7 }}
                      />
                      <div className="mt-2 flex gap-2">
                        <div className="h-8 flex-1 rounded" style={{ background: accent.stripe }} />
                        <div className="h-8 flex-1 rounded" style={{ background: accent.stripe, opacity: 0.6 }} />
                        <div className="h-8 flex-1 rounded" style={{ background: accent.stripe, opacity: 0.4 }} />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Card header row */}
                <div className="mb-4 flex items-start justify-between">
                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-lg bg-gradient-to-br ${accent.bar} font-mono text-xs font-bold text-white/90 opacity-90`}
                  >
                    {String(i + 1).padStart(2, "0")}
                  </div>
                  <div className="flex items-center gap-1">
                    {project.github && (
                      <a
                        href={project.github}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`${project.title} GitHub repository`}
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition-all duration-300 hover:bg-white/[0.06] hover:text-cyan-400"
                      >
                        <Github size={15} />
                      </a>
                    )}
                    {project.live && (
                      <a
                        href={project.live}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`${project.title} live demo`}
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition-all duration-300 hover:bg-white/[0.06] hover:text-cyan-400"
                      >
                        <ExternalLink size={15} />
                      </a>
                    )}
                  </div>
                </div>

                {/* Title */}
                <h3 className="mb-3 text-lg font-bold tracking-tight text-white transition-colors duration-300 group-hover:text-cyan-300">
                  {project.title}
                </h3>

                {/* Description */}
                <p className="mb-4 text-sm leading-relaxed text-slate-300">
                  {project.description}
                </p>

                {/* Impact callout */}
                <div className="mb-5 flex items-start gap-2.5 rounded-lg border border-cyan-400/10 bg-gradient-to-r from-cyan-400/[0.05] to-transparent px-3.5 py-2.5">
                  <ArrowUpRight size={13} className="mt-0.5 shrink-0 text-cyan-400" />
                  <p className="text-xs leading-relaxed text-cyan-300/80">{project.impact}</p>
                </div>

                {/* Tech pill badges */}
                <div className="flex flex-wrap gap-1.5">
                  {project.technologies.map((tech) => (
                    <span
                      key={tech}
                      className="rounded-full border border-white/[0.07] bg-white/[0.03] px-2.5 py-0.5 font-mono text-[11px] text-slate-400 transition-all duration-300 hover:border-cyan-400/30 hover:text-cyan-400 hover:bg-cyan-400/[0.05]"
                    >
                      {tech}
                    </span>
                  ))}
                </div>
              </GlowCard>
            );
          })}
        </div>

        {/* "More on GitHub" link */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5, delay: 0.3 }}
          className="mt-12 text-center"
        >
          <a
            href="https://github.com/StevenTalking"
            target="_blank"
            rel="noopener noreferrer"
            className="group inline-flex items-center gap-2 font-mono text-sm text-slate-500 transition-colors duration-300 hover:text-cyan-400"
          >
            View more on GitHub
            <ArrowUpRight
              size={14}
              className="transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
            />
          </a>
        </motion.div>
      </div>
    </section>
  );
}

function ComingSoon() {
  const accent = PROJECT_ACCENTS[0];
  return (
    <div className="mx-auto max-w-3xl">
      <GlowCard delay={0}>
        <div className="-mx-6 -mt-6 mb-6 overflow-hidden sm:-mx-8 sm:-mt-8">
          <div className={`h-[3px] bg-gradient-to-r ${accent.bar}`} />
          <div
            className="flex items-center gap-2 border-b border-white/[0.05] px-3 py-2"
            style={{ background: "rgba(15,15,25,0.6)" }}
          >
            <div className="flex items-center gap-1">
              <div className="h-2 w-2 rounded-full bg-[#ff5f57]/60" />
              <div className="h-2 w-2 rounded-full bg-[#febc2e]/60" />
              <div className="h-2 w-2 rounded-full bg-[#28c840]/60" />
            </div>
          </div>
          <div
            className="relative flex h-32 items-center justify-center"
            style={{ background: `linear-gradient(135deg, ${accent.bg} 0%, transparent 70%)` }}
          >
            <div className="w-2/3 space-y-2 opacity-40">
              <div className="h-1.5 w-1/2 animate-pulse rounded-full motion-reduce:animate-none" style={{ background: accent.stripe }} />
              <div className="h-1 w-2/3 animate-pulse rounded-full motion-reduce:animate-none" style={{ background: accent.stripe }} />
              <div className="mt-3 flex gap-2">
                <div className="h-8 flex-1 animate-pulse rounded motion-reduce:animate-none" style={{ background: accent.stripe }} />
                <div className="h-8 flex-1 animate-pulse rounded motion-reduce:animate-none" style={{ background: accent.stripe, opacity: 0.6 }} />
                <div className="h-8 flex-1 animate-pulse rounded motion-reduce:animate-none" style={{ background: accent.stripe, opacity: 0.4 }} />
              </div>
            </div>
          </div>
        </div>

        <div className="text-center">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-cyan-400/20 bg-cyan-400/[0.06] px-3 py-1 font-mono text-[11px] uppercase tracking-widest text-cyan-300">
            <Sparkles size={12} />
            Coming soon
          </div>
          <h3 className="mb-3 text-xl font-bold tracking-tight text-white">New project in the works</h3>
          <p className="mx-auto max-w-lg text-sm leading-relaxed text-slate-300">
            Something new is on the way. Check back soon, or see what I&apos;m building right now in the Lab below.
          </p>
          <a
            href="#lab"
            className="mt-6 inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-4 py-2 text-sm font-medium text-white transition-colors duration-300 hover:border-cyan-400/40 hover:text-cyan-300"
          >
            Explore the Lab
            <ArrowUpRight size={14} />
          </a>
        </div>
      </GlowCard>
    </div>
  );
}
