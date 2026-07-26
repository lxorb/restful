// The Restful mark: crescent over water, night-indigo tile. SVG recreation of
// the brand tile so it stays crisp at every size.
export default function Logo({ size = 48, className = "" }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className={className}
      role="img"
      aria-label="Restful"
    >
      <defs>
        <linearGradient id="rf-tile" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#34359B" />
          <stop offset="1" stopColor="#1E1F5C" />
        </linearGradient>
        <mask id="rf-moon">
          <rect width="64" height="64" fill="black" />
          <circle cx="30" cy="27" r="15" fill="white" />
          <circle cx="37" cy="22" r="13" fill="black" />
        </mask>
      </defs>
      <rect width="64" height="64" rx="15" fill="url(#rf-tile)" />
      <rect width="64" height="64" rx="15" mask="url(#rf-moon)" fill="white" />
      <path
        d="M13 49 Q20.5 43.5 28 48 Q35.5 52.5 43 48 Q48 45 51 46.5"
        fill="none"
        stroke="white"
        strokeWidth="3.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** The logo's wave, extended — a faint breathing line for panel backgrounds. */
export function BreathLine({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 400 40" preserveAspectRatio="none" className={className} aria-hidden>
      <path
        d="M0 24 Q25 12 50 24 T100 24 T150 24 T200 24 T250 24 T300 24 T350 24 T400 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}
