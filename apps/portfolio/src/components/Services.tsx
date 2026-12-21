import { Reveal } from "@atreya/ui/Reveal";
import { SectionHeader } from "@atreya/ui/SectionHeader";
import { SpotlightCard } from "@atreya/ui/Spotlight";
import { services } from "@/data/portfolio";

export function Services() {
  return (
    <section aria-labelledby="services-title" className="border-t border-white/10 bg-navy-900/40 px-5 py-24 md:px-10 md:py-32">
      <div id="services" className="mx-auto max-w-7xl">
        <SectionHeader
          index="02"
          label="What I do"
          meta={`${services.length} disciplines`}
          id="services-title"
          title={
            <>
              One person, <span className="font-serif font-normal italic text-lemon-400">five</span> crafts.
            </>
          }
          intro="Pick one, or bring me the whole brief: the look, the website, the content and the system that runs it."
        />

        <ul className="mt-16 grid gap-4 md:grid-cols-2 lg:grid-cols-6">
          {services.map((s, i) => (
            <li key={s.index} className={i < 2 ? "lg:col-span-3" : "lg:col-span-2"}>
              <Reveal delay={(i % 3) * 0.08} className="h-full">
                <SpotlightCard className="h-full">
                  <article className="flex h-full flex-col p-7 md:p-8">
                    <div className="flex items-center justify-between font-mono text-[11px] uppercase tracking-[0.2em]">
                      <span className="text-lemon-400">S/{s.index}</span>
                      <span aria-hidden className="text-navy-300">↘</span>
                    </div>
                    <h3 className="mt-10 font-display text-2xl font-bold leading-tight tracking-tight text-paper md:text-3xl">{s.title}</h3>
                    <p className="mt-3 leading-relaxed text-navy-300">{s.desc}</p>
                    <ul className="mt-auto flex flex-wrap gap-2 pt-8" aria-label={`${s.title} includes`}>
                      {s.tags.map((t) => (
                        <li key={t} className="rounded-full border border-white/15 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-navy-300">
                          {t}
                        </li>
                      ))}
                    </ul>
                  </article>
                </SpotlightCard>
              </Reveal>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
