"use client";

import { useState, useEffect, useRef, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import { motion, AnimatePresence } from "framer-motion";
import { Menu, Search, X } from "lucide-react";
import { NAV_LINKS } from "@/lib/data";
import { useScrollSpy } from "@/hooks/useScrollSpy";

// The command menu's code loads only the first time someone opens it.
const CommandMenu = dynamic(() => import("@/components/CommandMenu"), { ssr: false });
const isMac = () => /Mac|iPhone|iPad/.test(navigator.userAgent);

export default function Navbar() {
  const [cmdOpen, setCmdOpen] = useState(false);
  const mac = useSyncExternalStore(
    () => () => {},
    isMac,
    () => true
  );
  const [scrolled, setScrolled] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const lastScrollY = useRef(0);
  const activeSection = useScrollSpy();

  useEffect(() => {
    const handleScroll = () => {
      const currentY = window.scrollY;
      setScrolled(currentY > 40);
      if (currentY > lastScrollY.current + 8 && currentY > 120) {
        setHidden(true);
      } else if (currentY < lastScrollY.current - 8) {
        setHidden(false);
      }
      lastScrollY.current = currentY;
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  // Cmd-K / Ctrl-K opens the command menu from anywhere on the page
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (mobileOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [mobileOpen]);

  const isActive = (href: string) => {
    const sectionId = href.replace("#", "");
    return activeSection === sectionId;
  };

  return (
    <>
      <motion.nav
        initial={{ y: -80 }}
        animate={{ y: hidden ? -100 : 0 }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        className={`fixed top-0 left-0 z-50 w-full transition-all duration-500 ${
          scrolled
            ? "border-b border-white/5 bg-navy-950/80 backdrop-blur-xl"
            : "bg-transparent"
        }`}
      >
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6 lg:h-20 lg:px-8">
          <a
            href="#hero"
            className="group relative font-mono text-lg font-bold tracking-tight text-white"
          >
            <span className="text-cyan-400">{"<"}</span>
            SB
            <span className="text-cyan-400">{" />"}</span>
            <span className="absolute -bottom-1 left-0 h-px w-0 bg-cyan-400 transition-all duration-300 group-hover:w-full" />
          </a>

          {/* Desktop Links */}
          <ul className="hidden items-center gap-1 md:flex">
            {NAV_LINKS.map((link) => (
              <li key={link.href}>
                <a
                  href={link.href}
                  className={`relative px-4 py-2 text-sm font-medium transition-colors duration-300 ${
                    isActive(link.href)
                      ? "text-cyan-400"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  {link.label}
                  {isActive(link.href) && (
                    <motion.span
                      layoutId="nav-underline"
                      className="absolute bottom-0 left-1/2 h-px w-6 -translate-x-1/2 bg-cyan-400"
                      transition={{ type: "spring", stiffness: 400, damping: 30 }}
                    />
                  )}
                </a>
              </li>
            ))}
            <li className="ml-3">
              <button
                type="button"
                onClick={() => setCmdOpen(true)}
                aria-label="Open the command menu"
                aria-keyshortcuts={mac ? "Meta+K" : "Control+K"}
                className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.02] py-1.5 pr-1.5 pl-3 text-xs text-slate-400 transition-colors hover:border-cyan-400/40 hover:text-white"
              >
                <Search size={13} />
                Search
                <kbd className="rounded border border-white/10 bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
                  {mac ? "⌘K" : "Ctrl K"}
                </kbd>
              </button>
            </li>
          </ul>

          {/* Mobile: command menu, then menu toggle */}
          <button
            type="button"
            onClick={() => setCmdOpen(true)}
            className="relative z-50 ml-auto mr-1 flex h-10 w-10 items-center justify-center rounded-lg text-slate-400 transition-colors hover:text-white md:hidden"
            aria-label="Open the command menu"
          >
            <Search size={19} />
          </button>
          <button
            onClick={() => setMobileOpen(!mobileOpen)}
            className="relative z-50 flex h-10 w-10 items-center justify-center rounded-lg text-slate-400 transition-colors hover:text-white md:hidden"
            aria-label="Toggle menu"
          >
            {mobileOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </motion.nav>

      {/* Mobile Menu */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="fixed inset-0 z-40 bg-navy-950/95 backdrop-blur-xl md:hidden"
          >
            <motion.ul
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 20 }}
              transition={{ duration: 0.4, delay: 0.1 }}
              className="flex h-full flex-col items-center justify-center gap-8"
            >
              {NAV_LINKS.map((link, i) => (
                <motion.li
                  key={link.href}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.15 + i * 0.05 }}
                >
                  <a
                    href={link.href}
                    onClick={() => setMobileOpen(false)}
                    className={`text-2xl font-semibold transition-colors ${
                      isActive(link.href) ? "text-cyan-400" : "text-slate-300 hover:text-white"
                    }`}
                  >
                    {link.label}
                  </a>
                </motion.li>
              ))}
            </motion.ul>
          </motion.div>
        )}
      </AnimatePresence>

      {cmdOpen && <CommandMenu onClose={() => setCmdOpen(false)} />}
    </>
  );
}
