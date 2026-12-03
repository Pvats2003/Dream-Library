import { expect, test, type Page } from "@playwright/test";
import { sendCode } from "./helpers";

async function login(page: Page, phone: string) {
  await page.goto("/login");
  await page.locator("#phone").fill(phone);
  await sendCode(page);
  await page.locator("#code").fill("123456");
  await expect(page).toHaveURL(/\/today$/, { timeout: 20_000 });
}

test("owner changes the library's name and address from More, then changes it back", async ({ page }) => {
  await login(page, "9999900001");
  await page.goto("/more");
  await page.getByRole("link", { name: /नाम, पता या शहर बदलें/ }).click();
  await expect(page.getByRole("heading", { name: "लाइब्रेरी की जानकारी" })).toBeVisible();

  const name = page.getByLabel("लाइब्रेरी का नाम");
  const address = page.getByLabel("पता");
  const original = { name: await name.inputValue(), address: await address.inputValue() };
  await expect(page.getByRole("button", { name: "कुछ नहीं बदला" })).toBeDisabled();

  // An empty name is refused.
  await name.fill("");
  await page.getByRole("button", { name: "सेव करें" }).click();
  await expect(page.locator("#lib-error")).toHaveText("लाइब्रेरी का नाम लिखें");

  await name.fill("Dream Library & Study Point");
  await address.fill("Main Road, Purabsarai");
  await page.getByRole("button", { name: "सेव करें" }).click();
  await expect(page.getByText("जानकारी सेव हो गई")).toBeVisible();

  await page.goto("/more");
  await expect(page.getByRole("link", { name: /Dream Library & Study Point/ })).toBeVisible();

  // Put it back for the other tests.
  await page.goto("/more/library");
  await page.getByLabel("लाइब्रेरी का नाम").fill(original.name);
  await page.getByLabel("पता").fill(original.address);
  await page.getByRole("button", { name: "सेव करें" }).click();
  await expect(page.getByText("जानकारी सेव हो गई")).toBeVisible();
});

test("desk staff can't change the library's details", async ({ page }) => {
  await login(page, "9999900003");
  await page.goto("/more");
  await expect(page.getByRole("link", { name: /नाम, पता या शहर बदलें/ })).toHaveCount(0);
  await page.goto("/more/library");
  await expect(page).toHaveURL(/\/more$/);
});
