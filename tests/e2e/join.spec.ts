import { expect, test, type Page } from "@playwright/test";
import { sendCode, TINY_PNG } from "./helpers";

async function login(page: Page, phone: string) {
  await page.goto("/login");
  await page.locator("#phone").fill(phone);
  await sendCode(page);
  await page.locator("#code").fill("123456");
  await expect(page).toHaveURL(/\/today$/, { timeout: 20_000 });
}

const mobile = () => `6${String(Math.floor(Math.random() * 1e9)).padStart(9, "0")}`;

test("a student fills the QR form without logging in, and the owner confirms them", async ({ page, browser }) => {
  await login(page, "9999900001");
  await page.goto("/more/join");
  const link = (await page.locator(".poster [data-join-link]").innerText()).trim();
  const path = new URL(link).pathname;

  // Student on their own phone, not logged in.
  const student = await (await browser.newContext()).newPage();
  const phone = mobile();
  await student.goto(path);
  await student.locator("#j-name").fill("QR Student");
  await student.locator("#j-phone").fill(phone);
  await student.getByRole("checkbox", { name: /Morning/ }).click();
  await student.locator("#j-guardian").fill("9876509876");
  await student.locator('input[type=file][capture="user"]').setInputFiles(TINY_PNG);
  // Aadhaar picked from the gallery (often a photo sent on WhatsApp).
  await student.locator("input[data-gallery]").nth(1).setInputFiles(TINY_PNG);
  await expect(student.getByText("आधार जुड़ गया")).toBeVisible({ timeout: 15_000 });
  await student.getByRole("button", { name: "भेजें" }).click();
  await expect(student.getByText("धन्यवाद, QR!")).toBeVisible();

  // Owner sees the request (no fee date/seat → needs checking) and confirms it.
  await page.goto("/students/requests");
  const card = page.locator("li", { hasText: "QR Student" });
  await expect(card.getByText("फीस की तारीख नहीं बताई").first()).toBeVisible();
  // The papers they sent are there to check before approving.
  await expect(card.getByRole("link", { name: "आधार देखें" })).toBeVisible();
  await expect(card.getByText(/घरवाले 98765 09876/)).toBeVisible();
  await card.getByRole("button", { name: "देखें और पक्का करें" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "पक्का करें" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  // Gone from the requests list (it now shows up in the student list instead).
  await expect(page.getByRole("list", { name: "नए अनुरोध" }).locator("li", { hasText: "QR Student" })).toHaveCount(0);

  await page.goto("/students");
  await page.getByPlaceholder("नाम, फ़ोन या सीट से खोजें").fill(phone.slice(-6));
  // Waits for the search to filter the list down to this one student.
  await expect(page.locator("main ul li").filter({ hasText: "QR Student" })).toHaveCount(1);

  // The papers they sent are on their profile, and the owner can open them.
  await page.locator("main ul li").filter({ hasText: "QR Student" }).getByRole("link").first().click();
  const papers = page.getByRole("region", { name: "कागज़" });
  await expect(papers.getByText("98765 09876")).toBeVisible();
  await papers.getByRole("button", { name: /आधार कार्ड.*देखें/ }).click();
  const viewer = page.getByRole("dialog", { name: "आधार कार्ड" });
  const img = viewer.getByRole("img", { name: "आधार कार्ड" });
  await expect(img).toBeVisible();
  // The picture really loads (not a broken image).
  await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
  await page.keyboard.press("Escape");

  // Confirmed without a seat → the profile offers "सीट दें", which opens the
  // seat map ready to place them; one tap on a free seat gives it.
  await page.getByRole("link", { name: "सीट दें" }).click();
  await expect(page.getByText("QR Student को कौन-सी सीट देनी है?")).toBeVisible();
  const free = page.getByRole("button", { name: /^सीट \S+, खाली$/ }).first();
  const label = (await free.innerText()).match(/सीट (\S+), खाली/)?.[1] ?? "";
  await free.click();
  await expect(page.getByText(`QR Student को सीट ${label} मिल गई`)).toBeVisible();
  await expect(page).toHaveURL(/\/seats$/);
  await expect(page.getByRole("button", { name: new RegExp(`सीट ${label}.*QR Student`) })).toBeVisible();
});

test("a student without a seat is listed on the seat map and can be seated from a free seat", async ({ page }) => {
  await login(page, "9999900001");
  // Make a seatless student: confirm a hand-added student's request without a seat.
  await page.goto("/more/join");
  const link = (await page.locator(".poster [data-join-link]").innerText()).trim();
  const phone = mobile();
  const s = await (await page.context().browser()!.newContext()).newPage();
  await s.goto(new URL(link).pathname);
  await s.locator("#j-name").fill("Seatless Sita");
  await s.locator("#j-phone").fill(phone);
  await s.getByRole("checkbox", { name: /Morning/ }).click();
  await s.locator("#j-guardian").fill("9876509877");
  await s.locator('input[type=file][capture="user"]').setInputFiles(TINY_PNG);
  await s.locator("input[data-gallery]").nth(1).setInputFiles(TINY_PNG);
  await expect(s.getByText("आधार जुड़ गया")).toBeVisible({ timeout: 15_000 });
  await s.getByRole("button", { name: "भेजें" }).click();
  await expect(s.getByText("धन्यवाद, Seatless!")).toBeVisible();
  await page.goto("/students/requests");
  await page.locator("li", { hasText: "Seatless Sita" }).getByRole("button", { name: "देखें और पक्का करें" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "पक्का करें" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await page.goto("/seats");
  const waiting = page.getByRole("region", { name: /बिना सीट के/ });
  await expect(waiting.getByText("Seatless Sita")).toBeVisible();
  // Open a free seat: it offers to seat her there.
  await page.getByRole("button", { name: /^सीट \S+, खाली$/ }).first().click();
  const sheet = page.getByRole("dialog");
  await sheet.getByRole("button", { name: /Seatless Sita.*यह सीट दें/ }).click();
  await expect(page.getByText(/Seatless Sita को सीट \S+ मिल गई/)).toBeVisible();
  await expect(page.getByRole("region", { name: /बिना सीट के/ }).getByText("Seatless Sita")).toHaveCount(0);
});

test("a wrong join link says so and shows no library data", async ({ page }) => {
  await page.goto("/join/notareallink");
  await expect(page.getByText("ये लिंक काम नहीं कर रहा")).toBeVisible();
});

test("owner can add an existing student by hand without it counting as today's earnings", async ({ page }) => {
  await login(page, "9999900001");
  await expect(page.getByText("आज की कमाई")).toBeVisible();
  const before = await page.locator("section").first().innerText();
  await page.goto("/students/requests");
  await page.getByRole("button", { name: "खुद जोड़ें" }).click();
  const sheet = page.getByRole("dialog");
  await sheet.locator("#rq-name").fill("Old Register Student");
  await sheet.locator("#rq-phone").fill(mobile());
  await sheet.getByRole("button", { name: "पक्का करें" }).click();
  await expect(sheet).toHaveCount(0);
  await page.goto("/today");
  await expect(page.getByText("आज की कमाई")).toBeVisible();
  const after = await page.locator("section").first().innerText();
  expect(after.split("\n").slice(0, 3)).toEqual(before.split("\n").slice(0, 3));
});
