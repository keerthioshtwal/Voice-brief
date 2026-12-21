import { expect, test } from "vitest";
import { Scores, distance, normalize } from "../evaluation/metrics";
test("Hindi numbers, changed negation and missing denominators", () => {
  expect(normalize("कीमत ४९९।")).toBe("कीमत 499");
  expect(distance(["do", "not", "post"], ["do", "post"])).toBe(1);
  const s = new Scores();
  expect(s.report().falseApproval).toBeNull();
  s.speech(
    {
      sequence: 1,
      speaker: "A",
      transcript: "पोस्ट मत करना 499",
      dates: ["499"],
    },
    "पोस्ट करना 599",
  );
  expect(s.report()).toMatchObject({
    numbers: 0,
    negation: 0,
    dates: 0,
    wer: 0.5,
  });
});
