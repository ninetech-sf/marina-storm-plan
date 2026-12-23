// Drawn letters as [x offset, path], so the wordmark needs no font.
const LETTERS: [number, string][] = [
  [0, "M0 0H18V41H60V0H78V100H60V59H18V100H0Z"],
  [102, "M50 0A50 50 0 0 1 50 100A50 50 0 0 1 50 0ZM50 18A32 32 0 0 0 50 82A32 32 0 0 0 50 18Z"],
  [226, "M0 0H18V82H58V100H0Z"],
  [302, "M0 0H36A50 50 0 0 1 36 100H0ZM18 18V82H36A32 32 0 0 0 36 18Z"],
  [412, "M0 0H60V18H18V43H54V61H18V100H0Z"],
  [478, "M38 0H58L96 100H76.5L68.1 78H27.9L19.5 100H0ZM48 25L34.3 61H61.7Z"],
  [588, "M66 0H29.5A29.5 29.5 0 0 0 29.5 59H43.5A11.5 11.5 0 0 1 43.5 82H5V100H43.5A29.5 29.5 0 0 0 43.5 41H29.5A11.5 11.5 0 0 1 29.5 18H66Z"],
  [677, "M0 0H74V18H46V100H28V18H0Z"],
];

const ARM = "M48 120C46 60 110 18 206 24C178 36 164 48 160 60L156 72A60 60 0 0 0 60 120Z";

/** A boat safe in the eye of the hurricane. Same drawing as public/icon.svg. */
export function Mark() {
  return (
    <svg viewBox="0 0 32 32" className="size-7" aria-hidden>
      <rect width="32" height="32" rx="8" className="fill-primary" />
      <g transform="translate(.64 .64) scale(.128)" className="fill-paper">
        <path d={ARM} />
        <path d={ARM} transform="rotate(180 120 120)" />
        <path d="M120 48A72 72 0 0 1 120 192A72 72 0 0 1 120 48ZM120 70A50 50 0 0 0 120 170A50 50 0 0 0 120 70Z" fillRule="evenodd" />
        <path d="M120 82C144 102 144 127 136 153H104C96 127 96 102 120 82Z" />
      </g>
    </svg>
  );
}

export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 751 100" className={`h-3.5 w-auto fill-current ${className}`} aria-hidden>
      {LETTERS.map(([x, d]) => <path key={x} d={d} transform={`translate(${x} 0)`} fillRule="evenodd" />)}
    </svg>
  );
}
