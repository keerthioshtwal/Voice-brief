import { test, expect } from "@playwright/test";
import { tone } from "../tests/fixture";
import { samples } from "../lib/samples";
for (const width of [1440, 1280, 768, 390, 360])
  test("workspace " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    const click = (name: string) =>
      page.getByRole("button", { name, exact: true }).click();
    const fits = async () =>
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBeTruthy();
    await page.evaluate(() => document.fonts.ready);
    await fits();
    await page.screenshot({
      path: "screenshots/home-" + width + ".png",
      fullPage: true,
    });
    await click("Try sample");
    await click(samples[0].name);
    await click("Generate brief");
    await expect(page.getByRole("checkbox")).toHaveCount(3);
    await click("Copy checklist");
    expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(
      "3. Change",
    );
    await click("Copy reply");
    expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(
      "Sure!",
    );
    await page.getByRole("checkbox").first().check();
    await click("Toggle theme");
    await page.waitForTimeout(250);
    await fits();
    await page.screenshot({
      path: "screenshots/result-" + width + ".png",
      fullPage: true,
    });
    await click("Edit transcript");
    await page.getByLabel("Segment 1").fill("changed");
    await expect(page.getByText(/Brief outdated/)).toBeVisible();
    await click("Restore original");
    await click("Regenerate brief");
    await click("New brief");
    await expect(page.getByText("Upload audio")).toBeVisible();
  });
test("denied microphone", async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      throw new DOMException("Denied", "NotAllowedError");
    };
  });
  await page.goto("/");
  await page.getByText("Record voice note").click();
  await expect(page.locator("main [role=alert]")).toContainText("denied");
});
test("microphone preview recovers from a dropped request", async ({ page }) => {
  let attempts = 0;
  await page.route("**/api/preview", (route) =>
    ++attempts === 1 ? route.abort("failed") : route.continue(),
  );
  await page.goto("/");
  for (const name of ["Record voice note", "Pause", "Resume"])
    await page.getByText(name, { exact: true }).click();
  await page.waitForTimeout(1600);
  await page.getByText("Stop").click();
  await page.getByText("Use recording").click();
  await expect(page.getByText("Transcribe audio")).toBeVisible();
  expect(attempts).toBe(2);
});
test("Ogg Opus playback and mocked AI", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Choose audio").setInputFiles({
    name: "note.opus",
    mimeType: "audio/ogg",
    buffer: tone(),
  });
  await page.getByLabel("Play", { exact: true }).click({ timeout: 5000 });
  await page.getByLabel("Seek").click();
  expect(
    await page
      .locator("audio")
      .evaluate((a) => (a as HTMLAudioElement).currentTime),
  ).toBeGreaterThan(0.5);
  await page.route("**/api/transcribe", (r) =>
    r.fulfill({ json: samples[1].transcript }),
  );
  await page.route("**/api/generate-brief", (r) =>
    r.fulfill({ json: samples[1].brief }),
  );
  await page.getByText("Transcribe audio").click();
  await page.getByText("Generate brief").click();
  await expect(page.getByText("Reduce the logo size slightly.")).toBeVisible();
});
test("edit handoff, remove a task, refresh reply and export", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByText("Try sample").click();
  await page.getByText(samples[2].name).click();
  await page.getByText("Generate brief").click();
  await page.getByLabel("Edit task").first().click();
  await page.getByLabel("Edit instruction").fill("Correct price to 599.");
  await page.getByLabel("Edit task").first().click();
  await page.getByLabel("Remove task").last().click();
  await expect(page.getByText(/Checklist changed/)).toBeVisible();
  await page.getByText("Regenerate reply").click();
  await page.getByText("Copy full brief").click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(
    "Correct price to 599.",
  );
});
