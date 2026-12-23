import Link from "next/link";
import type { ReactNode } from "react";
import { blogPostUrl, type BuildLog } from "@/data/buildLogs";

/** Shared page shell for the two shareable portfolio pages (/tech/ and /creative/). */
export function WorkHero({
  kicker,
  title,
  lead,
  switchHref,
  switchLabel,
}: {
  kicker: string;
  title: ReactNode;
  lead: string;
  switchHref: string;
  switchLabel: string;
}) {
  return (
    <header className="mx-auto max-w-[96rem]">
      <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-lemon-400">{kicker}</p>
      <h1 className="mt-5 max-w-5xl font-display text-5xl font-extrabold leading-[0.95] tracking-[-0.035em] text-paper md:text-7xl">
        {title}
      </h1>
      <p className="mt-6 max-w-2xl text-lg leading-relaxed text-navy-300">{lead}</p>
      <div className="mt-8 flex flex-wrap gap-3">
        <Link
          href="/#contact"
          className="rounded-full bg-lemon-400 px-6 py-3.5 font-mono text-xs font-semibold uppercase tracking-[0.18em] text-navy-950 hover:bg-lemon-300"
        >
          Start a project
        </Link>
        <Link
          href={switchHref}
          className="rounded-full border border-white/25 px-6 py-3.5 font-mono text-xs uppercase tracking-[0.18em] text-paper hover:border-lemon-400 hover:text-lemon-400"
        >
          {switchLabel}
        </Link>
      </div>
    </header>
  );
}

export function WorkSection({ id, label, title, children }: { id: string; label: string; title: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="mx-auto mt-24 max-w-[96rem] scroll-mt-28">
      <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-navy-300">{label}</p>
      <h2 id={`${id}-title`} className="mt-3 font-display text-3xl font-bold tracking-tight text-paper md:text-5xl">
        {title}
      </h2>
      <div className="mt-10">{children}</div>
    </section>
  );
}

/** One row per item: name, one line, a tag and an arrow. Internal or external links. */
export function WorkList({
  items,
}: {
  items: { key: string; name: string; desc: string; tag: string; href: string | null; external?: boolean }[];
}) {
  return (
    <ul className="border-t border-white/10">
      {items.map((it) => {
        const body = (
          <>
            <span className="font-display text-2xl font-bold tracking-tight text-paper group-hover:text-navy-950 md:text-3xl">{it.name}</span>
            <span className="text-navy-300 group-hover:text-navy-800">{it.desc}</span>
            <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-lemon-400 group-hover:text-navy-950">{it.tag}</span>
            <span aria-hidden className="hidden text-2xl md:block">
              {it.href ? "→" : ""}
            </span>
          </>
        );
        const cls =
          "group grid items-baseline gap-2 px-2 py-6 transition-colors md:grid-cols-[1.3fr_1.5fr_10rem_2rem] md:gap-8";
        return (
          <li key={it.key} className="border-b border-white/10">
            {it.href ? (
              it.external ? (
                <a href={it.href} target="_blank" rel="noopener noreferrer" className={`${cls} hover:bg-lemon-400 hover:text-navy-950`}>
                  {body}
                </a>
              ) : (
                <a href={it.href} className={`${cls} hover:bg-lemon-400 hover:text-navy-950`}>
                  {body}
                </a>
              )
            ) : (
              <div className={cls}>{body}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export const logItems = (logs: BuildLog[]) =>
  logs.map((l) => ({ key: l.slug, name: l.title, desc: l.summary, tag: l.status, href: blogPostUrl(l.slug) }));
