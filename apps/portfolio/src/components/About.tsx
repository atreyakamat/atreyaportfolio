import { Reveal } from "@atreya/ui/Reveal";
import { SectionHeader } from "@atreya/ui/SectionHeader";
import { collabs, intro, services, work } from "@/data/portfolio";

export function About() {
  return (
    <section aria-labelledby="about-title" className="px-5 py-24 md:px-10 md:py-32">
      <div id="about" className="mx-auto max-w-7xl">
        <SectionHeader
          index="01"
          label="About"
          meta="Goa, India"
          id="about-title"
          title={
            <>
              Design, websites, content <span className="font-serif font-normal italic text-lemon-400">and</span> the
              strategy behind them.
            </>
          }
        />

        <div className="mt-14 grid gap-10 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-7">
            {intro.body.map((p, i) => (
              <Reveal key={i} delay={i * 0.08}>
                <p className="text-lg leading-relaxed text-paper/80 md:text-xl">{p}</p>
              </Reveal>
            ))}
          </div>
          <Reveal delay={0.15} className="lg:col-span-4 lg:col-start-9">
            <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-3xl border border-white/10 bg-white/10">
              {[
                { k: "Disciplines", v: String(services.length) },
                { k: "Websites", v: String(work.length) },
                { k: "Based in", v: "Goa" },
                { k: "Ongoing collabs", v: String(collabs.filter((c) => c.ongoing).length) },
              ].map((s) => (
                <div key={s.k} className="bg-navy-900 p-5">
                  <dt className="font-mono text-[10px] uppercase tracking-[0.2em] text-navy-300">{s.k}</dt>
                  <dd className="mt-2 font-display text-4xl font-extrabold tracking-tight text-paper">{s.v}</dd>
                </div>
              ))}
            </dl>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
