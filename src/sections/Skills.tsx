"use client";

import { motion } from "framer-motion";
import { Code2, Server, BarChart3, Wrench } from "lucide-react";
import SectionHeading from "@/components/SectionHeading";
import { SKILLS } from "@/lib/data";

const CATEGORY_ICONS: Record<string, typeof Code2> = {
  frontend: Code2,
  backend: Server,
  dataViz: BarChart3,
  tools: Wrench,
};

export default function Skills() {
  const categories = Object.entries(SKILLS);

  return (
    <section id="skills" className="relative py-28 sm:py-36">
      {/* Subtle divider */}
      <div className="pointer-events-none absolute top-0 left-1/2 h-px w-3/4 -translate-x-1/2 bg-gradient-to-r from-transparent via-white/[0.04] to-transparent" />

      {/* Background accent */}
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute right-0 top-1/2 h-[400px] w-[600px] -translate-y-1/2 rounded-full bg-purple-500/[0.015] blur-[120px]" />
      </div>

      <div className="relative mx-auto max-w-6xl px-6 lg:px-8">
        <SectionHeading label="Expertise" title="Skills & Tools" />

        <div className="grid gap-6 sm:grid-cols-2">
          {categories.map(([key, category], catIndex) => {
            const Icon = CATEGORY_ICONS[key] || Code2;
            return (
              <motion.div
                key={category.label}
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-60px" }}
                transition={{
                  duration: 0.6,
                  delay: catIndex * 0.1,
                  ease: [0.22, 1, 0.36, 1],
                }}
                className="group relative overflow-hidden rounded-2xl border border-white/[0.06] bg-gradient-to-br from-white/[0.03] to-transparent p-7 transition-all duration-500 hover:border-cyan-400/15 hover:shadow-[0_0_40px_rgba(34,211,238,0.04)] sm:p-8"
              >
                {/* Hover glow */}
                <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-cyan-400/[0.03] opacity-0 blur-[60px] transition-opacity duration-500 group-hover:opacity-100" />

                {/* Header */}
                <div className="relative mb-4 flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-cyan-400/10 text-cyan-400 transition-all duration-300 group-hover:bg-cyan-400/20 group-hover:shadow-[0_0_12px_rgba(34,211,238,0.15)]">
                    <Icon size={17} />
                  </div>
                  <div>
                    <div className="font-mono text-xs tracking-widest text-cyan-400 uppercase">
                      {category.label}
                    </div>
                  </div>
                </div>

                <p className="relative mb-5 text-sm leading-relaxed text-slate-400">
                  {category.description}
                </p>

                {/* Skill badges */}
                <div className="relative flex flex-wrap gap-2">
                  {category.items.map((skill, skillIndex) => (
                    <motion.div
                      key={skill}
                      initial={{ opacity: 0, scale: 0.85 }}
                      whileInView={{ opacity: 1, scale: 1 }}
                      viewport={{ once: true }}
                      transition={{
                        duration: 0.35,
                        delay: catIndex * 0.08 + skillIndex * 0.04,
                      }}
                      className="cursor-default rounded-lg border border-white/[0.06] bg-white/[0.03] px-3 py-1.5 text-sm text-slate-300 transition-all duration-300 hover:border-cyan-400/30 hover:text-cyan-400 hover:bg-cyan-400/[0.06] hover:shadow-[0_0_16px_rgba(34,211,238,0.1)]"
                    >
                      {skill}
                    </motion.div>
                  ))}
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
