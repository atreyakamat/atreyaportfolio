import { Monogram } from "@atreya/brand/monogram";
import { ThemeToggle } from "@atreya/ui/ThemeToggle";

const links = [
  { label: "About", href: "#about" },
  { label: "Services", href: "#services" },
  { label: "Work", href: "#work" },
  { label: "Collabs", href: "#collabs" },
];

export function Header() {
  return (
    <header className="fixed inset-x-0 top-0 z-50 border-b border-white/10 bg-navy-950/75 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-3 md:px-10">
        <a href="#top" aria-label="Atreya Kamat, back to top" className="flex items-center gap-3 text-paper">
          <Monogram size={32} />
          <span className="hidden font-display text-base font-bold tracking-tight sm:inline">Atreya Kamat</span>
        </a>

        <nav aria-label="Primary" className="hidden items-center gap-7 md:flex">
          {links.map((l) => (
            <a
              key={l.href}
              href={l.href}
              className="font-mono text-[11px] uppercase tracking-[0.2em] text-navy-300 transition-colors hover:text-lemon-400"
            >
              {l.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-3">
          <ThemeToggle className="border-white/15 text-navy-300 hover:border-lemon-400 hover:text-lemon-400" />
          <a
            href="#contact"
            className="rounded-full bg-lemon-400 px-4 py-2 font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-navy-950 transition-transform hover:-translate-y-0.5"
          >
            Get in touch
          </a>
        </div>
      </div>
    </header>
  );
}
