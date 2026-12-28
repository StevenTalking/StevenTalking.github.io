"use client";

import { motion } from "framer-motion";
import { Code2, Server, BarChart3, Wrench, Terminal, Network } from "lucide-react";
import SectionHeading from "@/components/SectionHeading";
import { SKILLS } from "@/lib/data";

const CATEGORY_ICONS: Record<string, typeof Code2> = {
  languages: Terminal,
  systems: Network,
  frontend: Code2,
  backend: Server,
  dataViz: BarChart3,
  tools: Wrench,
};

const SKILL_COLORS: Record<string, string> = {
  "C": "#a8b9cc",
  "C++": "#659ad2",
  "Java": "#f89820",
  "C#": "#9b4f96",
  "Swift": "#f05138",
  "Distributed Systems": "#22d3ee",
  "Raft Consensus": "#a78bfa",
  "CRDTs": "#fbbf24",
  "Consistent Hashing": "#34d399",
  "Load Balancing": "#38bdf8",
  "Rate Limiting": "#f472b6",
  "LRU Caching": "#818cf8",
  "Bloom Filters": "#2dd4bf",
  "Graph Search": "#fb923c",
  "Queueing Theory": "#f87171",
  "Supabase": "#3ecf8e",
  "Canvas 2D": "#e879f9",
  "Lighthouse": "#f44b21",
  "React": "#61dafb",
  "Next.js": "#94a3b8",
  "TypeScript": "#3178c6",
  "JavaScript": "#f7df1e",
  "Tailwind CSS": "#38bdf8",
  "Framer Motion": "#ff0055",
  "HTML5": "#e34f26",
  "CSS3": "#1572b6",
  "Node.js": "#68a063",
  "Express": "#94a3b8",
  "Python": "#3776ab",
  "REST APIs": "#f97316",
  "GraphQL": "#e10098",
  "PostgreSQL": "#4169e1",
  "MongoDB": "#47a248",
  "D3.js": "#f9a03c",
  "Recharts": "#8b5cf6",
  "Mapbox GL": "#22d3ee",
  "Chart.js": "#ff6384",
  "WebGL": "#e11d48",
  "GeoJSON": "#10b981",
  "Git": "#f05032",
  "GitHub Actions": "#2088ff",
  "Docker": "#2496ed",
  "Vercel": "#94a3b8",
  "Figma": "#f24e1e",
  "Jest": "#c21325",
  "Storybook": "#ff4785",
  "VS Code": "#007acc",
};

const SKILL_ABBR: Record<string, string> = { "C++": "C++", "C#": "C#", "C": "C", "CRDTs": "CR" };

function skillAbbr(name: string): string {
  if (SKILL_ABBR[name]) return SKILL_ABBR[name];
  const words = name.replace(/[^a-zA-Z0-9 ]/g, " ").split(" ").filter(Boolean);
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
  return name.slice(0, 2).toUpperCase();
}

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
                className="shimmer-card group relative overflow-hidden rounded-2xl border border-white/[0.06] bg-gradient-to-br from-white/[0.03] to-transparent p-7 transition-all duration-500 hover:border-cyan-400/20 hover:shadow-[0_0_50px_rgba(34,211,238,0.06)] sm:p-8"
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

                <p className="relative mb-5 text-sm leading-relaxed text-slate-300">
                  {category.description}
                </p>

                {/* Skill badges */}
                <div className="relative grid grid-cols-2 gap-2">
                  {category.items.map((skill, skillIndex) => {
                    const color = SKILL_COLORS[skill] ?? "#94a3b8";
                    const abbr = skillAbbr(skill);
                    return (
                      <motion.div
                        key={skill}
                        initial={{ opacity: 0, y: 8 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true }}
                        transition={{
                          duration: 0.3,
                          delay: catIndex * 0.08 + skillIndex * 0.04,
                        }}
                        className="flex cursor-default items-center gap-2.5 rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-2 text-sm text-slate-300 transition-all duration-300 hover:border-white/[0.14] hover:bg-white/[0.05] hover:text-white"
                      >
                        <span
                          className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-[9px] font-bold leading-none"
                          style={{
                            backgroundColor: `${color}22`,
                            color,
                          }}
                        >
                          {abbr}
                        </span>
                        <span className="truncate text-xs">{skill}</span>
                      </motion.div>
                    );
                  })}
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
