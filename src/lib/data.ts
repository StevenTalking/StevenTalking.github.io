export const NAV_LINKS = [
  { label: "About", href: "#about" },
  { label: "Projects", href: "#projects" },
  { label: "Skills", href: "#skills" },
  { label: "Contact", href: "#contact" },
];

export const PROJECTS = [
  {
    title: "ReSpot Analytics Dashboard",
    description:
      "A comprehensive internal analytics dashboard designed for company-wide use, displaying valuable data points and trends through interactive visualizations. Features real-time data aggregation, customizable chart views, and exportable reports that empower stakeholders to make data-driven decisions.",
    technologies: ["React", "TypeScript", "D3.js", "Tailwind CSS", "REST API"],
    impact: "Streamlined reporting workflows and reduced manual data analysis time across the organization.",
    github: "https://github.com/StevenTalking/ReSpot-internal-Dashboard-",
    live: "",
  },
  {
    title: "Mapbox Interactive Explorer",
    description:
      "A high-performance geospatial visualization tool built on Mapbox GL JS, enabling users to explore and interact with complex location-based datasets. Implements custom map layers, dynamic filtering, and smooth vector tile rendering for rich spatial analytics experiences.",
    technologies: ["JavaScript", "Mapbox GL JS", "WebGL", "GeoJSON", "Node.js"],
    impact: "Delivered sub-second map interactions with datasets containing 100K+ geographic points.",
    github: "https://github.com/StevenTalking/mapbox-gl-js",
    live: "",
  },
  {
    title: "Velocity UI Component System",
    description:
      "A custom-built, accessible React component library featuring a token-based design system. Includes 30+ production-ready components with dark mode support, comprehensive keyboard navigation, and extensive documentation built to accelerate frontend development velocity.",
    technologies: ["React", "TypeScript", "Storybook", "CSS Modules", "Jest"],
    impact: "Reduced feature development time by standardizing reusable UI patterns across teams.",
    github: "",
    live: "",
  },
  {
    title: "FinTrack Performance Monitor",
    description:
      "A real-time financial performance monitoring application that visualizes portfolio metrics, market trends, and risk indicators. Built with a focus on high-frequency data updates, responsive charting, and a clean, information-dense interface designed for rapid decision-making.",
    technologies: ["Next.js", "TypeScript", "Recharts", "WebSocket", "PostgreSQL"],
    impact: "Enabled real-time monitoring of portfolio metrics with latency under 200ms.",
    github: "",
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
  linkedin: "https://linkedin.com/in/stevenbaran",
  email: "steven.baran@example.com",
};
