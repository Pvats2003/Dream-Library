"use client";

/**
 * Tiny and loaded with every screen: catches Chrome's install offer as soon
 * as it comes, so the (lazily loaded) install button can use it later.
 */
export type PromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

let saved: PromptEvent | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    saved = e as PromptEvent;
    notify();
  });
  window.addEventListener("appinstalled", () => {
    saved = null;
    notify();
  });
}

export const getInstallPrompt = () => saved;
export function takeInstallPrompt() {
  saved = null;
  notify();
}
export function subscribeInstall(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

/** Rendered once in the app shell so the listener above is always running. */
export function InstallListener() {
  return null;
}
