/**
 * The public address students open (pay links, receipts, QR join form).
 * On the live site this is always the main production address, even if the
 * owner happens to be using a preview or other address that students
 * couldn't open. Locally it is just this browser's address.
 */
export function siteOrigin(): string {
  const fixed = process.env.NEXT_PUBLIC_SITE_ORIGIN;
  if (fixed) return fixed;
  return typeof window === "undefined" ? "" : window.location.origin;
}

/**
 * The code in a /p/… or /r/… link. Chat apps sometimes glue the next
 * character onto a link ("…/p/abc123—", "…/p/abc123."), so only the leading
 * letters and digits count.
 */
export function cleanToken(raw: string): string {
  let s = raw;
  try {
    s = decodeURIComponent(raw);
  } catch {}
  return /^[0-9a-f]+/i.exec(s)?.[0]?.toLowerCase() ?? "";
}
