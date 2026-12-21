import { Magnetic } from "@atreya/ui/Magnetic";
import { Reveal } from "@atreya/ui/Reveal";
import { site } from "@/data/portfolio";

/** The creative portfolio (designs, posters, branding, reels) lives in Google Drive. */
export function DriveBand() {
  return (
    <section aria-labelledby="drive-title" className="px-5 md:px-10">
      <Reveal className="mx-auto max-w-7xl">
        <div className="relative overflow-hidden rounded-[2rem] bg-lemon-400 px-7 py-14 text-navy-950 md:px-14 md:py-20">
          <div
            aria-hidden
            className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full border-[3rem] border-navy-950/10"
          />
          <div className="relative grid gap-10 lg:grid-cols-12 lg:items-end">
            <div className="lg:col-span-8">
              <p className="font-mono text-[11px] font-bold uppercase tracking-[0.22em]">§04 · Creative portfolio</p>
              <h2 id="drive-title" className="mt-6 font-display text-5xl font-extrabold leading-[0.92] tracking-[-0.035em] md:text-7xl">
                Posters, brand work, social creatives <span className="font-serif font-normal italic">&amp; reels.</span>
              </h2>
              <p className="mt-6 max-w-xl text-lg leading-relaxed text-navy-800">
                My design and video work is collected in one folder, so you can browse it at full quality.
              </p>
            </div>
            <div className="lg:col-span-4 lg:flex lg:justify-end">
              <Magnetic>
                <a
                  href={site.driveUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-3 rounded-full bg-[#070b1f] px-7 py-5 font-mono text-xs font-bold uppercase tracking-[0.16em] text-[#f4ff5c] transition-transform hover:-translate-y-0.5"
                >
                  Open the folder <span aria-hidden>↗</span>
                  <span className="sr-only">(Google Drive, opens in a new tab)</span>
                </a>
              </Magnetic>
            </div>
          </div>
        </div>
      </Reveal>
    </section>
  );
}
