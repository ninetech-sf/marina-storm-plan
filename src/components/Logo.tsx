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

export function Mark() {
  return (
    <svg viewBox="0 0 32 32" className="size-7" aria-hidden>
      <rect width="32" height="32" rx="8" className="fill-primary" />
      <path d="M6 6h5v5h8v4h-8v11H6zM26 26h-5v-5h-8v-4h8V6h5z" className="fill-paper" />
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
