import { test, expect } from "@playwright/test";

test.describe("Matchup page", () => {
  test("redirects unauthenticated users to /auth?next=/matchup", async ({ page }) => {
    await page.goto("/matchup");
    // Middleware should redirect unauthenticated users to /auth with next param
    await expect(page).toHaveURL(/\/auth\?next=%2Fmatchup/);
  });

  test("remembers the page, query included, when switching to signup", async ({ page }) => {
    await page.goto("/matchup?opponent=abc");
    await page.getByRole("link", { name: /create an account/i }).click();
    await expect(page).toHaveURL(/tab=signup/);
    expect(new URL(page.url()).searchParams.get("next")).toBe("/matchup?opponent=abc");
  });
});
