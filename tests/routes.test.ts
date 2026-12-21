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
