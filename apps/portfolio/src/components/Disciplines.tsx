const items = [
  "Graphic design",
  "Branding",
  "Web design",
  "Web development",
  "Social media",
  "Digital marketing",
  "Reels",
  "Video editing",
  "Automation",
];

/** A slow ticker of disciplines between the hero and the about section. */
export function Disciplines() {
  const row = [...items, ...items];
  return (
    <div aria-label="Disciplines" className="marquee overflow-hidden border-y border-white/10 py-5">
      <ul className="marquee-track flex w-max items-center gap-10 whitespace-nowrap">
        {row.map((t, i) => (
          <li
            key={i}
            aria-hidden={i >= items.length}
            className="flex items-center gap-10 font-display text-2xl font-bold tracking-tight text-paper md:text-3xl"
          >
            {t}
            <span aria-hidden className="text-lemon-400">✦</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
