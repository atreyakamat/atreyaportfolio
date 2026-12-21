import { Monogram } from "@atreya/brand/monogram";

const elsewhere = [
  { label: "atreyakamat.dev", href: "https://atreyakamat.dev" },
  { label: "Saltwater Studios", href: "https://saltwaterstudios.atreyakamat.dev" },
  { label: "Stix N Vibes", href: "https://stixnvibes.com" },
];

export function Footer() {
  return (
    <footer className="border-t border-white/10 px-5 py-10 md:px-10">
      <div className="mx-auto flex max-w-7xl flex-col gap-8 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-3 text-paper">
          <Monogram size={28} />
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-navy-300">
            Atreya Kamat · Goa, India · © {new Date().getFullYear()}
          </p>
        </div>
        <ul className="flex flex-wrap gap-x-6 gap-y-2">
          {elsewhere.map((l) => (
            <li key={l.href}>
              <a
                href={l.href}
                target="_blank"
                rel="noopener noreferrer"
                className="font-mono text-[11px] uppercase tracking-[0.18em] text-navy-300 transition-colors hover:text-lemon-400"
              >
                {l.label} <span aria-hidden>↗</span>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </footer>
  );
}
