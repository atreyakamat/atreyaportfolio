import { Reveal } from "@atreya/ui/Reveal";
import { SectionHeader } from "@atreya/ui/SectionHeader";
import { collabs } from "@/data/portfolio";

function InstagramGlyph() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.6">
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function Collaborations() {
  return (
    <section aria-labelledby="collabs-title" className="px-5 py-24 md:px-10 md:py-32">
      <div id="collabs" className="mx-auto max-w-7xl">
        <SectionHeader
          index="05"
          label="Collaborations"
          meta="Social media & creative"
          id="collabs-title"
          title={
            <>
              Brands I create <span className="font-serif font-normal italic text-lemon-400">with.</span>
            </>
          }
          intro="Social media content, creative development, branding and digital promotions."
        />

        <ul className="mt-16 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {collabs.map((c, i) => (
            <li key={c.handle}>
              <Reveal delay={i * 0.07} className="h-full">
                <a
                  href={c.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex h-full flex-col justify-between gap-12 rounded-3xl border border-white/10 bg-navy-900 p-6 transition-[border-color,transform] duration-300 hover:-translate-y-1 hover:border-lemon-400/60"
                >
                  <div className="flex items-start justify-between">
                    <span className="text-navy-300 transition-colors group-hover:text-lemon-400">
                      <InstagramGlyph />
                    </span>
                    {c.ongoing ? (
                      <span className="inline-flex items-center gap-2 rounded-full bg-lemon-400 px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-navy-950">
                        <span aria-hidden className="h-1.5 w-1.5 animate-pulse rounded-full bg-navy-950" />
                        Ongoing
                      </span>
                    ) : (
                      <span className="rounded-full border border-white/15 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.16em] text-navy-300">
                        Collaboration
                      </span>
                    )}
                  </div>
                  <div>
                    <p className="break-all font-display text-2xl font-bold tracking-tight text-paper">@{c.handle}</p>
                    <p className="mt-2 font-mono text-[11px] uppercase tracking-[0.18em] text-navy-300">
                      View on Instagram <span aria-hidden>↗</span>
                      <span className="sr-only">(opens in a new tab)</span>
                    </p>
                  </div>
                </a>
              </Reveal>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
