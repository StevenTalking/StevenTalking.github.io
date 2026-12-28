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
