import { expect, type Page } from "@playwright/test";

/**
 * Taps "send code". The login server allows one code per number per second,
 * and the tests log the same numbers in back to back, so if the code box
 * doesn't appear, wait a moment and tap again.
 */
export async function sendCode(page: Page) {
  const button = page.getByRole("button", { name: /कोड भेजें|Send code/ });
  for (let i = 0; i < 4; i++) {
    await button.click();
    try {
      await expect(page.locator("#code")).toBeVisible({ timeout: 4_000 });
      return;
    } catch {
      await page.waitForTimeout(1_500);
    }
  }
  await expect(page.locator("#code")).toBeVisible();
}

/** A tiny real image, for photo / Aadhaar pickers. */
export const TINY_PNG = {
  name: "pic.png",
  mimeType: "image/png",
  buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64"),
};
