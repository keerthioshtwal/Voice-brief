import { expect, test } from "vitest";
import { invalidateSources } from "../lib/retention";
import { empty, item } from "../lib/studio";
test("forgetting a recording removes quotations, old reviews and reminders while preserving confirmed time", () => {
  const b = empty(),
    id = crypto.randomUUID();
  b.briefs.push({
    id,
    project: "",
    title: "fixture",
    body: "restricted test quote",
    reply: "",
    sources: ["note"],
    created: "",
    conflicts: 0,
  });
  b.items.push(
    {
      ...item("restricted test quote"),
      source: "restricted test quote",
      origin: "note",
      due: "2026-12-22T14:30",
      snooze: "later",
      lead: 30,
    },
    { ...item("Edit"), origin: id + ":work", proof: "restricted test quote" },
  );
  expect(invalidateSources(b, ["unrelated"])).toBe(b);
  const next = invalidateSources(b, ["note"]);
  expect(JSON.stringify(next)).not.toContain("restricted test quote");
  expect(next.briefs).toHaveLength(0);
  expect(next.items[0]).toMatchObject({
    state: "Needs review",
    due: "2026-12-22T14:30",
    invalidated: true,
    lead: -1,
    snooze: "",
  });
  expect(next.items[1].invalidated).toBe(true);
});
