import { expect, test, type Page } from "@playwright/test";
import { sendCode, TINY_PNG } from "./helpers";

async function login(page: Page, phone: string) {
  await page.goto("/login");
  await page.locator("#phone").fill(phone);
  await sendCode(page);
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
  await sheet.getByRole("checkbox", { name: /कागज़ बाद में देंगे/ }).click();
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
  await sheet.getByRole("checkbox", { name: /कागज़ बाद में देंगे/ }).click();
  await sheet.getByRole("button", { name: "आगे बढ़ें" }).click();
  await expect(sheet.getByRole("radio", { name: /Morning Monthly/ })).toBeVisible();
  await expect(sheet.getByRole("radio", { name: /अपनी मर्ज़ी से तय करें/ })).toHaveCount(0);
});

test("a student ticks Morning + Evening on the QR form and the owner approves with their own terms", async ({ page, browser }) => {
  await login(page, "9999900001");
  await page.goto("/more/join");
  const link = (await page.locator(".poster [data-join-link]").innerText()).trim();

  const student = await (await browser.newContext()).newPage();
  const phone = mobile();
  await student.goto(new URL(link).pathname);
  await student.locator("#j-name").fill("Two Shift QR");
  await student.locator("#j-phone").fill(phone);
  await student.getByRole("checkbox", { name: /Morning/ }).click();
  await student.getByRole("checkbox", { name: /Evening/ }).click();
  await expect(student.getByRole("checkbox", { checked: true })).toHaveCount(2);
  await student.locator("#j-guardian").fill("9876509876");
  await student.locator('input[type=file][capture="user"]').setInputFiles(TINY_PNG);
  await student.locator('input[type=file][capture="environment"]').setInputFiles(TINY_PNG);
  await expect(student.getByText("आधार जुड़ गया")).toBeVisible({ timeout: 15_000 });
  await student.getByRole("button", { name: "भेजें" }).click();
  await expect(student.getByText("धन्यवाद, Two!")).toBeVisible();

  await page.goto("/students/requests");
  const card = page.getByRole("list", { name: "नए अनुरोध" }).locator("li", { hasText: "Two Shift QR" });
  await expect(card.getByText(/Morning \+ Evening/)).toBeVisible();
  await card.getByRole("button", { name: "देखें और पक्का करें" }).click();
  const sheet = page.getByRole("dialog");
  await expect(sheet.getByText(/स्टूडेंट ने चुना: Morning \+ Evening/)).toBeVisible();
  await expect(sheet.getByRole("button", { name: /Morning/, pressed: true })).toBeVisible();
  await expect(sheet.getByRole("button", { name: /Evening/, pressed: true })).toBeVisible();
  // Fee suggested as Morning ₹600 + Evening ₹600; the owner can change it.
  await expect(sheet.locator("#custom-price")).toHaveValue("1,200");
  await sheet.locator("#custom-price").fill("1000");
  await sheet.getByRole("button", { name: "पक्का करें" }).click();
  await expect(sheet).toHaveCount(0);

  await page.goto("/students");
  await page.getByPlaceholder("नाम, फ़ोन या सीट से खोजें").fill(phone.slice(-6));
  await expect(page.locator("main ul li").filter({ hasText: "Two Shift QR" })).toHaveCount(1);
  await expect(page.locator("main ul li").filter({ hasText: "Morning + Evening" })).toHaveCount(1);
});
