"use client";

import { motion } from "framer-motion";
import { ExternalLink, Github, ArrowUpRight } from "lucide-react";
import SectionHeading from "@/components/SectionHeading";
import GlowCard from "@/components/GlowCard";
import { PROJECTS } from "@/lib/data";

export default function Projects() {
  return (
    <section id="projects" className="relative py-28 sm:py-36">
      {/* Background accents */}
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute left-0 top-1/3 h-[500px] w-[700px] rounded-full bg-cyan-400/[0.015] blur-[120px]" />
        <div className="absolute right-0 bottom-1/4 h-[400px] w-[500px] rounded-full bg-purple-500/[0.015] blur-[100px]" />
      </div>

      {/* Subtle divider */}
      <div className="pointer-events-none absolute top-0 left-1/2 h-px w-3/4 -translate-x-1/2 bg-gradient-to-r from-transparent via-white/[0.04] to-transparent" />

      <div className="relative mx-auto max-w-6xl px-6 lg:px-8">
        <SectionHeading label="Work" title="Featured Projects" />

        <div className="grid gap-6 md:grid-cols-2">
          {PROJECTS.map((project, i) => (
            <GlowCard key={project.title} delay={i * 0.12}>
              {/* Card header */}
              <div className="mb-5 flex items-start justify-between">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-400/15 to-cyan-400/5 font-mono text-sm font-bold text-cyan-400">
                  {String(i + 1).padStart(2, "0")}
                </div>
                <div className="flex items-center gap-1.5">
                  {project.github && (
                    <a
                      href={project.github}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`${project.title} GitHub repository`}
                      className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition-all duration-300 hover:bg-white/[0.06] hover:text-cyan-400"
                    >
                      <Github size={16} />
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
                      <ExternalLink size={16} />
                    </a>
                  )}
                </div>
              </div>

              {/* Title */}
              <h3 className="mb-3 text-xl font-bold tracking-tight text-white transition-colors duration-300 group-hover:text-cyan-300">
                {project.title}
              </h3>

              {/* Description */}
              <p className="mb-5 text-sm leading-relaxed text-slate-400">
                {project.description}
              </p>

              {/* Impact callout */}
              <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-cyan-400/10 bg-gradient-to-r from-cyan-400/[0.04] to-transparent px-4 py-3">
                <ArrowUpRight size={14} className="mt-0.5 shrink-0 text-cyan-400" />
                <p className="text-xs leading-relaxed text-cyan-300/80">{project.impact}</p>
              </div>

              {/* Technologies */}
              <div className="flex flex-wrap gap-2">
                {project.technologies.map((tech, techIndex) => (
                  <motion.span
                    key={tech}
                    initial={{ opacity: 0, scale: 0.9 }}
                    whileInView={{ opacity: 1, scale: 1 }}
                    viewport={{ once: true }}
                    transition={{ delay: techIndex * 0.03 }}
                    className="rounded-md border border-white/[0.06] bg-white/[0.03] px-2.5 py-1 font-mono text-[11px] text-slate-400 transition-all duration-300 hover:border-cyan-400/30 hover:text-cyan-400 hover:bg-cyan-400/[0.04]"
                  >
                    {tech}
                  </motion.span>
                ))}
              </div>
            </GlowCard>
          ))}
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
