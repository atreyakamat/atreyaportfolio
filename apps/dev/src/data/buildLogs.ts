/**
 * Build-log posts on atreyakamat.dev/blog that tell the story of each project:
 * what it is, what went right, what went wrong and what I learned.
 * The posts live in apps/blog/content/posts/<slug>.md; keep the slugs in sync.
 */
export interface BuildLog {
  slug: string;
  title: string;
  summary: string;
  side: "tech" | "creative";
  status: "Live" | "Pilot" | "Built" | "In progress" | "Paused" | "Idea";
}

export const buildLogs: BuildLog[] = [
  { slug: "staff-attendance-app-goa-villa-company", title: "A staff attendance app for a Goa villa company", summary: "Location-checked check-ins, daily duties and reports, built against a written scope.", side: "tech", status: "In progress" },
  { slug: "slotback-refill-last-minute-cancellations", title: "SlotBack: refilling last-minute cancellations", summary: "An open-source tool that offers a cancelled slot to the waitlist, first to claim wins.", side: "tech", status: "Pilot" },
  { slug: "creatorloop-goa-creators-marketplace", title: "CreatorLoop: a marketplace for Goa creators", summary: "Businesses, creators and AI briefs on one platform. Built fully, then the market check came.", side: "tech", status: "Built" },
  { slug: "pixi-retro-camera-app", title: "Pixi: building a retro camera app", summary: "150 film looks, an editor, carousels and a photo booth, and what a lost signing key taught me.", side: "tech", status: "In progress" },
  { slug: "gym-ecosystem-build-log", title: "Building a gym ecosystem, then pausing it", summary: "Gym billing, member app and personal fitness in one platform, and why it waits for a co-founder.", side: "tech", status: "Paused" },
  { slug: "gupit-goa-hidden-spots-app", title: "Gupit Goa: why I stopped a hidden-spots app", summary: "A crowd-aware map of Goa's quiet places, dropped before launch. Here is why.", side: "tech", status: "Paused" },
  { slug: "pe-tracker-index-valuation-alerts", title: "A PE tracker that tells me when the market is cheap", summary: "Index valuations, charts and alerts as GitHub issues, for my own investing.", side: "tech", status: "Live" },
  { slug: "cutdesk-cutting-machine-design-app-linux", title: "CutDesk: a cutting-machine design app for Linux", summary: "My own take on a Design Space-style editor, built because I work on Linux.", side: "tech", status: "In progress" },
  { slug: "koding-konkani-coding-course-in-remotion", title: "Koding Konkani: a coding course made in code", summary: "A full C course for students, every video built in Remotion with an AI narrator.", side: "creative", status: "Live" },
  { slug: "wedding-polaroid-gallery-app", title: "Polaroid galleries for weddings, as software", summary: "Guests get their photos on WhatsApp in the couple's design. A big build in a crowded market.", side: "creative", status: "Built" },
  { slug: "saltwater-studios-reel-studio-goa", title: "Saltwater Studios: starting a reel studio in Goa", summary: "Same-night reels, videographer collabs and three pivots in one month.", side: "creative", status: "Live" },
  { slug: "reels-for-a-goan-home-dining-experience", title: "Monthly reels for a Goan home-dining experience", summary: "Konkani songs, handwritten captions and invite reels for every new event.", side: "creative", status: "Live" },
  { slug: "solara-studios-website-for-2500", title: "Solara Studios: a ₹2,500 website offer", summary: "A starter website package for small Goa businesses, and why it joined Saltwater.", side: "creative", status: "Live" },
  { slug: "kagad-thermal-receipt-print-stall", title: "Kagad: a receipt-print stall for Goa pop-ups", summary: "Photos, ASCII art and custom receipts printed on the spot. The plan before the build.", side: "creative", status: "Idea" },
];

export const blogPostUrl = (slug: string) => `/blog/${slug}/`;
