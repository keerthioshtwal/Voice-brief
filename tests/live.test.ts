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
import { analyze } from "../lib/context/pipeline";
import { demoNotes, demos } from "../lib/context/demos";
import { derive } from "../lib/context/brief";
it.skipIf(process.env.RUN_LIVE !== "yes")(
  "opt-in live multi-note music reversal",
  async () => {
    const result = await analyze({
      confirmed: true,
      partial: false,
      notes: demoNotes(demos[0]),
    });
    const { work, decision } = derive(result, []);
    expect(work.filter((x) => !x.keep)).toHaveLength(2);
    expect(work.some((x) => x.keep)).toBe(true);
    expect(
      result.conflicts.some(
        (x) => x.type === "reversal" && x.status === "resolved",
      ),
    ).toBe(true);
    expect(decision.overall).toBe("conditional_approval");
  },
  160000,
);
