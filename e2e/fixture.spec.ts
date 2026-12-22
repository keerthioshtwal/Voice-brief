import { test, expect } from "@playwright/test";
test.skip(
  process.env.WORKSPACE_FIXTURE !== "yes",
  "Dedicated loopback Supabase fixture build",
);
test("dashboard and editor with isolated HTTP doubles", async ({ page }) => {
  const uid = crypto.randomUUID(),
    client = crypto.randomUUID(),
    campaign = crypto.randomUUID(),
    now = new Date().toISOString();
  const rows: Record<string, unknown>[] = [];
  await page.route("http://127.0.0.1:55339/**", async (route) => {
    const req = route.request(),
      path = new URL(req.url()).pathname;
    const send = (json: unknown) =>
      route.fulfill({ json, headers: { "Access-Control-Allow-Origin": "*" } });
    const user = {
      id: uid,
      email: "fixture@example.invalid",
      aud: "authenticated",
      app_metadata: {},
      user_metadata: {},
      created_at: now,
    };
    if (path.includes("token"))
      return send({
        access_token: "fixture",
        refresh_token: "fixture",
        expires_in: 3600,
        user,
        token_type: "bearer",
      });
    if (path.endsWith("/user")) return send(user);
    if (path.endsWith("/projects")) {
      if (req.method() === "POST") {
        const row = {
          ...req.postDataJSON(),
          id: crypto.randomUUID(),
          revision: 1,
          updated_at: now,
          archived: false,
        };
        rows.push(row);
        return send(row);
      }
      return send(req.headers().accept?.includes("object") ? rows[2] : rows);
    }
    return send([]);
  });
  await page.route("**/api/vault?*", (r) => r.fulfill({ json: { uid } }));
  await page.goto("/workspace?mode=account");
  await page.getByLabel("Email").fill("fixture@example.invalid");
  await page.getByLabel("Password").fill("fixture-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByText("No matching briefs")).toBeVisible();
  rows.push(
    { id: client, kind: "client", name: "Example studio", archived: false },
    {
      id: campaign,
      parent: client,
      kind: "campaign",
      name: "Spring",
      archived: false,
    },
  );
  await page.getByText("Try the music reversal demo").click();
  await page.getByRole("button", { name: "Generate brief" }).click();
  await page.getByText("Save or export").click();
  await page.getByLabel("Campaign", { exact: true }).selectOption(campaign);
  await page.getByRole("button", { name: "Save revision" }).click();
  await expect(page.getByText("Revision 1 saved.")).toBeVisible();
  await page.goto("/workspace");
  await expect(
    page.getByText("Example studio / Spring", { exact: false }),
  ).toBeVisible();
  for (const width of [360, 390, 768, 1024, 1280, 1440]) {
    await page.setViewportSize({ width, height: 850 });
    if (width < 760) await page.getByLabel("Navigation").click();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({ path: "test-results/dashboard-" + width + ".png" });
    if (width < 760) await page.getByLabel("Navigation").click();
  }
  await page.getByPlaceholder("Search briefs or clients").fill("unmatched");
  await expect(page.getByText("No matching briefs")).toBeVisible();
  await page.getByPlaceholder("Search briefs or clients").fill("studio");
  await page.getByRole("link", { name: /Music reversal/ }).click();
  await expect(page.locator(".note")).toHaveCount(4);
  await page.goto("/workspace");
  await page.getByRole("button", { name: "Settings" }).click();
  await expect(page.getByText("Account and privacy")).toBeVisible();
});
