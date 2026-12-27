import { test, expect } from "@playwright/test";

test.describe("Navigation", () => {
  test("home page loads with correct title", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveTitle(/Fantasy Basketball/i);
  });

  test("auth page has no navbar (Schedule Analyzer link absent)", async ({ page }) => {
    await page.goto("/auth");
    await expect(
      page.getByRole("link", { name: /schedule analyzer/i })
    ).not.toBeVisible();
  });

  test("/roster redirects to /auth when unauthenticated", async ({ page }) => {
    await page.goto("/roster");
    await expect(page).toHaveURL(/\/auth/);
  });

  test("/analyzer loads", async ({ page }) => {
    await page.goto("/analyzer");
    await expect(page.getByRole("main").getByText(/start date/i).first()).toBeVisible();
  });
});

test("the nav highlight and sport pill move with the page, not ahead of it", async ({ page }) => {
  await page.goto("/analyzer");
  let release = () => {};
  let held = new Promise<void>((resolve) => (release = resolve));
  await page.route(
    (url) => url.searchParams.has("_rsc"),
    async (route) => {
      await held;
      await route.continue();
    },
  );
  const current = page.locator('nav a[aria-current="page"]:visible');
  const title = page.getByRole("heading", { level: 1 }).first();

  await page.locator('nav a[href="/chat"]:visible').click();
  await page.waitForTimeout(300);
  await expect(title).toHaveText("Schedule analyzer");
  await expect(current).toHaveAttribute("href", "/analyzer");
  release();
  await expect(title).toHaveText("AI coach");
  await expect(current).toHaveAttribute("href", "/chat");

  held = new Promise<void>((resolve) => (release = resolve));
  const nfl = page.getByRole("tab", { name: "NFL" }).filter({ visible: true });
  await nfl.click();
  await page.waitForTimeout(300);
  await expect(title).toHaveText("AI coach");
  await expect(nfl).toHaveAttribute("aria-selected", "false");
  release();
  await expect(title).toHaveText("Kicker streamer");
  await expect(nfl).toHaveAttribute("aria-selected", "true");
});
