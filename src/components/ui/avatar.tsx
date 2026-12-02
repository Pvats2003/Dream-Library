import { cn } from "@/lib/cn";

/** First letter of first and last name. Hindi letters keep their vowel marks. */
export function initials(name: string) {
  const parts = name.replace(/^Md\.?\s+/i, "").trim().split(/\s+/);
  const first = (w?: string) => {
    if (!w) return "";
    const seg = new Intl.Segmenter("hi", { granularity: "grapheme" }).segment(w)[Symbol.iterator]().next().value;
    return seg?.segment ?? "";
  };
  // Hindi letter clusters (क्षि, श्री) are wide: one is enough.
  if (/[\u0900-\u097F]/.test(parts[0] ?? "")) return first(parts[0]);
  return (first(parts[0]) + (parts.length > 1 ? first(parts.at(-1)) : "")).toUpperCase();
}

// A stable, soft hue per person so the list is easy to scan.
// Earthy, bookish tones: green, brass, terracotta, peacock, plum, olive, indigo, rust.
const HUES = [165, 78, 35, 210, 340, 115, 265, 50];
function hueFor(name: string) {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return HUES[h % HUES.length];
}

export function Avatar({ name, src, className }: { name: string; src?: string | null; className?: string }) {
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element -- signed storage URLs
    return <img src={src} alt="" className={cn("size-12 shrink-0 rounded-[30%] object-cover", className)} />;
  }
  const hue = hueFor(name);
  return (
    <span
      aria-hidden
      className={cn(
        // A book spine, not a bubble: rounded square, serif initials.
        "grid size-12 shrink-0 place-items-center rounded-[30%] font-display text-[1.05em] leading-none",
        "bg-[oklch(0.9_0.05_var(--h))] text-[oklch(0.34_0.09_var(--h))]",
        "dark:bg-[oklch(0.32_0.06_var(--h))] dark:text-[oklch(0.9_0.06_var(--h))]",
        className,
      )}
      style={{ "--h": hue } as React.CSSProperties}
    >
      {initials(name)}
    </span>
  );
}
