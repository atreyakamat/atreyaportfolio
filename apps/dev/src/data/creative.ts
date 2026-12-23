/**
 * The creative side of the portfolio, at atreyakamat.dev/creative/.
 * Only real work with real links. Client results stay null until Atreya adds
 * the real numbers (and the client is happy to be named).
 */
export interface CreativeItem {
  name: string;
  kind: string;
  desc: string;
  url: string | null;
}

export const creativeIntro =
  "Reels, social media, brand and web design for Goa businesses and creators. Client work runs through Saltwater Studios.";

/** The Google Drive folder with designs, posters and reels. */
export const creativeDriveUrl = "https://drive.google.com/drive/folders/1LL3liIpRusEoxCu2Now2kKJWyBMps9en?usp=sharing";

export const creativeServices = [
  { title: "Reels and short video", desc: "Planned, shot and edited vertical reels for brands, events and creators." },
  { title: "Social media and content plans", desc: "Content calendars, captions and posting for stays, cafés and brands." },
  { title: "Brand and graphic design", desc: "Social creatives, posters, branding and marketing material." },
  { title: "Websites for small businesses", desc: "Fast starter sites with WhatsApp enquiries and a Google profile." },
] as const;

export const creativeWork: CreativeItem[] = [
  {
    name: "Monthly reels for a Goan home-dining experience",
    kind: "Reels · ongoing client",
    desc: "Guest lunches, recipes, Konkani-song reels with handwritten captions, and invite reels for each new event.",
    url: null,
  },
  {
    name: "Saltwater Studios",
    kind: "My creative studio · Goa",
    desc: "Reels, social media and starter websites for Goa businesses, reel editing for videographers, same-night wedding reels.",
    url: "https://saltwater.atreyakamat.dev",
  },
  {
    name: "atreya.mp4",
    kind: "Tech content creator",
    desc: "Short tech reels on PC fixes, free tools, Linux and AI, plus brand collaborations.",
    url: "https://create.atreyakamat.dev",
  },
  {
    name: "Stix N Vibes",
    kind: "Own sticker and print brand",
    desc: "Sticker packs, posters and pop-up stalls in Goa, with a landing site and a separate shop.",
    url: "https://stixnvibes.com",
  },
  {
    name: "Koding Konkani",
    kind: "YouTube coding course",
    desc: "A full C course for students, every episode animated in Remotion.",
    url: "https://www.instagram.com/kodingkonkani/",
  },
  {
    name: "Chandrama Ritual",
    kind: "Brand website and social content",
    desc: "Brand website alongside social media content and creative development.",
    url: "https://chandramatirual.com",
  },
  {
    name: "Panjim People Project",
    kind: "Community site · Panaji",
    desc: "A living portrait of Goa's capital: people, a heritage walk, a neighbourhood map and city events.",
    url: "https://panjimpeopleproject.netlify.app",
  },
  {
    name: "The Pace Project Goa",
    kind: "Run club site · South Goa",
    desc: "Sunday sunrise runs, Run Rave nights and a pace calculator.",
    url: "https://thepaceprojectgoa.netlify.app",
  },
  {
    name: "Amthane Valley Farm",
    kind: "Hospitality site · North Goa",
    desc: "A private farm retreat near Mapusa for day outings, celebrations and group stays.",
    url: "https://amthanevalley.netlify.app",
  },
];

/**
 * Results for the home-dining reels. Fill in real numbers from Instagram
 * Insights (views, followers gained, bookings), then they show on the page.
 */
export const homeDiningResults: { label: string; value: string }[] | null = null;

export const collaborations = [
  { handle: "thegaming.house", ongoing: true },
  { handle: "chandramaritual", ongoing: false },
  { handle: "pixelnpurpose", ongoing: false },
] as const;
