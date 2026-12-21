import type { Metadata, Viewport } from "next";
import "./globals.css";
import { body, display, mono, serif } from "./fonts";
import { THEME_SCRIPT } from "@atreya/ui/theme";
import { Analytics } from "@atreya/ui/Analytics";
import { Providers } from "@atreya/ui/Providers";
import { ScrollProgress } from "@atreya/ui/ScrollProgress";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { site } from "@/data/portfolio";

const title = "Atreya Kamat — Creative Artist, Web Designer & Digital Creative in Goa";
const description =
  "Portfolio of Atreya Kamat: graphic design, websites, digital marketing, social media, video production and automation for businesses and brands. Based in Goa, India.";

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: { default: title, template: "%s · Atreya Kamat" },
  description,
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    url: site.url,
    siteName: "Atreya Kamat · Portfolio",
    title,
    description,
    locale: "en_IN",
    images: [{ url: "/og/home.png", width: 1200, height: 630, alt: "Atreya Kamat portfolio: design, websites, marketing and video" }],
  },
  twitter: { card: "summary_large_image", title, description, images: ["/og/home.png"] },
  keywords: [
    "Atreya Kamat",
    "web designer Goa",
    "graphic designer Goa",
    "social media manager Goa",
    "video editor Goa",
    "digital marketing Goa",
    "creative portfolio",
  ],
  authors: [{ name: "Atreya Kamat", url: "https://atreyakamat.dev" }],
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f5f1e8" },
    { media: "(prefers-color-scheme: dark)", color: "#070b1f" },
  ],
};

/** Person schema so search engines connect this page to the other atreyakamat.dev sites. */
const jsonLd = {
  "@context": "https://schema.org",
  "@type": "Person",
  name: "Atreya Kamat",
  url: site.url,
  jobTitle: "Creative Artist, Web Designer & Digital Creative Professional",
  address: { "@type": "PostalAddress", addressRegion: "Goa", addressCountry: "IN" },
  sameAs: ["https://atreyakamat.dev", "https://create.atreyakamat.dev"],
  knowsAbout: ["Graphic design", "Web design", "Web development", "Digital marketing", "Social media management", "Video production", "Workflow automation"],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" className={`${display.variable} ${serif.variable} ${mono.variable} ${body.variable}`} data-theme="dark" suppressHydrationWarning>
      <head>
        {/* Applies the saved or system theme before first paint: no flash. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      </head>
      <body>
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-full focus:bg-lemon-400 focus:px-4 focus:py-2 focus:font-mono focus:text-xs focus:text-navy-950"
        >
          Skip to main content
        </a>
        <Providers>
          <ScrollProgress className="bg-lemon-400" />
          <Header />
          <main id="main">{children}</main>
          <Footer />
        </Providers>
        <Analytics token={process.env.NEXT_PUBLIC_CF_BEACON_TOKEN} />
      </body>
    </html>
  );
}
