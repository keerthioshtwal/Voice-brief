import { test, expect } from "@playwright/test";
import { tone } from "../tests/fixture";
test("unpunctuated dictation keeps all three edits offline", async ({
  page: p,
}) => {
  await p.route("**/api/generate-brief", (r) => r.abort());
  await p.goto("/");
  await p.getByText("Paste feedback", { exact: true }).click();
  await p
    .getByLabel("Client feedback")
    .fill(
      "To the given real I want you to reduce the size of the logo make the colors brighter and add a transition in the middle.",
    );
  await p.getByText("Add text note").click();
  await p.getByText("Generate brief").click();
  await expect(p.locator(".instruction")).toHaveCount(3);
});
test("device speech starts and stops without the Windows endpoint", async ({
  page: p,
}) => {
  await p.route("**/api/speech", (r) => r.abort());
  await p.goto("/");
  if (!(await p.locator(".rail").isVisible()))
    await p.locator(".mobilebar").click();
  await p
    .locator(".rail")
    .getByRole("button", { name: "Text to voice", exact: true })
    .click();
  await expect(
    p.getByText("Play voice message", { exact: true }),
  ).toBeVisible();
  await p
    .getByLabel("Voice message")
    .fill(
      "Please check the title and the colours before sending the final video.",
    );
  await p
    .getByText("Play voice message", { exact: true })
    .click({ timeout: 10000 });
  await expect
    .poll(() => p.evaluate(() => speechSynthesis.speaking))
    .toBe(true);
  await p.getByText("Stop playback", { exact: true }).click();
  await expect
    .poll(() => p.evaluate(() => speechSynthesis.speaking))
    .toBe(false);
  if (
    process.platform === "win32" &&
    ["localhost", "127.0.0.1"].includes(new URL(p.url()).hostname)
  ) {
    await p.getByText("Use Windows audio export", { exact: true }).click();
    await expect(p.getByText(/Windows export unavailable/)).toBeVisible();
    await expect(p.getByLabel("Voice message")).toHaveValue(
      /^Please check the title/,
    );
    await expect(
      p.getByText("Play voice message", { exact: true }),
    ).toBeEnabled();
  }
});
test("recorded three-edit brief works without an AI generation request", async ({
  page: p,
}) => {
  const text =
    "To the given reel, I want you to reduce the size of the logo, make the colors brighter and add a transition in the middle.";
  let requests = 0;
  await p.route("**/api/generate-brief", (r) => {
    requests++;
    return r.fulfill({ status: 504 });
  });
  await p.route("**/api/transcribe", (r) =>
    r.fulfill({
      json: {
        language: "English",
        durationSeconds: 2,
        segments: [{ id: "seg_1", text, startMs: 0, endMs: 1900 }],
      },
    }),
  );
  await p.goto("/");
  await p
    .getByLabel("Choose audio")
    .setInputFiles({ name: "note.ogg", mimeType: "audio/ogg", buffer: tone() });
  await p.getByText("Transcribe audio").click();
  await p.getByText("Generate brief").click();
  await expect(p.locator(".instruction")).toHaveCount(3);
  await expect(p.locator(".instruction").nth(0)).toContainText(
    "Reduce the size of the logo",
  );
  await expect(p.locator(".instruction").nth(1)).toContainText(
    "Make the colors brighter",
  );
  await expect(p.locator(".instruction").nth(2)).toContainText(
    "Add a transition in the middle",
  );
  expect(requests).toBe(0);
});
test("gateway timeout preserves source and manual review", async ({
  page: p,
}) => {
  await p.route("**/api/generate-brief", (r) =>
    r.fulfill({ status: 504, body: "gateway timeout" }),
  );
  await p.goto("/");
  await p.getByText("Paste feedback", { exact: true }).click();
  await p
    .getByLabel("Client feedback")
    .fill("Move the cat to the right.\nDo not publish.");
  await p.getByText("Add text note").click();
  await p.getByText("Generate brief").click();
  await expect(p.getByText(/AI could not finish/)).toBeVisible();
  await p.getByText("Build a checklist without AI").click();
  await p.getByRole("checkbox", { name: /Move the cat/ }).check();
  await p.getByText("Create checklist from selection").click();
  await expect(p.locator(".instruction")).toHaveCount(1);
  await expect(p.locator(".instruction")).toContainText("Move the cat");
  await expect(p.getByText(/Manually selected lines/)).toBeVisible();
});
