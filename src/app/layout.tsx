import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Steven Baran | Software Engineer",
  description:
    "Software engineer specializing in React, TypeScript, and data visualization. Building polished, performant interfaces that turn complex data into clear insights.",
  keywords: [
    "Steven Baran",
    "Software Engineer",
    "Frontend Developer",
    "React",
    "TypeScript",
    "Data Visualization",
    "Web Development",
    "Portfolio",
  ],
  authors: [{ name: "Steven Baran" }],
  openGraph: {
    type: "website",
    locale: "en_US",
    title: "Steven Baran | Software Engineer",
    description:
      "Software engineer specializing in React, TypeScript, and data visualization. Building polished, performant interfaces that turn complex data into clear insights.",
    siteName: "Steven Baran Portfolio",
  },
  twitter: {
    card: "summary_large_image",
    title: "Steven Baran | Software Engineer",
    description:
      "Software engineer specializing in React, TypeScript, and data visualization.",
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <head>
        <link rel="icon" href="/favicon.ico" sizes="any" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
      </head>
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
