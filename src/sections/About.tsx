"use client";

import { useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { Code2, BarChart3, Zap, Layers } from "lucide-react";
import SectionHeading from "@/components/SectionHeading";

function AnimatedCounter({ value, label }: { value: string; label: string }) {
  const numeric = parseInt(value.replace(/\D/g, ""), 10);
  const suffix = value.replace(/\d/g, "");
  const ref = useRef<HTMLDivElement>(null);
  const numberRef = useRef<HTMLDivElement>(null);

  // The real value is rendered into the static HTML, so crawlers and no-JS
  // visitors see "14+", never "0+". The count-up only runs when the row starts
  // below the fold, and it writes to the DOM directly instead of re-rendering.
  useEffect(() => {
    const el = ref.current;
    const numberEl = numberRef.current;
    if (!el || !numberEl) return;
    if (el.getBoundingClientRect().top < window.innerHeight) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    numberEl.textContent = `0${suffix}`;
    let rafId = 0;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        const duration = 1600;
        let start: number | null = null;
        const tick = (now: number) => {
          if (start === null) start = now;
          const t = Math.min((now - start) / duration, 1);
          const eased = 1 - Math.pow(1 - t, 3);
          numberEl.textContent = `${Math.round(eased * numeric)}${suffix}`;
          if (t < 1) rafId = requestAnimationFrame(tick);
        };
        rafId = requestAnimationFrame(tick);
      },
      { threshold: 0.6 }
    );
    observer.observe(el);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(rafId);
      numberEl.textContent = `${numeric}${suffix}`;
    };
  }, [numeric, suffix]);

  return (
    <div ref={ref} role="group" aria-label={`${value} ${label}`}>
      <div
        aria-hidden="true"
        ref={numberRef}
        className="bg-gradient-to-r from-cyan-400 to-cyan-300 bg-clip-text text-3xl font-extrabold text-transparent tabular-nums"
      >
        {numeric}
        {suffix}
      </div>
      <div aria-hidden="true" className="mt-1 font-mono text-[10px] tracking-widest text-slate-500 uppercase">
        {label}
      </div>
    </div>
  );
}

const HIGHLIGHTS = [
  {
    icon: Code2,
    title: "Frontend Craft",
    description:
      "Building with React and TypeScript, focusing on component architecture that scales gracefully and stays maintainable.",
  },
  {
    icon: BarChart3,
    title: "Data Visualization",
    description:
      "Translating complex datasets into intuitive, interactive dashboards that empower better decision-making.",
  },
  {
    icon: Zap,
    title: "Performance First",
    description:
      "Optimizing render cycles, bundle sizes, and perceived performance to deliver seamless user experiences.",
  },
  {
    icon: Layers,
    title: "Full-Stack Capable",
    description:
      "Comfortable across the stack — from API design and database modeling to deployment pipelines and CI/CD.",
  },
];

export default function About() {
  return (
    <section id="about" className="relative py-28 sm:py-36">
      {/* Subtle divider line */}
      <div className="pointer-events-none absolute top-0 left-1/2 h-px w-3/4 -translate-x-1/2 bg-gradient-to-r from-transparent via-white/[0.04] to-transparent" />

      <div className="mx-auto max-w-6xl px-6 lg:px-8">
        <SectionHeading label="About" title="Who I Am" />

        <div className="grid gap-16 lg:grid-cols-5">
          {/* Text column — wider */}
          <motion.div
            initial={{ x: -30 }}
            whileInView={{ x: 0 }}
            viewport={{ once: true, margin: "-80px" }}
            transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-6 lg:col-span-3"
          >
            <p className="text-lg leading-relaxed text-slate-300">
              I&apos;m a Full Stack Software Engineer specializing in algorithmic design and system architecture. I thrive at the intersection of code and data.
              My work is driven by the belief that even the most complex information can
              be made accessible through thoughtful, well-crafted technology.{" "}
              When I&apos;m away from my mechanical keyboard and gaming mouse, you can find me at a
              brewery or screaming at the Los Angeles Angels Major League Baseball team (sometimes
              both simultaneously).
            </p>
            <p className="text-base leading-relaxed text-slate-300">
              With a strong foundation in{" "}
              <span className="font-medium text-cyan-400">Machine Learning</span>,{" "}
              <span className="font-medium text-cyan-400">Scalability</span>, and modern
              software architecture, I focus on building applications that are as
              performant under the hood as they are polished on the surface. I&apos;m
              particularly drawn to analytics and data-heavy interfaces
              where clarity and speed are non-negotiable.
            </p>
            <p className="text-base leading-relaxed text-slate-300">
              I believe great software is built with empathy — for the user navigating
              the interface, for the developer reading the code next, and for the
              business goals that guide the product forward.
            </p>

            {/* Stats row */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6, delay: 0.3 }}
              className="flex gap-10 pt-6"
            >
              {[
                { value: "14+", label: "Years Building" },
              ].map((stat) => (
                <AnimatedCounter key={stat.label} value={stat.value} label={stat.label} />
              ))}
            </motion.div>
          </motion.div>

          {/* Highlight cards — narrower column */}
          <div className="grid gap-4 sm:grid-cols-2 lg:col-span-2 lg:grid-cols-1">
            {HIGHLIGHTS.map((item, i) => (
              <motion.div
                key={item.title}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-60px" }}
                transition={{
                  duration: 0.5,
                  delay: i * 0.1,
                  ease: [0.22, 1, 0.36, 1],
                }}
                className="group rounded-xl border border-white/[0.06] bg-gradient-to-br from-white/[0.03] to-transparent p-5 transition-all duration-500 hover:border-cyan-400/30 hover:bg-white/[0.05] hover:shadow-[0_0_40px_rgba(34,211,238,0.08),inset_0_0_24px_rgba(34,211,238,0.03)]"
              >
                <div className="mb-3 flex items-center gap-3">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-cyan-400/10 text-cyan-400 transition-all duration-300 group-hover:bg-cyan-400/20 group-hover:shadow-[0_0_12px_rgba(34,211,238,0.15)]">
                    <item.icon size={16} />
                  </div>
                  <h3 className="text-sm font-semibold text-white">{item.title}</h3>
                </div>
                <p className="text-xs leading-relaxed text-slate-300 pl-11">
                  {item.description}
                </p>
              </motion.div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
