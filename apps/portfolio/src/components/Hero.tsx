import { Magnetic } from "@atreya/ui/Magnetic";
import { intro, site, work } from "@/data/portfolio";

const first = "Atreya".split("");
const last = "Kamat".split("");

/**
 * Hero. Entrance runs in CSS (rise-in / letter-up from the brand tokens),
 * so the headline paints before JavaScript loads.
 */
export function Hero() {
  return (
    <section id="top" aria-labelledby="hero-title" className="hero-glow relative overflow-hidden px-5 pb-16 pt-32 md:px-10 md:pb-24 md:pt-40">
      <div className="mx-auto max-w-7xl">
        <p className="rise-in flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] uppercase tracking-[0.22em] text-navy-300">
          <span className="inline-flex items-center gap-2 text-lemon-400">
            <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-lemon-400" />
            Open to projects
          </span>
          <span aria-hidden>·</span>
          <span>{site.location}</span>
        </p>

        <h1 id="hero-title" className="mt-8 font-display font-extrabold leading-[0.86] tracking-[-0.045em] text-paper">
          <span className="sr-only">
            {site.name}, {site.role}
          </span>
          <span aria-hidden className="block overflow-hidden text-[19vw] md:text-[11rem] lg:text-[13rem]">
            {first.map((c, i) => (
              <span key={i} className="letter-up" style={{ ["--d" as string]: `${0.05 + i * 0.04}s` }}>
                {c}
              </span>
            ))}
          </span>
          <span aria-hidden className="block overflow-hidden text-[19vw] text-lemon-400 md:text-[11rem] lg:text-[13rem]">
            {last.map((c, i) => (
              <span key={i} className="letter-up" style={{ ["--d" as string]: `${0.3 + i * 0.04}s` }}>
                {c}
              </span>
            ))}
          </span>
        </h1>

        <div className="mt-10 grid gap-10 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-7">
            <p className="rise-in font-serif text-3xl leading-[1.1] text-paper md:text-5xl" style={{ ["--d" as string]: "0.55s" }}>
              Creative artist, web designer <em className="text-lemon-400">&amp; digital creative.</em>
            </p>
            <p className="rise-in mt-6 max-w-xl text-lg leading-relaxed text-navy-300" style={{ ["--d" as string]: "0.7s" }}>
              {intro.lead}
            </p>
          </div>

          <div className="rise-in flex flex-wrap gap-3 lg:col-span-5 lg:justify-end" style={{ ["--d" as string]: "0.85s" }}>
            <Magnetic>
              <a
                href="#work"
                className="inline-flex items-center gap-3 rounded-full bg-lemon-400 px-6 py-4 font-mono text-xs font-bold uppercase tracking-[0.16em] text-navy-950 transition-transform hover:-translate-y-0.5"
              >
                See {work.length} websites <span aria-hidden>↓</span>
              </a>
            </Magnetic>
            <Magnetic>
              <a
                href={site.driveUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-3 rounded-full border border-white/20 px-6 py-4 font-mono text-xs font-bold uppercase tracking-[0.16em] text-paper transition-colors hover:border-lemon-400 hover:text-lemon-400"
              >
                Creative portfolio <span aria-hidden>↗</span>
                <span className="sr-only">(opens Google Drive in a new tab)</span>
              </a>
            </Magnetic>
          </div>
        </div>
      </div>
    </section>
  );
}
