import { expect, test, type Page } from "@playwright/test";
import { sendCode } from "./helpers";

async function login(page: Page, phone: string) {
  await page.goto("/login");
  await page.locator("#phone").fill(phone);
  await sendCode(page);
  await page.locator("#code").fill("123456");
  await expect(page).toHaveURL(/\/today$/, { timeout: 20_000 });
}

test("the Google button hands over to Google login with the right return address", async ({ page }) => {
  let authorize = "";
  // Stop at Supabase's Google step (it would go on to Google's account picker).
  await page.route(/\/auth\/v1\/authorize/, (route) => {
    authorize = route.request().url();
    return route.fulfill({ status: 200, body: "google" });
  });
  await page.goto("/login");
  await page.getByRole("button", { name: "Google से लॉगिन करें" }).click();
  await expect.poll(() => authorize, { timeout: 15_000 }).toContain("provider=google");
  const url = new URL(authorize);
  expect(url.searchParams.get("redirect_to")).toBe("http://localhost:3000/auth/callback");
  expect(url.searchParams.get("prompt")).toBe("select_account");
});

test("a failed Google return shows a clear message", async ({ page }) => {
  await page.goto("/auth/callback?code=not-a-real-code");
  await expect(page).toHaveURL(/\/login\?error=google$/);
  await expect(page.getByRole("alert").filter({ hasText: "Google से लॉगिन नहीं हो पाया" })).toBeVisible();
});

test("inside WhatsApp, the login screen says to open Chrome", async ({ browser }) => {
  const ctx = await browser.newContext({
    userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 7 Build/UQ1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/124.0 Mobile Safari/537.36 WhatsApp/2.24",
  });
  const page = await ctx.newPage();
  await page.goto("/login");
  await expect(page.getByText("WhatsApp के अंदर Google लॉगिन नहीं चलता")).toBeVisible();
  await expect(page.getByRole("button", { name: "Chrome में खोलें" })).toBeVisible();
  await ctx.close();
});

test("the owner adds a staff member by Gmail", async ({ page }) => {
  await login(page, "9999900001");
  await page.goto("/setup/staff");
  const mail = `desk${Date.now()}@gmail.com`;
  await page.locator("#staff-name").fill("Gmail Staff");
  await page.locator("#staff-email").fill(mail.toUpperCase());
  await page.getByRole("button", { name: "स्टाफ़ जोड़ें" }).click();
  const row = page.locator("li", { hasText: mail });
  await expect(row).toContainText("Gmail Staff");
  await expect(row).toContainText("अभी लॉगिन नहीं किया");
});
