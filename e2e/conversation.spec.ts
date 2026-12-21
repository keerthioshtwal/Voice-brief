import { test, expect, type Page } from "@playwright/test";
import { tone } from "../tests/fixture";
import { demos, demoAnalysis, demoNotes } from "../lib/context/demos";
import type { Snapshot } from "../lib/context/model";
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
async function demo(page: Page, i: number) {
  await page.goto("/");
  await button(page, "Try sample").click();
  await button(page, demos[i].name).click();
  await button(page, "Generate brief").click();
}
for (const width of [1440, 1280, 768, 390, 360])
  test("context timeline " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await demo(page, 0);
    await expect(
      page
        .locator(".decisions div")
        .filter({ hasText: "Overall — conditional approval" }),
    ).toBeVisible();
    await expect(page.locator(".instruction")).toHaveCount(3);
    await expect(page.locator("s")).toHaveText("Reduce the music volume.");
    await expect(page.locator(".note")).toHaveCount(4);
    await expect(
      page
        .locator(".decisions div")
        .filter({ hasText: "Publishing — not stated" }),
    ).toBeVisible();
    await button(page, "Copy Markdown").click();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(
      "## Do not change",
    );
    await page.screenshot({
      path: "screenshots/context-" + width + ".png",
      fullPage: true,
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await button(page, "Move down").first().click();
    await expect(page.getByText(/Brief outdated/)).toBeVisible();
    await expect(page.getByRole("checkbox").first()).not.toBeChecked();
  });
test("review conflict and preserve manual reply", async ({ page }) => {
  await demo(page, 3);
  await expect(page.getByText("No active revisions.")).toBeVisible();
  await button(page, "Copy questions").click();
  await page.getByLabel("Resolution", { exact: true }).selectOption("Earlier");
  await button(page, "Save review").click();
  await expect(page.locator(".instruction")).toHaveText(
    "Use a blue background.",
  );
  await button(page, "Regenerate reply").click();
  await page.getByLabel("Client reply").fill("My own reply");
  page.on("dialog", (d) => d.dismiss());
  await button(page, "Regenerate reply").click();
  await expect(page.getByLabel("Client reply")).toHaveValue("My own reply");
  await button(page, "Edit task").click();
  await page.getByLabel("Edit instruction").fill("Please use blue.");
  await button(page, "Edit task").click();
  await expect(page.getByText(/Reply outdated/)).toBeVisible();
  await button(page, "Toggle theme").click();
  await page.waitForTimeout(250);
  await page.screenshot({ path: "screenshots/review.png", fullPage: true });
});
test("batch failure, retry, evidence playback, edits and replacement", async ({
  page,
}) => {
  await page.goto("/");
  const files = [1, 2].map((i) => ({
    name: "msg" + i + ".opus",
    mimeType: "audio/ogg",
    buffer: tone("ogg", i + 1),
  }));
  await page.getByLabel("Choose audio").setInputFiles(files);
  await expect(page.getByText("Pending", { exact: true })).toHaveCount(2);
  let count = 0;
  await page.route("**/api/transcribe", async (r) => {
    const i =
      r.request().postDataBuffer()?.length === files[0].buffer.length ? 0 : 1;
    count++;
    if (count === 1)
      return r.fulfill({ status: 503, json: { error: "Please retry" } });
    return r.fulfill({
      json: {
        language: "Hinglish",
        segments: [
          { id: "seg_1", startMs: 300, endMs: 950, text: demos[1].rows[i][0] },
        ],
      },
    });
  });
  await button(page, "Transcribe all pending").click();
  await button(page, "Retry transcription").click();
  await expect(
    page.getByText("Hinglish · Completed", { exact: true }),
  ).toHaveCount(2);
  expect(count).toBe(3);
  await page.getByRole("checkbox").check();
  await page.route("**/api/conversation", (r) => {
    const s = r.request().postDataJSON() as Snapshot;
    const fake = demoAnalysis(demos[1], {
      ...s,
      notes: s.notes.map((n, i) => ({ ...n, id: demoNotes(demos[1])[i].id })),
    });
    fake.atoms.forEach((a, i) => (a.recordingId = s.notes[i].id));
    return r.fulfill({ json: fake });
  });
  await button(page, "Generate brief").click();
  await expect(page.locator(".instruction")).toHaveText(
    "Set the price to 599.",
  );
  await button(page, "Play").first().click();
  await page
    .getByText(/View sources/)
    .first()
    .click();
  await page.locator("blockquote button").first().click();
  await expect(page.locator(".selected")).toContainText("599");
  await expect
    .poll(() =>
      page
        .locator("audio")
        .evaluateAll((xs) => xs.every((x) => (x as HTMLAudioElement).paused)),
    )
    .toBeTruthy();
  await page.locator(".note").last().getByText("Edit transcript").click();
  await page.getByLabel("Segment 1").fill("Edited feedback");
  await expect(page.getByText(/Brief outdated/)).toBeVisible();
  await button(page, "Move up").last().click();
  await expect(
    page.locator(".note").first().getByLabel("Segment 1"),
  ).toHaveValue("Edited feedback");
  page.on("dialog", (d) => d.accept());
  await page.getByLabel("Recording actions").last().click();
  const chooser = page.waitForEvent("filechooser");
  await button(page, "Replace").click();
  await (await chooser).setFiles(files[0]);
  await expect(button(page, "Transcribe audio")).toHaveCount(1);
});
test("multiple microphone captures mix with uploaded audio, rename, drag and removal", async ({
  page,
}) => {
  await page.goto("/");
  for (let i = 0; i < 2; i++) {
    await button(page, "Record voice note").click();
    await button(page, "Stop").waitFor();
    await page.waitForTimeout(850);
    await button(page, "Stop").click();
    await button(page, "Use recording").click();
  }
  await page.getByLabel("Choose audio").setInputFiles({
    name: "client.opus",
    mimeType: "audio/ogg",
    buffer: tone(),
  });
  await expect(page.getByText("Pending", { exact: true })).toHaveCount(3);
  await page
    .locator(".number")
    .last()
    .dragTo(page.locator(".number").first(), { steps: 12 });
  await expect(page.locator(".note").first()).toContainText("client.opus");
  await page.getByLabel("Recording actions").first().click();
  await page
    .locator(".note")
    .first()
    .getByLabel("Name", { exact: true })
    .fill("Intro");
  await page.getByLabel("Speaker").first().fill("Riya");
  await page.getByLabel("Time", { exact: true }).first().fill("11:30");
  await expect(page.locator(".note").first()).toContainText("Riya · 11:30");
  page.on("dialog", (d) => d.accept());
  await button(page, "Remove").click();
  await expect(page.locator(".note")).toHaveCount(2);
});
test("bounded jobs, cancel, partial analysis, stale response suppression", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByLabel("Choose audio").setInputFiles(
    [1, 2, 3].map((i) => ({
      name: i + ".opus",
      mimeType: "audio/ogg",
      buffer: tone(),
    })),
  );
  await expect(page.getByText("Pending", { exact: true })).toHaveCount(3);
  let requests = 0;
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  await page.route("**/api/transcribe", async (route) => {
    requests++;
    await gate;
    await route
      .fulfill({
        json: {
          language: "English",
          segments: [
            { id: "seg_1", text: "Approved.", startMs: null, endMs: null },
          ],
        },
      })
      .catch(() => {});
  });
  await button(page, "Transcribe all pending").click();
  await expect.poll(() => requests).toBe(2);
  await expect(page.getByText("Queued", { exact: true })).toBeVisible();
  await button(page, "Cancel").last().click();
  release();
  await expect(
    page.getByText("English · Completed", { exact: true }),
  ).toHaveCount(2);
  expect(requests).toBe(2);
  page.on("dialog", (d) => d.accept());
  let partial = false;
  await page.route("**/api/conversation", async (r) => {
    partial = r.request().postDataJSON().partial;
    await new Promise((done) => setTimeout(done, 450));
    await r
      .fulfill({
        json: {
          atoms: [],
          alerts: ["Incomplete conversation."],
          conflicts: [],
          partial: true,
          confirmed: false,
        },
      })
      .catch(() => {});
  });
  await button(page, "Analyze incomplete conversation").click();
  await expect.poll(() => partial).toBe(true);
  await button(page, "Move down").first().click();
  await page.waitForTimeout(550);
  await expect(
    page.getByText("INCOMPLETE CONVERSATION", { exact: true }),
  ).toHaveCount(0);
  await button(page, "Analyze incomplete conversation").click();
  await expect(
    page.getByText("INCOMPLETE CONVERSATION", { exact: true }),
  ).toBeVisible();
});
