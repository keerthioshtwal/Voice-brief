import { test, expect } from "@playwright/test";
test("guests open the editor directly", async ({ page }) => {
  await page.goto("/workspace");
  await expect(page.getByRole("button", { name: "Try sample" })).toBeVisible();
  await expect(page.getByLabel("Email")).toHaveCount(0);
});
for (const width of [360, 390, 768, 1024, 1280, 1440]) {
  test("account, demo handoff and print " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/workspace?mode=account");
    for (const mode of ["Sign up", "Recover password", "Sign in"]) {
      await page.getByRole("button", { name: mode, exact: true }).click();
      await expect(page.getByRole("heading", { name: mode })).toBeVisible();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    }
    await page.getByLabel("Toggle theme").click();
    await page.screenshot({ path: "test-results/auth-" + width + ".png" });
    await page.getByText("Explore a demo brief").click();
    await page.getByLabel("Brief name").fill("लोगो और संगीत · Review");
    await page.getByRole("button", { name: "Generate brief" }).click();
    await page.getByText("Save or export").click();
    await page.getByText("PDF preview").click();
    await expect(page.locator(".proof")).toContainText("UNREVIEWED");
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: "test-results/export-" + width + ".png",
      fullPage: true,
    });
    await page.emulateMedia({ media: "print" });
    await expect(page.locator("#paper")).toContainText("लोगो");
    expect(
      (
        await page.pdf({
          format: "A4",
          path: "test-results/handoff-" + width + ".pdf",
        })
      ).length,
    ).toBeGreaterThan(1000);
  });
}
test("private endpoints require authentication", async ({ request }) => {
  expect((await request.post("/api/vault?action=init")).status()).toBe(401);
});
