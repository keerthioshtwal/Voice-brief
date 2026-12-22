import { test, expect } from "@playwright/test";
test("rounds, separate version decisions and planner export", async ({
  page: p,
}) => {
  p.on("dialog", (d) => d.accept());
  const go = (name: string) =>
    p.locator(".rail").getByRole("button", { name, exact: true }).click();
  const button = (name: string) => p.getByRole("button", { name, exact: true });
  await p.goto("/");
  await go("Clients");
  await p.getByPlaceholder("Client name").fill("Fixture brand");
  await button("Create client").click();
  await go("Projects");
  await p.getByLabel("Project client").selectOption({ label: "Fixture brand" });
  await p.getByPlaceholder("Campaign / project name").fill("Winter");
  await button("Create project").click();
  await p.getByText(/Scope and revision rounds/).click();
  await p.getByLabel("Included rounds").fill("1");
  await button("Complete round").click();
  await expect(p.getByText(/Included rounds exhausted/)).toBeVisible();
  for (const [version, choice] of [
    ["v1", "Creative approved"],
    ["v1", "Publishing permitted"],
    ["v2", "Changes requested"],
  ]) {
    await p.getByPlaceholder("Creative version").fill(version);
    await p.getByLabel("Approval assessment").selectOption(choice);
    await p
      .getByPlaceholder("Speaker and supporting quote")
      .fill("Test producer · " + choice);
    await button("Record decision").click();
  }
  await expect(p.getByText("Version v2 · Publishing not stated")).toBeVisible();
  await go("Settings");
  await p.getByLabel("File passphrase").fill("local-only synthetic fixture");
  const pending = p.waitForEvent("download");
  await button("Download planner").click();
  const file = await pending;
  await button("Clear session planner").click();
  await p.getByLabel("Existing planner").setInputFiles(await file.path());
  await p.getByLabel("File passphrase").fill("local-only synthetic fixture");
  await button("Restore planner").click();
  await expect(p.getByText("Planner restored.")).toBeVisible();
  await go("Projects");
  await expect(p.getByText("Version v2 · Publishing not stated")).toBeVisible();
});
test("reminders, calendar filters and schedule changes", async ({
  page: p,
}) => {
  p.on("dialog", (d) => d.accept());
  const button = (name: string) => p.getByRole("button", { name, exact: true });
  await p.goto("/");
  await p.locator(".rail").getByText("Calendar").click();
  await p.getByPlaceholder("Event title").fill("Fixture deadline");
  await p.locator('input[type="datetime-local"]').fill("2024-02-03T15:00");
  await p.getByLabel(/Reminder \(minutes/).fill("10");
  await button("Confirm event").click();
  await p.getByText("Filter calendar").click();
  await p
    .locator("details")
    .getByRole("combobox", { name: "Priority", exact: true })
    .selectOption("High");
  await expect(p.getByText(/No confirmed events/)).toBeVisible();
  await button("Reminders").click();
  await button("Snooze 10 min").click();
  await expect(button("Dismiss")).toHaveCount(0);
  await p.locator(".rail").getByText("Calendar").click();
  await button("Edit").click();
  await p.locator('input[type="datetime-local"]').fill("2030-01-01T11:00");
  await button("Save changes").click();
  await expect(p.getByText("Schedule history")).toBeVisible();
  await button("Week").click();
  await button("Next").click();
  await expect(p.locator(".dates button")).toHaveCount(7);
});
test("alternate transcript view stays separate from pasted evidence", async ({
  page: p,
}) => {
  p.on("dialog", (d) => d.accept());
  await p.route("**/api/transcript-view", (r) =>
    r.fulfill({ json: { lines: [{ text: "Keep 499", sources: [1] }] } }),
  );
  await p.goto("/");
  await p.getByText("Paste feedback", { exact: true }).click();
  await p.getByLabel("Client feedback").fill("499 hi rakho");
  await p.getByText("Add text note").click();
  await p.getByText("Find & export transcript").click();
  await p.getByLabel("Alternate view").selectOption("English translation");
  await p.getByText("Generate view with Gemini").click();
  await expect(p.getByText("Keep 499 [1]")).toBeVisible();
  await p.getByLabel("Find words").fill("499");
  await expect(p.locator("mark")).toHaveText("499");
});
