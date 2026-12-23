import type { Metadata, Viewport } from "next";
import "./globals.css";
import { SITE_URL, SOCIAL_LINKS } from "@/lib/data";
import { reloadGuardScript } from "@/lib/reloadGuard";

const TITLE = "Steven Baran | Software Engineer";
const DESCRIPTION =
  "Full-stack software engineer focused on system design and algorithmic infrastructure. Try interactive demos of rate limiting, caching and consistent hashing.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: TITLE,
  description: DESCRIPTION,
  keywords: [
    "Steven Baran",
    "Software Engineer",
    "System Design",
    "Algorithms",
    "Rate Limiter",
    "Distributed Systems",
    "Full Stack",
    "TypeScript",
  ],
  authors: [{ name: "Steven Baran", url: SITE_URL }],
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    locale: "en_US",
    url: "/",
    title: TITLE,
    description: DESCRIPTION,
    siteName: "Steven Baran",
    images: [
      {
        url: "/og.png",
        width: 1200,
        height: 630,
        alt: "Steven Baran, software engineer: system design and algorithmic infrastructure",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
    images: ["/og.png"],
  },
  robots: {
    index: true,
    follow: true,
  },
};

export const viewport: Viewport = {
  themeColor: "#050a18",
  colorScheme: "dark",
};

const personJsonLd = {
  "@context": "https://schema.org",
  "@type": "Person",
  name: "Steven Baran",
  url: SITE_URL,
  jobTitle: "Software Engineer",
  sameAs: [SOCIAL_LINKS.github],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <head>
        {/* first in the page: reload once if the site's code fails to load mid-update */}
        <script dangerouslySetInnerHTML={{ __html: reloadGuardScript }} />
        <link rel="icon" href="/favicon.ico" sizes="any" />
        <link
          rel="preload"
          href="/fonts/inter-latin-var.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(personJsonLd) }}
        />
      </head>
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
