"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { Send, Github, Instagram, Mail, ArrowUpRight } from "lucide-react";
import SectionHeading from "@/components/SectionHeading";
import { SOCIAL_LINKS } from "@/lib/data";

export default function Contact() {
  const [formData, setFormData] = useState({ name: "", email: "", message: "" });
  const [focusedField, setFocusedField] = useState<string | null>(null);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  // Static site with no backend: hand the message to the visitor's own mail app.
  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const subject = `Website message from ${formData.name || "a visitor"}`;
    const body = `${formData.message}\n\n${formData.name}${formData.email ? ` <${formData.email}>` : ""}`;
    window.location.href = `mailto:${SOCIAL_LINKS.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  };

  return (
    <section id="contact" className="relative py-28 sm:py-36">
      {/* Subtle divider */}
      <div className="pointer-events-none absolute top-0 left-1/2 h-px w-3/4 -translate-x-1/2 bg-gradient-to-r from-transparent via-white/[0.04] to-transparent" />

      {/* Animated glowing orb */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <motion.div
          animate={{ scale: [1, 1.12, 1], opacity: [0.018, 0.032, 0.018] }}
          transition={{ duration: 9, repeat: Infinity, ease: "easeInOut" }}
          className="absolute -bottom-32 left-1/4 h-[640px] w-[800px] -translate-x-1/4 rounded-full bg-cyan-400 blur-[140px]"
        />
        <motion.div
          animate={{ scale: [1.1, 1, 1.1], opacity: [0.012, 0.022, 0.012] }}
          transition={{ duration: 11, repeat: Infinity, ease: "easeInOut", delay: 2.5 }}
          className="absolute right-0 top-1/4 h-[400px] w-[500px] rounded-full bg-violet-500 blur-[120px]"
        />
      </div>

      <div className="relative mx-auto max-w-6xl px-6 lg:px-8">
        <SectionHeading label="Connect" title="Get in Touch" />

        <div className="grid gap-12 lg:grid-cols-5 lg:gap-16">
          {/* Left: Info (2 cols) */}
          <motion.div
            initial={{ opacity: 0, x: -30 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, margin: "-80px" }}
            transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-6 lg:col-span-2"
          >
            <p className="text-lg leading-relaxed text-slate-300">
              I&apos;m always open to discussing new projects, creative ideas, or
              opportunities to be part of something great.
            </p>
            <p className="text-sm leading-relaxed text-slate-400">
              Whether you have a question, a project idea, or just want to say hello — I&apos;d love
              to hear from you. Let&apos;s build something together.
            </p>

            <div className="space-y-3 pt-2">
              {[
                {
                  icon: Mail,
                  label: "Email",
                  value: SOCIAL_LINKS.email,
                  href: `mailto:${SOCIAL_LINKS.email}`,
                },
                {
                  icon: Github,
                  label: "GitHub",
                  value: "StevenTalking",
                  href: SOCIAL_LINKS.github,
                },
                {
                  icon: Instagram,
                  label: "Instagram",
                  value: "Steven_Baran",
                  href: SOCIAL_LINKS.instagram,
                },
              ].map((link, i) => (
                <motion.a
                  key={link.label}
                  href={link.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  initial={{ opacity: 0, x: -20 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.5, delay: i * 0.1 }}
                  className="group flex items-center gap-4 rounded-xl border border-white/[0.06] bg-gradient-to-r from-white/[0.03] to-transparent p-5 transition-all duration-300 hover:border-cyan-400/25 hover:bg-white/[0.05] hover:shadow-[0_0_30px_rgba(34,211,238,0.08),inset_0_0_20px_rgba(34,211,238,0.02)]"
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-cyan-400/10 text-cyan-400 transition-all duration-300 group-hover:bg-cyan-400/20 group-hover:shadow-[0_0_12px_rgba(34,211,238,0.15)]">
                    <link.icon size={17} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-mono text-[10px] tracking-widest text-slate-600 uppercase">
                      {link.label}
                    </div>
                    <div className="text-sm font-medium text-slate-300 transition-colors group-hover:text-white truncate">
                      {link.value}
                    </div>
                  </div>
                  <ArrowUpRight
                    size={15}
                    className="shrink-0 text-slate-600 transition-all duration-300 group-hover:text-cyan-400 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                  />
                </motion.a>
              ))}
            </div>
          </motion.div>

          {/* Right: Form (3 cols) */}
          <motion.div
            initial={{ opacity: 0, x: 30 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, margin: "-80px" }}
            transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-3"
          >
            <form
              onSubmit={handleSubmit}
              className="space-y-5 rounded-2xl border border-white/[0.06] bg-gradient-to-br from-white/[0.03] to-transparent p-7 shadow-xl shadow-black/10 sm:p-8"
            >
              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="name"
                    className={`mb-2 block text-sm font-medium transition-colors duration-300 ${
                      focusedField === "name" ? "text-cyan-400" : "text-slate-400"
                    }`}
                  >
                    Name
                  </label>
                  <input
                    id="name"
                    name="name"
                    type="text"
                    required
                    value={formData.name}
                    onChange={handleChange}
                    onFocus={() => setFocusedField("name")}
                    onBlur={() => setFocusedField(null)}
                    placeholder="Your name"
                    className="w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-3 text-sm text-white placeholder-slate-600 outline-none transition-all duration-300 focus:border-cyan-400/40 focus:bg-white/[0.05] focus:shadow-[0_0_20px_rgba(34,211,238,0.08)]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="email"
                    className={`mb-2 block text-sm font-medium transition-colors duration-300 ${
                      focusedField === "email" ? "text-cyan-400" : "text-slate-400"
                    }`}
                  >
                    Email
                  </label>
                  <input
                    id="email"
                    name="email"
                    type="email"
                    required
                    value={formData.email}
                    onChange={handleChange}
                    onFocus={() => setFocusedField("email")}
                    onBlur={() => setFocusedField(null)}
                    placeholder="you@example.com"
                    className="w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-3 text-sm text-white placeholder-slate-600 outline-none transition-all duration-300 focus:border-cyan-400/40 focus:bg-white/[0.05] focus:shadow-[0_0_20px_rgba(34,211,238,0.08)]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="message"
                  className={`mb-2 block text-sm font-medium transition-colors duration-300 ${
                    focusedField === "message" ? "text-cyan-400" : "text-slate-400"
                  }`}
                >
                  Message
                </label>
                <textarea
                  id="message"
                  name="message"
                  rows={5}
                  required
                  value={formData.message}
                  onChange={handleChange}
                  onFocus={() => setFocusedField("message")}
                  onBlur={() => setFocusedField(null)}
                  placeholder="Tell me about your project..."
                  className="w-full resize-none rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-3 text-sm text-white placeholder-slate-600 outline-none transition-all duration-300 focus:border-cyan-400/40 focus:bg-white/[0.05] focus:shadow-[0_0_20px_rgba(34,211,238,0.08)]"
                />
              </div>

              <button
                type="submit"
                className="group relative inline-flex w-full items-center justify-center gap-2.5 overflow-hidden rounded-xl bg-gradient-to-r from-cyan-400 to-cyan-500 px-7 py-3.5 text-sm font-semibold text-navy-950 transition-all duration-300 hover:shadow-[0_0_40px_rgba(34,211,238,0.3)]"
              >
                <span className="relative z-10">Open in Email</span>
                <Send
                  size={15}
                  className="relative z-10 transition-transform duration-300 group-hover:translate-x-0.5"
                />
                <span className="absolute inset-0 -translate-x-full bg-gradient-to-r from-white/0 via-white/25 to-white/0 transition-transform duration-700 group-hover:translate-x-full" />
              </button>
            </form>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
