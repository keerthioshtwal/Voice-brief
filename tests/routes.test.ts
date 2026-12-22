import { it, expect, vi, afterEach } from "vitest";
import { POST } from "../app/api/[action]/route";
import { tone } from "./fixture";
function send(action: string, data: Buffer, header = true) {
  return POST(
    new Request("http://localhost/api/" + action, {
      method: "POST",
      headers: header ? { "x-voicebrief": "1" } : {},
      body: new Uint8Array(data),
    }),
    { params: Promise.resolve({ action }) },
  );
}
afterEach(() => vi.unstubAllEnvs());
it("rejects invalid voice, language, blank and oversized replies before synthesis", async () => {
  const input = { voice: "Kore", language: "English", text: "Thank you" };
  for (const bad of [
    { voice: "unknown" },
    { language: "none" },
    { text: " " },
    { text: "a".repeat(1201) },
  ]) {
    expect(
      (
        await send(
          "voice-reply",
          Buffer.from(JSON.stringify({ ...input, ...bad })),
        )
      ).status,
    ).toBe(400);
  }
});
it("production AI is private by default and guest mode never overrides Supabase", async () => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("GEMINI_API_KEY", "stub");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
  vi.stubEnv("GUEST_AI", "");
  const attempt = async () =>
    (await send("conversation", Buffer.from("{}"))).status;
  expect(await attempt()).toBe(401);
  vi.stubEnv("GUEST_AI", "yes");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.invalid");
  expect(await attempt()).toBe(401);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
  for (let i = 0; i < 12; i++) expect(await attempt()).toBe(400);
  expect(await attempt()).toBe(429);
});
it("valid preview does not require credentials", async () => {
  vi.stubEnv("GEMINI_API_KEY", "");
  const result = await send("preview", tone());
  expect(result.headers.get("content-type")).toBe("audio/wav");
  expect(Buffer.from(await result.arrayBuffer()).toString("ascii", 0, 4)).toBe(
    "RIFF",
  );
});
it("wrong header", async () =>
  expect((await send("preview", Buffer.alloc(0), false)).status).toBe(403));
it("missing live key preserves safe error", async () => {
  vi.stubEnv("GEMINI_API_KEY", "");
  const r = await send("transcribe", tone());
  expect(r.status).toBe(503);
  expect(await r.text()).toContain("GEMINI_API_KEY");
});
it("malformed extraction body", async () =>
  expect((await send("generate-brief", Buffer.from("bad"))).status).toBe(400));
it("duplicate ID", async () => {
  const s = { id: "seg_1", text: "hello" };
  expect(
    (
      await send(
        "generate-brief",
        Buffer.from(JSON.stringify({ segments: [s, s] })),
      )
    ).status,
  ).toBe(400);
});
it("JSON byte limit", async () =>
  expect((await send("generate-brief", Buffer.alloc(160001))).status).toBe(
    413,
  ));
