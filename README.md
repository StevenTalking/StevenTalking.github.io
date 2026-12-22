# Steven Baran — Portfolio

[![Tests](https://github.com/StevenTalking/StevenTalking.github.io/actions/workflows/tests.yml/badge.svg?branch=main)](https://github.com/StevenTalking/StevenTalking.github.io/actions/workflows/tests.yml)
[![Speed](https://github.com/StevenTalking/StevenTalking.github.io/actions/workflows/speed.yml/badge.svg?branch=main)](https://github.com/StevenTalking/StevenTalking.github.io/actions/workflows/speed.yml)

Personal portfolio website built with Next.js, TypeScript, Tailwind CSS, and Framer Motion.

**Live at:** [steventalking.github.io](https://steventalking.github.io)

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Framework | Next.js 16 (App Router, static export) |
| Language | TypeScript |
| Styling | Tailwind CSS 4 |
| Animations | Framer Motion |
| Icons | Lucide React |
| Deployment | GitHub Pages via GitHub Actions |

## Getting Started

### Prerequisites

- Node.js 20+
- npm

### Install & Run Locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

### Production Build

```bash
npm run build
```

Static output is generated in the `out/` directory — this is what gets deployed.

### Tests

```bash
npm test                      # every algorithm on the site, checked against a reference
node scripts/speed-check.mjs  # Lighthouse phone performance on out/, median of 3 (needs a build first)
```

Tests run on every push (`.github/workflows/tests.yml`), and a failing test stops the deploy. The speed check runs on every push to `main` (`.github/workflows/speed.yml`) and flags a median phone score below 95.

---

## Deployment

Deploys automatically via GitHub Actions on every push to `main`.

### One-Time Setup

1. Go to your GitHub repo **Settings > Pages**
2. Under **Build and deployment**, set **Source** to **GitHub Actions**
3. Push to `main` — the workflow at `.github/workflows/deploy.yml` handles the rest

The workflow installs dependencies, builds the static export, and deploys the `out/` directory to GitHub Pages.

---

## Customization Guide

### Editing Content

All portfolio content lives in a single file: **`src/lib/data.ts`**

This includes:
- Navigation links
- Project entries
- Skills and categories
- Social/contact links

### Adding a New Project

Add an entry to the `PROJECTS` array in `src/lib/data.ts`:

```ts
{
  title: "Project Name",
  description: "A clear description of what it does and why it matters.",
  technologies: ["React", "TypeScript", "D3.js"],
  impact: "Measurable outcome or key achievement.",
  github: "https://github.com/StevenTalking/your-repo",
  live: "https://your-live-demo.com",   // leave empty string "" if none
}
```

### Updating Your Resume

Replace `public/resume.pdf` with your actual resume file. The download link in the navbar and hero section will serve it automatically.

### Updating Social Links

Edit the `SOCIAL_LINKS` object in `src/lib/data.ts`:

```ts
export const SOCIAL_LINKS = {
  github: "https://github.com/StevenTalking",
  linkedin: "https://linkedin.com/in/your-profile",
  email: "your@email.com",
};
```

---

## Project Structure

```
StevenTalking.github.io/
├── .github/workflows/    — GitHub Actions deploy pipeline
├── public/               — Static assets (resume, favicon, .nojekyll)
├── src/
│   ├── app/              — Next.js App Router (layout, page, globals, favicon)
│   ├── components/       — Reusable UI components
│   │   ├── Navbar.tsx        — Sticky nav with scroll spy + mobile menu
│   │   ├── Footer.tsx        — Site footer
│   │   ├── GlowCard.tsx      — Card with mouse-tracking glow effect
│   │   ├── SectionHeading.tsx — Animated section title component
│   │   ├── SmoothReveal.tsx   — Scroll-triggered reveal wrapper
│   │   └── StaggerContainer.tsx — Staggered children animation
│   ├── sections/         — Page sections
│   │   ├── Hero.tsx          — Intro with typing effect + code snippet
│   │   ├── About.tsx         — Bio, highlights, stats
│   │   ├── Projects.tsx      — Featured project cards
│   │   ├── Skills.tsx        — Skills grid by category
│   │   └── Contact.tsx       — Contact info + form
│   ├── hooks/
│   │   └── useScrollSpy.ts   — Active section detection
│   └── lib/
│       └── data.ts           — All portfolio content (single source of truth)
├── next.config.ts        — Next.js config (static export + GitHub Pages)
├── tailwind.config.ts    — Tailwind configuration
├── tsconfig.json         — TypeScript configuration
└── package.json
```

## Key Features

- Dark navy theme with cyan accent palette
- Typing effect hero with animated code snippet
- Mouse-tracking glow effect on project cards
- Scroll-triggered reveal animations on all sections
- Active section highlighting in navbar
- Responsive mobile menu with slide transitions
- Custom scrollbar styling
- Inter + JetBrains Mono font pairing
- Full SEO metadata and OpenGraph tags
- Accessible semantic HTML with ARIA labels
- Lighthouse-optimized static export
