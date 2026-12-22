import { test, expect, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import binary from "ffmpeg-static";
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
async function visit(p: Page, name: string) {
  if (!(await p.locator(".rail").isVisible()))
    await p.locator(".mobilebar").click();
  await p.locator(".rail").getByRole("button", { name, exact: true }).click();
}
for (const width of [360, 390, 768, 1024, 1280, 1440, 1920])
  test("studio layout " + width, async ({ page: p }) => {
    const errors: string[] = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    await p.setViewportSize({ width, height: 900 });
    await p.goto("/");
    await button(p, "Toggle theme").click();
    for (const next of [
      "Dashboard",
      "Clients",
      "Projects",
      "Calendar",
      "My tasks",
      "Brand library",
      "Search",
      "Archived",
      "Settings",
      "Text to voice",
      "Video review",
      "Voice briefs",
    ]) {
      await visit(p, next);
      await expect(p.locator("main:visible")).toBeVisible();
      expect(
        await p.evaluate(
          () => document.documentElement.scrollWidth - innerWidth,
        ),
        next,
      ).toBeLessThanOrEqual(0);
    }
    expect(errors).toEqual([]);
  });
test("client to project to calendar, ICS, brand search and demo isolation", async ({
  page: p,
}) => {
  p.on("dialog", (d) => d.accept());
  await p.goto("/");
  await visit(p, "Clients");
  await p.getByPlaceholder("Client name").fill("Field Lab");
  await button(p, "Create client").click();
  await visit(p, "Projects");
  await p.getByLabel("Project client").selectOption({ label: "Field Lab" });
  await p.getByPlaceholder("Campaign / project name").fill("Tea launch");
  await button(p, "Create project").click();
  await visit(p, "Brand library");
  await p.getByPlaceholder(/Colours, tone/).fill("Forest blue 599");
  await visit(p, "Search");
  await p.getByLabel("Search project").fill("599");
  await expect(p.getByText("Forest blue 599", { exact: true })).toBeVisible();
  await visit(p, "Voice briefs");
  await p.getByText("Paste feedback", { exact: true }).click();
  await p
    .getByLabel("Client feedback")
    .fill("Send the revision tomorrow at 5 pm");
  await button(p, "Add text note").click();
  await p.getByText("Find & export transcript").click();
  await button(p, "Plan from note").click();
  await p.getByLabel("Original message time").fill("2031-01-01T11:00");
  await expect(p.locator('.fields input[type="datetime-local"]')).toHaveValue(
    "2031-01-02T17:00",
  );
  await button(p, "Confirm event").click();
  await expect(p.getByText("Saved in this planner.")).toBeVisible();
  const dl = p.waitForEvent("download");
  await button(p, "Export view").click();
  expect((await dl).suggestedFilename()).toBe("agenda.ics");
  await visit(p, "My tasks");
  await p.getByLabel(/Status Send/).selectOption("Completed");
  await visit(p, "Projects");
  await expect(p.getByText(/1 of 1 completed/)).toBeVisible();
  await visit(p, "Voice briefs");
  await button(p, "Try sample").click();
  await p
    .getByText(/Music reversal/)
    .first()
    .click();
  await button(p, "Generate brief").click();
  await button(p, "Send to my tasks").click();
  await expect(p.getByText(/active revisions/)).toBeVisible();
  await visit(p, "Clients");
  await expect(p.getByText("Field Lab")).toHaveCount(0);
  await visit(p, "Voice briefs");
  await button(p, "New brief").click();
  await visit(p, "Clients");
  await expect(p.getByText("Field Lab", { exact: true })).toBeVisible();
});
test("offline Windows voice generates playable audio", async ({ page: p }) => {
  test.skip(process.platform !== "win32", "Windows desktop speech");
  await p.goto("/");
  await visit(p, "Text to voice");
  await p.getByLabel("Voice message").fill("The price is 599.");
  await button(p, "Use Windows audio export").click();
  await expect(button(p, "Generate audio")).toBeEnabled({ timeout: 10000 });
  await button(p, "Generate audio").click({ timeout: 10000 });
  const audio = p.locator(".hub audio");
  await expect(audio).toBeVisible({ timeout: 10000 });
  await audio.evaluate((el) => (el as HTMLAudioElement).play());
  await expect(button(p, "Download WAV after listening")).toBeEnabled({
    timeout: 10000,
  });
});
test("two synthetic videos and captured frame", async ({ page: p }) => {
  await p.goto("/");
  await visit(p, "Video review");
  for (const [name, color] of [
    ["Original", "red"],
    ["Revised", "blue"],
  ]) {
    const buffer = execFileSync(binary!, [
      "-v",
      "error",
      "-f",
      "lavfi",
      "-i",
      "color=c=" + color + ":s=320x180:d=2",
      "-c:v",
      "libvpx",
      "-f",
      "webm",
      "pipe:1",
    ]);
    await p
      .getByLabel(name + " video")
      .setInputFiles({ name: "fixture.webm", buffer, mimeType: "video/webm" });
  }
  await expect
    .poll(() =>
      p
        .locator("video")
        .evaluateAll(
          (v) =>
            v.filter((x) => (x as HTMLVideoElement).readyState >= 2).length,
        ),
    )
    .toBe(2);
  await button(p, "Compare paused frames").click();
  await expect(p.getByText(/100.0% changed pixels/)).toBeVisible();
  const download = p.waitForEvent("download");
  await button(p, "Capture original frame").click();
  expect((await download).suggestedFilename()).toBe("Original.png");
});
