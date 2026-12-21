import Image from "next/image";
import { Reveal } from "@atreya/ui/Reveal";
import { SectionHeader } from "@atreya/ui/SectionHeader";
import { hostOf, work, type Work } from "@/data/portfolio";

function WorkCard({ item, index }: { item: Work; index: number }) {
  const host = hostOf(item.url);
  return (
    <a
      href={item.url}
      target="_blank"
      rel="noopener noreferrer"
      className="group flex h-full flex-col overflow-hidden rounded-3xl border border-white/10 bg-navy-900 shadow-card transition-[border-color,transform] duration-300 hover:-translate-y-1 hover:border-lemon-400/60"
    >
      {/* Browser frame */}
      <div className="flex items-center gap-2 border-b border-white/10 px-4 py-3">
        <span aria-hidden className="flex gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-white/10" />
          <span className="h-2.5 w-2.5 rounded-full bg-white/10" />
          <span className="h-2.5 w-2.5 rounded-full bg-white/10" />
        </span>
        <span className="ml-2 truncate rounded-full bg-white/5 px-3 py-1 font-mono text-[11px] text-navy-300">{host}</span>
      </div>

      <div className="relative aspect-[16/10] overflow-hidden bg-navy-800">
        {item.image ? (
          <Image
            src={item.image}
            alt={`${item.name} website, home screen`}
            width={1200}
            height={750}
            sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
            loading={index < 3 ? "eager" : "lazy"}
            className="h-full w-full object-cover object-top transition-transform duration-700 ease-out group-hover:scale-[1.03]"
          />
        ) : (
          <div aria-hidden className="flex h-full w-full flex-col justify-end bg-[radial-gradient(circle_at_70%_20%,rgba(244,255,92,0.18),transparent_55%)] p-6">
            <span className="font-serif text-5xl italic leading-none text-paper md:text-6xl">{item.name}</span>
            <span className="mt-3 font-mono text-[11px] uppercase tracking-[0.2em] text-lemon-400">{host}</span>
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col p-6">
        <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-navy-300">
          <span className="text-lemon-400">W/{String(index + 1).padStart(2, "0")}</span> · {item.kind}
        </p>
        <h3 className="mt-3 font-display text-2xl font-bold tracking-tight text-paper">{item.name}</h3>
        <p className="mt-2 leading-relaxed text-navy-300">{item.desc}</p>
        <span className="mt-auto inline-flex items-center gap-2 pt-6 font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-paper transition-colors group-hover:text-lemon-400">
          Visit site
          <span aria-hidden className="transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5">↗</span>
          <span className="sr-only">(opens {host} in a new tab)</span>
        </span>
      </div>
    </a>
  );
}

export function SelectedWork() {
  return (
    <section aria-labelledby="work-title" className="px-5 py-24 md:px-10 md:py-32">
      <div id="work" className="mx-auto max-w-7xl">
        <SectionHeader
          index="03"
          label="Selected work"
          meta={`${work.length} live websites`}
          id="work-title"
          title={
            <>
              Websites &amp; digital <span className="font-serif font-normal italic text-lemon-400">projects.</span>
            </>
          }
          intro="Every one is live. Open any card to see the real thing."
        />

        <ul className="mt-16 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {work.map((item, i) => (
            <li key={item.url}>
              <Reveal delay={(i % 3) * 0.07} className="h-full">
                <WorkCard item={item} index={i} />
              </Reveal>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
