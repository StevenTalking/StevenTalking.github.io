export const SITE_URL = "https://steventalking.github.io";

export const NAV_LINKS = [
  { label: "About", href: "#about" },
  { label: "Projects", href: "#projects" },
  { label: "Lab", href: "#lab" },
  { label: "Skills", href: "#skills" },
  { label: "Contact", href: "#contact" },
];

export type Project = {
  title: string;
  description: string;
  technologies: string[];
  impact: string;
  github: string;
  live: string;
};

// Empty for now: the Projects section shows a "coming soon" card until a project is added here.
export const PROJECTS: Project[] = [];

export const SKILLS = {
  languages: {
    label: "Languages",
    items: ["C", "C++", "Java", "C#", "Swift", "Python", "TypeScript", "JavaScript"],
    description: "Fluent from bare-metal C to typed, modern web stacks.",
  },
  systems: {
    label: "Systems & Algorithms",
    items: [
      "Distributed Systems",
      "Raft Consensus",
      "CRDTs",
      "Consistent Hashing",
      "Load Balancing",
      "Rate Limiting",
      "LRU Caching",
      "Bloom Filters",
      "Graph Search",
      "Queueing Theory",
    ],
    description: "The ideas behind systems at scale, each one built and running live in the Lab.",
  },
  frontend: {
    label: "Frontend",
    items: [
      "React",
      "Next.js",
      "Tailwind CSS",
      "Framer Motion",
      "HTML5",
      "CSS3",
    ],
    description: "Building fast, accessible, and visually refined user interfaces.",
  },
  backend: {
    label: "Backend",
    items: ["Node.js", "Express", "REST APIs", "GraphQL", "PostgreSQL", "Supabase", "MongoDB"],
    description: "Designing robust server-side architectures and API layers.",
  },
  dataViz: {
    label: "Data & Visualization",
    items: ["D3.js", "Canvas 2D", "WebGL", "Recharts", "Mapbox GL", "Chart.js", "GeoJSON"],
    description: "Transforming complex datasets into clear, interactive visual narratives.",
  },
  tools: {
    label: "Tools & Workflow",
    items: ["Git", "GitHub Actions", "Docker", "Vercel", "Lighthouse", "Jest", "Storybook", "Figma"],
    description: "Leveraging modern tooling for efficient, high-quality delivery.",
  },
};

export const SOCIAL_LINKS = {
  github: "https://github.com/StevenTalking",
  instagram: "https://instagram.com/Steven_Baran",
  email: "BaranSteven74@gmail.com",
};
