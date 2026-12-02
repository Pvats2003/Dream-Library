import type { MetadataRoute } from "next";

/** Lets phones install the app: home-screen icon, own window, no browser bar. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "LibraryOS",
    short_name: "LibraryOS",
    description: "सीट, स्टूडेंट और फीस — अपनी लाइब्रेरी फ़ोन से चलाइए।",
    lang: "hi",
    start_url: "/today",
    scope: "/",
    id: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f6f1e7",
    theme_color: "#12352d",
    categories: ["business", "education", "productivity"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "नया स्टूडेंट", short_name: "नया स्टूडेंट", url: "/students?add=1", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "फीस", short_name: "फीस", url: "/fees", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
