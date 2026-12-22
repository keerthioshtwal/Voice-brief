import { test, expect } from "@playwright/test";
import { samples } from "../lib/samples";
test("direct voice reply link exposes MP3 controls on mobile", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto("/?voice-reply=1");
  await expect(
    page.getByRole("heading", { name: "Send a voice reply" }),
  ).toBeInViewport();
  await expect(
    page.getByRole("button", { name: "Generate MP3" }),
  ).toBeInViewport();
});
import { encodeAudio } from "../lib/opus";
for (const canShare of [true, false])
  test(
    "review and download voice reply, file sharing " + canShare,
    async ({ page: p }) => {
      await p.setViewportSize({ width: canShare ? 390 : 1280, height: 900 });
      await p.addInitScript((enabled) => {
        Object.defineProperty(navigator, "canShare", { value: () => enabled });
        Object.defineProperty(navigator, "share", {
          value: async (data: ShareData) => {
            document.title = data.files![0].name + " " + data.files![0].size;
          },
        });
      }, canShare);
      const mp3 = Buffer.from(
        await (
          await encodeAudio(
            Buffer.alloc(48000),
            new AbortController().signal,
            "mp3",
          )
        ).arrayBuffer(),
      );
      let posted;
      await p.route("**/api/voice-reply", (r) => {
        posted = r.request().postDataJSON();
        return r.fulfill({ contentType: "audio/mpeg", body: mp3 });
      });
      await p.goto("/");
      await p.getByText("Try sample").click();
      await p.getByText(samples[2].name).click();
      await p.getByText("Generate brief").click();
      await p.getByText("Voice reply", { exact: true }).click();
      const text = p.getByLabel("Voice message", { exact: true });
      await expect(text).not.toHaveValue("");
      await text.fill("धन्यवाद।");
      await p.getByLabel("Reply language").selectOption("Hindi");
      await p.getByLabel("Reply voice").selectOption("Puck");
      await p.getByText("Generate MP3", { exact: true }).click();
      const save = p.getByText("Download MP3", { exact: true });
      await expect(save).toBeDisabled();
      expect(posted).toEqual({
        text: "धन्यवाद।",
        voice: "Puck",
        language: "Hindi",
      });
      await p
        .getByLabel("Voice reply preview")
        .evaluate((a) => (a as HTMLAudioElement).play());
      await expect(save).toBeEnabled();
      const download = p.waitForEvent("download");
      await save.click();
      expect((await download).suggestedFilename()).toBe("voice-reply.mp3");
      const share = p.getByRole("button", { name: /Share via WhatsApp/ });
      if (canShare) {
        await share.click();
        await expect(p).toHaveTitle("voice-reply.mp3 " + mp3.length);
      } else await expect(share).toHaveCount(0);
      expect(
        await p.evaluate(
          () => document.documentElement.scrollWidth - innerWidth,
        ),
      ).toBeLessThanOrEqual(0);
      await text.fill("Revised");
      await expect(save).toHaveCount(0);
    },
  );
