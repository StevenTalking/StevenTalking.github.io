"use client";

import { MotionConfig } from "framer-motion";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import Hero from "@/sections/Hero";
import About from "@/sections/About";
import Projects from "@/sections/Projects";
import Lab from "@/sections/Lab";
import HashRingLab from "@/sections/HashRingLab";
import LruLab from "@/sections/LruLab";
import LoadBalancerLab from "@/sections/LoadBalancerLab";
import Skills from "@/sections/Skills";
import Contact from "@/sections/Contact";

export default function Home() {
  return (
    // Honors the visitor's "reduce motion" setting across every Framer animation.
    <MotionConfig reducedMotion="user">
      <Navbar />
      <main>
        <Hero />
        <About />
        <Projects />
        <Lab />
        <HashRingLab />
        <LruLab />
        <LoadBalancerLab />
        <Skills />
        <Contact />
      </main>
      <Footer />
    </MotionConfig>
  );
}
