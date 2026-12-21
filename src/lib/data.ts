export const SITE_URL = "https://steventalking.github.io";

export const NAV_LINKS = [
  { label: "About", href: "#about" },
  { label: "Projects", href: "#projects" },
  { label: "Lab", href: "#lab" },
  { label: "Skills", href: "#skills" },
  { label: "Contact", href: "#contact" },
];

export const PROJECTS = [
  {
    title: "ReSpot Scrape Health Dashboard",
    description:
      "An internal control center for ReSpot's facility-data scraping pipeline. Each daily run's attempts, successes and failures roll up into a success rate per brand, color-coded so a degraded run stands out. From there you drill into the failed facilities and open the raw scrape record as JSON, so debugging starts at the exact failing record instead of in the logs. A Mapbox and D3 map plots the facilities across the US.",
    technologies: ["React", "Vite", "Tailwind CSS", "Mapbox GL JS", "D3.js"],
    impact:
      "Built around the first question when a run degrades: which facilities failed, and what did the scraper actually get back?",
    github: "https://github.com/StevenTalking/ReSpot-internal-Dashboard-",
    live: "",
  },
];

export const SKILLS = {
  frontend: {
    label: "Frontend",
    items: [
      "React",
      "Next.js",
      "TypeScript",
      "JavaScript",
      "Tailwind CSS",
      "Framer Motion",
      "HTML5",
      "CSS3",
    ],
    description: "Building fast, accessible, and visually refined user interfaces.",
  },
  backend: {
    label: "Backend",
    items: ["Node.js", "Express", "Python", "REST APIs", "GraphQL", "PostgreSQL", "MongoDB"],
    description: "Designing robust server-side architectures and API layers.",
  },
  dataViz: {
    label: "Data & Visualization",
    items: ["D3.js", "Recharts", "Mapbox GL", "Chart.js", "WebGL", "GeoJSON"],
    description: "Transforming complex datasets into clear, interactive visual narratives.",
  },
  tools: {
    label: "Tools & Workflow",
    items: ["Git", "GitHub Actions", "Docker", "Vercel", "Figma", "Jest", "Storybook", "VS Code"],
    description: "Leveraging modern tooling for efficient, high-quality delivery.",
  },
};

export const SOCIAL_LINKS = {
  github: "https://github.com/StevenTalking",
  instagram: "https://instagram.com/Steven_Baran",
  email: "BaranSteven74@gmail.com",
};
