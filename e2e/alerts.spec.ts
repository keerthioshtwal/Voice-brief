import { test, expect } from "@playwright/test";
test("browser notification refusal leaves in-app controls available", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "Notification", {
      value: { requestPermission: async () => "denied" },
    });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Reminders" }).click();
  await page.getByText("Enable browser alerts for this tab").click();
  await expect(
    page.getByText("Browser permission unavailable. Use in-app reminders."),
  ).toBeVisible();
});
test("repeated handoff is idempotent and forgetting linked text clears project search", async ({
  page,
}) => {
  page.on("dialog", (d) => d.accept());
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const go = (name: string) =>
    page.locator(".rail").getByRole("button", { name, exact: true }).click();
  await page.goto("/");
  await button("Try sample").click();
  await page
    .getByText(/Music reversal/)
    .first()
    .click();
  await button("Generate brief").click();
  await button("Send to my tasks").click();
  const total = await page.locator(".hub section").count();
  expect(total).toBeGreaterThan(2);
  await go("Voice briefs");
  await button("Send to my tasks").click();
  await expect(page.locator(".hub section")).toHaveCount(total);
  await go("Search");
  await page.getByLabel("Search project").fill("music");
  await expect(page.locator(".hub section").first()).toBeVisible();
  await go("Dashboard");
  await button("Forget sources").click();
  await go("Search");
  await expect(page.locator(".hub section")).toHaveCount(0);
});
