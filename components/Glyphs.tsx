// Minimal line glyphs for navigation.
const stroke = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const };

export function TrendsGlyph({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <path d="M4 19V12" {...stroke} />
      <path d="M9.5 19V8" {...stroke} />
      <path d="M15 19v-5" {...stroke} />
      <path d="M20 19V5" {...stroke} />
    </svg>
  );
}

export function GearGlyph({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <circle cx="12" cy="12" r="3.2" {...stroke} />
      <path
        d="M12 3.5v2.2M12 18.3v2.2M20.5 12h-2.2M5.7 12H3.5M18 6l-1.6 1.6M7.6 16.4L6 18M18 18l-1.6-1.6M7.6 7.6L6 6"
        {...stroke}
      />
    </svg>
  );
}

export function BackGlyph({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <path d="M14.5 5.5 8 12l6.5 6.5" {...stroke} strokeWidth={2.2} />
    </svg>
  );
}
