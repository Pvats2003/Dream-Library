import type { MetadataRoute } from "next";

// A private tool: students' receipts, pay links and join forms must never
// show up in Google. Only the welcome page may be listed.
export default function robots(): MetadataRoute.Robots {
  return { rules: [{ userAgent: "*", allow: ["/welcome$"], disallow: ["/"] }] };
}
