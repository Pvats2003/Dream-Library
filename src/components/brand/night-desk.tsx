/** Welcome illustration: a brass desk lamp lighting an open book at night. */
export function NightDesk({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 320 210" className={className} aria-hidden fill="none" strokeLinecap="round" strokeLinejoin="round">
      <defs>
        <radialGradient id="nd-light" cx="0.5" cy="0" r="1">
          <stop offset="0" stopColor="var(--panel-accent)" stopOpacity=".42" />
          <stop offset="1" stopColor="var(--panel-accent)" stopOpacity="0" />
        </radialGradient>
      </defs>
      {/* stars */}
      {[
        [28, 22, 1.6], [62, 48, 1.1], [96, 16, 1.3], [128, 40, 0.9], [300, 30, 1.2], [276, 62, 0.9], [18, 80, 0.9],
      ].map(([x, y, r], i) => (
        <circle key={i} cx={x} cy={y} r={r} fill="var(--panel-fg-2)" opacity=".7" />
      ))}
      {/* light falling on the desk */}
      <path d="M176 66 L214 66 L292 188 L96 188 Z" fill="url(#nd-light)" />
      {/* lamp: base, arm, shade */}
      <path d="M262 188h34" stroke="var(--panel-fg-2)" strokeWidth="5" />
      <path d="M279 186 L262 120 L220 76" stroke="var(--panel-fg-2)" strokeWidth="4" />
      <circle cx="262" cy="120" r="4" fill="var(--panel-fg-2)" />
      <path d="M190 40 L240 40 L222 70 L168 70 Z" fill="var(--panel-accent)" transform="rotate(-12 205 55)" />
      <ellipse cx="196" cy="72" rx="9" ry="3.5" fill="var(--panel-fg)" opacity=".95" transform="rotate(-12 196 72)" />
      {/* desk */}
      <path d="M14 189h292" stroke="var(--panel-fg)" strokeOpacity=".22" strokeWidth="2" />
      {/* stack of books */}
      <rect x="30" y="170" width="82" height="18" rx="3" fill="var(--panel-accent)" />
      <rect x="38" y="153" width="70" height="17" rx="3" fill="oklch(0.62 0.12 40)" />
      <rect x="34" y="137" width="76" height="16" rx="3" fill="oklch(0.72 0.07 160)" />
      <path d="M44 179h52M50 161h44M46 145h50" stroke="var(--panel)" strokeOpacity=".35" strokeWidth="2" />
      {/* open book, lit */}
      <path d="M190 186c-14-8-30-10-50-9v-30c20-1 36 1 50 9Z" fill="var(--panel-fg)" />
      <path d="M190 186c14-8 30-10 50-9v-30c-20-1-36 1-50 9Z" fill="var(--panel-fg)" opacity=".92" />
      <path d="M190 156v30" stroke="var(--panel)" strokeOpacity=".4" strokeWidth="1.5" />
      <path d="M150 158c12 0 22 2 32 6M150 166c12 0 22 2 32 6M200 164c10-4 20-6 32-6M200 172c10-4 20-6 32-6" stroke="var(--panel)" strokeOpacity=".25" strokeWidth="1.5" />
    </svg>
  );
}
