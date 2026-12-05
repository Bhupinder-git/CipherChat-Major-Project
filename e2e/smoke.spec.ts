import { expect, test } from "@playwright/test";

test("authentication screen renders and toggles registration", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("Messages, made")).toBeVisible();
  await expect(page.getByLabel("Email")).toBeVisible();
  await page.getByRole("button", { name: "New here? Create an account" }).click();
  await expect(page.getByText("Make space for")).toBeVisible();
  await expect(page.getByLabel("Username")).toBeVisible();
});

test("authentication layout remains usable on mobile", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("body")).toBeVisible();
  await expect(page.getByRole("button", { name: /Enter CipherChat|Create account/ })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(await page.evaluate(() => window.innerWidth));
});
