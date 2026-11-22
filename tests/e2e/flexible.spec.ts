import { expect, test, type Page } from "@playwright/test";

async function login(page: Page, phone: string) {
  await page.goto("/login");
  await page.locator("#phone").fill(phone);
  await page.getByRole("button", { name: /कोड भेजें|Send code/ }).click();
  await page.locator("#code").fill("123456");
  await expect(page).toHaveURL(/\/today$/, { timeout: 20_000 });
}

const mobile = () => `7${String(Math.floor(Math.random() * 1e9)).padStart(9, "0")}`;

test("owner admits a student for Morning + Night with their own fee and length", async ({ page }) => {
  await login(page, "9999900001");
  await page.getByRole("button", { name: "नया स्टूडेंट" }).filter({ visible: true }).click();
  const sheet = page.getByRole("dialog");
  await sheet.locator("#admit-phone").fill(mobile());
  await sheet.getByRole("button", { name: "आगे बढ़ें" }).click();
  await sheet.locator("#admit-name").fill("Two Shift Student");
  await sheet.getByRole("radio", { name: "लड़की" }).click();
  await sheet.getByRole("button", { name: "आगे बढ़ें" }).click();

  // Start from the Morning plan, then set it by hand.
  await sheet.getByRole("radio", { name: /Morning Monthly/ }).click();
  await sheet.getByRole("radio", { name: /अपनी मर्ज़ी से तय करें/ }).click();
  await expect(sheet.getByRole("button", { name: /Morning/, pressed: true })).toBeVisible();
  await sheet.getByRole("button", { name: /^Night/ }).click();
  await sheet.getByRole("radio", { name: "दिन", exact: true }).click();
  await sheet.getByRole("spinbutton", { name: "कितने समय के लिए?" }).fill("45");
  await sheet.locator("#custom-price").fill("1500");
  await expect(sheet.getByText(/तक का प्लान|तक/).first()).toBeVisible();
  await sheet.getByRole("button", { name: "आगे बढ़ें" }).click();

  await expect(sheet.getByText("सबसे अच्छी खाली सीट")).toBeVisible();
  await sheet.getByRole("button", { name: "आगे बढ़ें" }).click();
  await expect(sheet.getByText(/Morning \+ Night की फीस/)).toBeVisible();
  await expect(sheet.getByText("₹1,500").first()).toBeVisible();
  await sheet.getByRole("radio", { name: /पूरी फीस मिल गई/ }).click();
  await sheet.getByRole("button", { name: "भर्ती पक्की करें" }).click();
  await expect(sheet.getByText("Two Shift Student जुड़ गए!")).toBeVisible({ timeout: 15_000 });

  await sheet.getByRole("link", { name: "प्रोफ़ाइल देखें" }).click();
  await expect(page.getByText("अपनी मर्ज़ी का प्लान")).toBeVisible();
  await expect(page.getByText(/Morning \+ Night · 6 am – 12 pm, 6 pm – 11 pm/)).toBeVisible();
});

test("desk staff only see the ready-made plans", async ({ page }) => {
  await login(page, "9999900003");
  await page.getByRole("button", { name: "नया स्टूडेंट" }).filter({ visible: true }).click();
  const sheet = page.getByRole("dialog");
  await sheet.locator("#admit-phone").fill(mobile());
  await sheet.getByRole("button", { name: "आगे बढ़ें" }).click();
  await sheet.locator("#admit-name").fill("Desk Admit");
  await sheet.getByRole("button", { name: "आगे बढ़ें" }).click();
  await expect(sheet.getByRole("radio", { name: /Morning Monthly/ })).toBeVisible();
  await expect(sheet.getByRole("radio", { name: /अपनी मर्ज़ी से तय करें/ })).toHaveCount(0);
});
