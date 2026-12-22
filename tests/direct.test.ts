import { it, expect } from "vitest";
import { directEdits, selectedEdits } from "../lib/context/direct";
import { derive } from "../lib/context/brief";
import { snapshot } from "../lib/context/model";
function input(text: string) {
  return snapshot.parse({
    partial: false,
    confirmed: false,
    notes: [
      {
        id: "n",
        speaker: "client",
        revision: 1,
        bytes: 0,
        seconds: 0,
        receipt: "",
        segments: [{ id: "s", text, edited: false }],
      },
    ],
  });
}
it.each([
  "To the given reel, I want you to reduce the size of the logo, make the colors brighter and add a transition in the middle.",
  "To the given real I want you to reduce the size of the logo make the colors brighter and add a transition in the middle.",
])("keeps three adjacent edits and exact supporting phrases: %s", (text) => {
  const a = directEdits(input(text))!;
  expect(a.atoms.map((x) => x.subject)).toEqual([
    "logo_size",
    "colour",
    "transition",
  ]);
  for (const x of a.atoms) expect(text).toContain(x.quote);
  expect(derive(a, []).decision.overall).toBe("changes_requested");
});
it.each([
  "Do not reduce the logo",
  "Reduce the logo, actually leave it alone",
  "Add a transition and publish it",
  "Make the logo smaller?",
  "Increase logo size and reduce logo size",
  "If approved, lower the music",
  "Logo chhota mat karo",
  "Make the colors brighter and change the price to 499",
])("defers complex instruction %s", (text) =>
  expect(directEdits(input(text))).toBeUndefined(),
);
it("manual choice never grants permission", () => {
  const a = selectedEdits(input("Approved, post it"), ["n:s"]);
  expect(derive(a, []).decision.publishing).not.toBe("explicitly_allowed");
  expect(derive(a, []).decision.overall).not.toBe("approved");
  expect(a.alerts.length).toBeGreaterThan(0);
});
