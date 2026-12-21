/**
 * Content for portfolio.atreyakamat.dev, all in one place.
 *
 * Rules (same as the rest of the ecosystem):
 * - Only real work with real links. A URL that is not confirmed stays null.
 * - No metrics, clients, testimonials or results without evidence.
 * - Descriptions say what each live site is, as the site itself states it.
 */
import { CONTACT_EMAIL, WHATSAPP_NUMBER, whatsappLink } from "@atreya/ui/contact";

export const site = {
  url: "https://portfolio.atreyakamat.dev",
  name: "Atreya Kamat",
  role: "Creative Artist, Web Designer & Digital Creative",
  location: "Goa, India",
  /** Google Drive folder with the creative portfolio (designs, posters, reels). */
  driveUrl: "https://drive.google.com/drive/folders/1LL3liIpRusEoxCu2Now2kKJWyBMps9en?usp=sharing",
};

export const intro = {
  lead:
    "I help businesses and brands build their online presence with designs that stop the scroll, websites that work, and content and marketing that people remember.",
  body: [
    "I'm a Creative Artist, Web Designer and Digital Creative Professional with experience in digital marketing, brand development, graphic design, social media management and video production.",
    "I work across creative and digital disciplines: visually engaging designs, professionally developed websites, creative content, marketing strategies and practical digital solutions.",
  ],
  closing:
    "I enjoy combining creativity, technology and marketing to build meaningful digital experiences and help brands communicate more effectively.",
};

export type Service = { index: string; title: string; desc: string; tags: string[] };

export const services: Service[] = [
  {
    index: "01",
    title: "Creative & Graphic Design",
    desc: "Social media creatives, promotional posters, branding, marketing materials and digital content.",
    tags: ["Social creatives", "Posters", "Branding"],
  },
  {
    index: "02",
    title: "Web Design & Development",
    desc: "Designing and developing responsive, user-friendly websites and digital platforms.",
    tags: ["Responsive", "Landing pages", "Platforms"],
  },
  {
    index: "03",
    title: "Digital Marketing & Social Media",
    desc: "Content planning, brand positioning, social media management and promotional campaigns.",
    tags: ["Content plans", "Positioning", "Campaigns"],
  },
  {
    index: "04",
    title: "Video Production & Editing",
    desc: "Engaging promotional videos, reels and short-form content.",
    tags: ["Reels", "Promos", "Short-form"],
  },
  {
    index: "05",
    title: "Automation & Digital Solutions",
    desc: "Practical digital solutions and workflow automation for businesses.",
    tags: ["Workflows", "Automation", "Tools"],
  },
];

export type Work = {
  name: string;
  kind: string;
  desc: string;
  url: string;
  /** Screenshot in /public/work, 1200×750. null shows a typographic card. */
  image: string | null;
};

export const work: Work[] = [
  {
    name: "atreyakamat.dev",
    kind: "Personal site · product engineering",
    desc: "My developer home: websites, custom software and AI automation for businesses across Goa.",
    url: "https://atreyakamat.dev",
    image: "/work/atreyakamat-dev.webp",
  },
  {
    name: "Saltwater Studios",
    kind: "Reel studio · Goa",
    desc: "A Goa reel studio that turns weddings, birthdays and launches into reels the same night.",
    url: "https://saltwaterstudios.atreyakamat.dev",
    image: "/work/saltwater-studios.webp",
  },
  {
    name: "Solara Studios",
    kind: "Studio website · Goa",
    desc: "Website for a Goa web studio, with engraved cobalt artwork drawn in code and clear pricing.",
    url: "https://solara.atreyakamat.dev",
    image: "/work/solara-studios.webp",
  },
  {
    name: "Amthane Valley Farm",
    kind: "Hospitality · North Goa",
    desc: "A private farm retreat near Mapusa for day outings, celebrations and group stays among the palms.",
    url: "https://amthanevalley.netlify.app",
    image: "/work/amthane-valley.webp",
  },
  {
    name: "Stix N Vibes",
    kind: "Brand landing site",
    desc: "Landing site for a Goa sticker and print brand, with a physics sticker pile and a separate shop.",
    url: "https://stixnvibes.com",
    image: "/work/stixnvibes.webp",
  },
  {
    name: "Chandrama Ritual",
    kind: "Brand website",
    desc: "Brand website alongside social media content and creative development for @chandramaritual.",
    url: "https://chandramatirual.com",
    image: null,
  },
  {
    name: "Pixel N Purpose",
    kind: "Agency web platform",
    desc: "Web platform for a creative agency, designed and built end to end.",
    url: "https://pixelnpurpose.com",
    image: "/work/pixel-n-purpose.webp",
  },
  {
    name: "Panjim People Project",
    kind: "Community · Panaji",
    desc: "A living portrait of Goa's capital: people, a heritage walk, a neighbourhood map and city events.",
    url: "https://panjimpeopleproject.netlify.app",
    image: "/work/panjim-people-project.webp",
  },
  {
    name: "The Pace Project Goa",
    kind: "Run club · South Goa",
    desc: "Site for a South Goa run club: Sunday sunrise runs, Run Rave nights and a pace calculator.",
    url: "https://thepaceprojectgoa.netlify.app",
    image: "/work/pace-project-goa.webp",
  },
];

export type Collab = { handle: string; ongoing: boolean; url: string };

const ig = (handle: string) => `https://www.instagram.com/${handle}/`;

export const collabs: Collab[] = [
  { handle: "anjalistable", ongoing: true, url: ig("anjalistable") },
  { handle: "thegaming.house", ongoing: true, url: ig("thegaming.house") },
  { handle: "chandramaritual", ongoing: false, url: ig("chandramaritual") },
  { handle: "pixelnpurpose", ongoing: false, url: ig("pixelnpurpose") },
];

export const contact = {
  email: CONTACT_EMAIL,
  emailHref: `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent("Project enquiry via portfolio")}`,
  whatsappHref: WHATSAPP_NUMBER ? whatsappLink("Hi Atreya, I saw your portfolio and would like to talk about a project.") : null,
};

/** Hostname shown on a work card, e.g. "stixnvibes.com". */
export function hostOf(url: string): string {
  return new URL(url).hostname.replace(/^www\./, "");
}
