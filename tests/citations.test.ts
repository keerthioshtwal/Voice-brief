import { test, expect } from "vitest";
import { cite } from "../lib/citations";
const q = { question: "Price?", passages: ["Price 499", "Change it to 599"] };
test.each([[0], [1], [0, 1], [], [1, 1]].map((indices) => ({ indices })))(
  "only selected source indices %j",
  async ({ indices }) => {
    expect(
      (await cite(q, undefined, async () => JSON.stringify({ indices })))
        .indices,
    ).toEqual([...new Set(indices)]);
  },
);
test("nonexistent source", async () =>
  await expect(
    cite(q, undefined, async () => '{"indices":[2]}'),
  ).rejects.toThrow());
