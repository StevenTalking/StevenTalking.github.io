"use client";

import { useState, useEffect } from "react";

const SECTIONS = ["hero", "about", "projects", "lab", "hashing", "lru", "balancer", "skills", "contact"];
// all the Lab demos highlight the "Lab" nav link
const ALIAS: Record<string, string> = { hashing: "lab", lru: "lab", balancer: "lab" };

export function useScrollSpy() {
  const [activeSection, setActiveSection] = useState("hero");

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setActiveSection(ALIAS[entry.target.id] ?? entry.target.id);
          }
        });
      },
      { rootMargin: "-40% 0px -55% 0px", threshold: 0 }
    );

    SECTIONS.forEach((id) => {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    });

    return () => observer.disconnect();
  }, []);

  return activeSection;
}
