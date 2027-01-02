/** Wordmark drawn from straight strokes, so no font file is needed. */
const GLYPHS: Record<string, string> = {
  K: "M0 0h9v18L23 0h11L18 20l17 24H24L12 26l-3 4v14H0z",
  E: "M0 0h28v8H9v10h16v8H9v10h19v8H0z",
  R: "M0 0h20l9 7v13l-7 6 9 18H21l-8-17H9v17H0zM9 8v11h8l3-3v-5l-3-3z",
  B: "M0 0h20l8 6v11l-5 4 7 5v12l-8 6H0zM9 8v9h8l2-2v-5l-2-2zM9 25v11h9l3-3v-5l-3-3z",
  L: "M0 0h9v36h18v8H0z",
  I: "M0 0h9v44H0z",
  N: "M0 0h8l15 26V0h9v44h-8L9 18v26H0z",
};
const WIDTH: Record<string, number> = { K: 37, E: 31, R: 34, B: 33, L: 29, I: 13, N: 36 };

export default function Logo({ className }: { className?: string }) {
  const word = "KERBLINE".split("");
  const starts = word.map((_, i) => word.slice(0, i).reduce((sum, l) => sum + WIDTH[l], 0));
  const width = word.reduce((sum, l) => sum + WIDTH[l], 0);
  return (
    <svg viewBox={`-2 -2 ${width + 16} 60`} className={className} role="img" aria-label="Kerbline">
      <defs>
        <pattern id="kerb" width="26" height="8" patternUnits="userSpaceOnUse" patternTransform="skewX(-35)">
          <rect width="26" height="8" fill="#f3f1ea" />
          <rect width="13" height="8" fill="#e5322d" />
        </pattern>
      </defs>
      <g transform="skewX(-10) translate(9 0)">
        {word.map((l, i) => (
          <path key={i} d={GLYPHS[l]} transform={`translate(${starts[i]} 0)`} fill="#f3f1ea" fillRule="evenodd" />
        ))}
      </g>
      <rect x="0" y="49" width={width} height="7" fill="url(#kerb)" />
    </svg>
  );
}
