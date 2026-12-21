import { it, expect } from "vitest";
import examples from "./evaluation.json";
import { generate } from "../lib/provider";
it.skipIf(process.env.RUN_LIVE !== "yes")(
  "opt-in synthetic extraction smoke test",
  async () => {
    const b = await generate({
      segments: [{ id: "seg_1", text: String(examples[1][0]) }],
    });
    expect(b).toMatchObject({
      approvalStatus: "conditional_approval",
      review: [],
    });
  },
  130000,
);
