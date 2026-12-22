import { it, expect, vi, afterEach } from "vitest";
import { POST } from "../app/api/[action]/route";
import { tone } from "./fixture";
import { limits } from "../lib/limits";
import { receipt } from "../lib/context/receipt";
import type { Note } from "../lib/context/model";
function send(action: string, data: Uint8Array, siblings: unknown[] = []) {
  return POST(
    new Request("http://localhost/api/" + action, {
      method: "POST",
      headers: { "x-voicebrief": "1", "x-siblings": JSON.stringify(siblings) },
      body: new Uint8Array(data),
    }),
    { params: Promise.resolve({ action }) },
  );
}
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
const analyze = (notes: Note[]) =>
  send(
    "conversation",
    Buffer.from(JSON.stringify({ confirmed: true, partial: false, notes })),
  );
it("server rejects aggregate overflow at preview", async () => {
  const siblings = Array(4).fill({
    bytes: 1,
    seconds: 300,
    receipt: receipt(1, 300),
  });
  expect((await send("preview", tone(), siblings)).status).toBe(400);
});
it("too many siblings for transcription", async () =>
  expect(
    (
      await send(
        "transcribe",
        tone(),
        Array(limits.notes).fill({ bytes: 1, seconds: 0, receipt: "" }),
      )
    ).status,
  ).toBe(400));
it("server previews and official SDK mocked transport preserve source identities", async () => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("GUEST_AI", "yes");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
  const notes: Note[] = [];
  const texts = ["Music kam karo.", "Actually music original rakho."];
  for (const [i, text] of texts.entries()) {
    const audio = tone("ogg", i + 1);
    const r = await send(
      "preview",
      audio,
      notes.map(({ bytes, seconds, receipt }) => ({ bytes, seconds, receipt })),
    );
    expect(r.status).toBe(200);
    notes.push({
      id: "n" + i,
      speaker: "Client",
      bytes: audio.length,
      seconds: ((await r.arrayBuffer()).byteLength - 44) / 32000,
      receipt: r.headers.get("x-receipt")!,
      revision: 1,
      segments: [{ id: "seg_1", text, edited: false }],
    });
  }
  vi.stubEnv("GEMINI_API_KEY", "");
  vi.stubEnv("geminiapikey", "stub");
  const answers: unknown[] = texts.map((quote, i) => ({
    statements: [
      {
        quote,
        segmentId: "seg_1",
        kind: i ? "keep" : "edit",
        category: "audio",
        subject: "music",
        action: i ? "original" : "lower",
        scope: "creative",
        asset: "current",
        version: "current",
        instruction: i ? "Keep the music unchanged." : "Lower music volume.",
        explicitCorrection: !!i,
      },
    ],
  }));
  answers.push({ links: [{ earlier: "a0", later: "a1", type: "reversal" }] });
  vi.stubGlobal("fetch", async () =>
    Response.json({
      candidates: [
        {
          content: {
            role: "model",
            parts: [{ text: JSON.stringify(answers.shift()) }],
          },
          finishReason: "STOP",
        },
      ],
    }),
  );
  const res = await analyze(notes);
  expect(res.status).toBe(200);
  expect(await res.json()).toMatchObject({
    atoms: [
      { recordingId: "n0", status: "withdrawn" },
      { recordingId: "n1", status: "active" },
    ],
    conflicts: [{ type: "reversal" }],
  });
  notes[0].seconds += 1;
  expect((await analyze(notes)).status).toBe(400);
});
