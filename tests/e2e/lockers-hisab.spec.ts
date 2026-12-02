import { expect, test, type Page } from "@playwright/test";
import { sendCode } from "./helpers";

async function login(page: Page, phone: string) {
  await page.goto("/login");
  await page.locator("#phone").fill(phone);
  await sendCode(page);
  await page.locator("#code").fill("123456");
  await expect(page).toHaveURL(/\/today$/, { timeout: 20_000 });
}

const mobile = () => `7${String(Math.floor(Math.random() * 1e9)).padStart(9, "0")}`;

test("a student takes a locker: ₹100 is added to the fee and shown on their profile", async ({ page }) => {
  await login(page, "9999900001");
  await page.getByRole("button", { name: "नया स्टूडेंट" }).filter({ visible: true }).click();
  const sheet = page.getByRole("dialog");
  await sheet.locator("#admit-phone").fill(mobile());
  await sheet.getByRole("button", { name: "आगे बढ़ें" }).click();
  await sheet.locator("#admit-name").fill("Locker Student");
  await sheet.getByRole("checkbox", { name: /कागज़ बाद में देंगे/ }).click();
  await sheet.getByRole("button", { name: "आगे बढ़ें" }).click();

  await sheet.getByRole("radio", { name: /Morning Monthly/ }).click();
  await sheet.getByRole("checkbox", { name: /लॉकर चाहिए/ }).click();
  await sheet.getByRole("textbox", { name: "लॉकर नंबर" }).fill("L7");
  await sheet.getByRole("button", { name: "आगे बढ़ें" }).click();
  await sheet.getByRole("button", { name: "आगे बढ़ें" }).click();

  // Morning Monthly is ₹600: with the locker the fee is ₹700.
  await expect(sheet.getByText("₹700").first()).toBeVisible();
  await expect(sheet.getByText("प्लान ₹600 + लॉकर ₹100")).toBeVisible();
  await sheet.getByRole("radio", { name: /पूरी फीस मिल गई/ }).click();
  await sheet.getByRole("button", { name: "भर्ती पक्की करें" }).click();
  await expect(sheet.getByText("Locker Student जुड़ गए!")).toBeVisible({ timeout: 15_000 });

  await sheet.getByRole("link", { name: "प्रोफ़ाइल देखें" }).click();
  await expect(page.getByText(/लॉकर L7 · ₹100/)).toBeVisible();
});

test("the owner logs an expense and sees it in this month's हिसाब", async ({ page }) => {
  await login(page, "9999900001");
  await page.getByRole("link", { name: /इस महीने का हिसाब/ }).click();
  await expect(page).toHaveURL(/\/hisab$/);
  await expect(page.getByRole("heading", { name: "छह महीने" })).toBeVisible();

  await page.getByRole("button", { name: "खर्च जोड़ें" }).click();
  const sheet = page.getByRole("dialog");
  await sheet.locator("#expense-amount").fill("777");
  await sheet.getByRole("button", { name: "इंटरनेट" }).click();
  await sheet.getByRole("button", { name: "खर्च सेव करें" }).click();
  await expect(sheet).toHaveCount(0);
  await expect(page.getByText("इंटरनेट ₹777 जुड़ गया")).toBeVisible();
  await expect(page.getByRole("region", { name: "खर्च" }).getByRole("listitem").filter({ hasText: "इंटरनेट" }).first()).toBeVisible();
});

test("desk staff can't open the हिसाब", async ({ page }) => {
  await login(page, "9999900003");
  await page.goto("/hisab");
  await expect(page.getByText("ये पन्ना सिर्फ़ वही देख सकते हैं")).toBeVisible();
  await expect(page.getByText("इस महीने का मुनाफ़ा")).toHaveCount(0);
});

test("fees are split into tabs with counts", async ({ page }) => {
  await login(page, "9999900001");
  await page.goto("/fees");
  const now = page.getByRole("tab", { name: /अभी बाकी/ });
  await expect(now).toHaveAttribute("aria-selected", "true");
  await page.getByRole("tab", { name: /प्लान खत्म/ }).click();
  await expect(page.getByRole("heading", { name: /जल्द खत्म होने वाले प्लान/ })).toBeVisible();
  await expect(page.getByRole("tab", { name: /प्लान खत्म/ })).toHaveAttribute("aria-selected", "true");
});
