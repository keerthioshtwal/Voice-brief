import { it, expect, vi, afterEach } from "vitest";
import { transcriber, generate } from "../lib/provider";
import { samples } from "../lib/samples";
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
it("official SDK serializes WAV and reviewed JSON separately against a mocked transport", async () => {
  vi.stubEnv("GEMINI_API_KEY", "offline-test");
  const requests: string[] = [];
  const sample = samples[1];
  const { review, tasks, ...rest } = sample.brief;
  expect(review).toEqual([]);
  const answers = [
    {
      language: "Hinglish",
      segments: [
        { text: sample.transcript.segments[0].text, startMs: 0, endMs: 800 },
      ],
    },
    {
      ...rest,
      tasks: tasks.map(({ instruction, category, evidence }) => ({
        instruction,
        category,
        evidence,
      })),
    },
  ];
  vi.stubGlobal("fetch", async (_: unknown, init: RequestInit) => {
    requests.push(String(init.body));
    return Response.json({
      candidates: [
        {
          content: {
            role: "model",
            parts: [{ text: JSON.stringify(answers.shift()) }],
          },
          finishReason: "STOP",
        },
      ],
    });
  });
  const transcript = await transcriber().transcribe(Buffer.alloc(32044));
  const brief = await generate({ segments: transcript.segments });
  expect(brief).toMatchObject({
    approvalStatus: "conditional_approval",
    review: [],
  });
  expect(requests[0]).toContain("audio/wav");
  expect(requests[1]).not.toContain("inlineData");
  expect(requests[1]).toContain("responseJsonSchema");
});
