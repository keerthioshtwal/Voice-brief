import { expect, test } from "vitest";
import { transform } from "../lib/transcriptModes";
const request = {
  mode: "English translation" as const,
  lines: ["Price 499 hi rakho."],
};
test.each([
  ["Price 499", 1, true],
  ["Price 599", 1, false],
  ["Price 499", 2, false],
  ["Price 499", 0, false],
] as const)("translation %s source %i", async (text, n, ok) => {
  const result = transform(request, undefined, async () =>
    JSON.stringify({ lines: [{ text, sources: [n] }] }),
  );
  if (ok) expect((await result).lines[0].text).toBe(text);
  else await expect(result).rejects.toThrow();
});
