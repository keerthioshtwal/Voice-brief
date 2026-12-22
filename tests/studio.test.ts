import { test, expect, vi } from "vitest";
import {
  item,
  proposal,
  videoTimes,
  overlaps,
  subtitles,
  searchScore,
  update,
  wall,
  bookSchema,
  example,
} from "../lib/studio";
import { calendar, readCalendar, publishEvent } from "../lib/calendar";
import { validateMedia } from "../lib/context/receipt";
const reference = "2026-12-22T10:00";
test.each([
  ["Tomorrow at 5 PM", "2026-12-23T17:00"],
  ["Friday at 12 pm", "2026-12-25T12:00"],
  ["today 12AM", "2026-12-22T00:00"],
  ["2027-01-02 21:00", "2027-01-02T21:00"],
  ["tomorrow at 4:30 pm", "2026-12-23T16:30"],
  ["today 8 am", "2026-12-22T08:00"],
  ["Monday at 4 PM", "2026-12-28T16:00"],
  ["tomorrow 09:30", "2026-12-23T09:30"],
  ["today at 13pm", ""],
  ["kal at 4 pm", ""],
  ["tomorrow morning", ""],
  ["Friday at 5 pm or 6 pm", ""],
  ["tomorrow or Friday 4pm", ""],
  ["2026-02-30 at 5 pm", ""],
  ["Tuesday 5 pm", ""],
  ["tomorrow 9:90pm", ""],
  ["tomorrow", ""],
  ["कल 5 pm", ""],
  ["next week at 5 pm", ""],
  ["Friday 9", ""],
])("deadline %s", (s, d) => expect(proposal(s, reference)).toBe(d));
test("missing message time", () =>
  expect(proposal("Tomorrow 4pm", "")).toBe(""));
test.each<[string, number[]]>([
  ["12th second pe logo hata do aur 25th second pe text bada", [12, 25]],
  ["Between 15 and 20 seconds", [15, 20]],
  ["first 3 seconds", [0, 3]],
  ["last 5 seconds", [25]],
  ["at 02:00", []],
  ["00:12", [12]],
  ["end card", []],
  ["starting mein", []],
  ["at 32 seconds", []],
  ["12 सेकंड", [12]],
])("creative %s", (s, x) => expect(videoTimes(s, 30)).toEqual(x));
test.each([
  "499",
  "₹599",
  "Hindi",
  "Nike",
  "संगीत",
  "தமிழ்",
  "ನಮಸ್ಕಾರ",
  "మంచి",
  "ગુજરાતી",
  "বাংলা",
])("search %s", (q) => {
  expect(searchScore(q, "Product " + q)).toBeGreaterThan(0);
  expect(searchScore(q, "Brand")).toBe(0);
});
test("no numeric substitution", () =>
  expect(searchScore("price 499", "price 599")).toBe(0));
test("project data validates", () =>
  expect(bookSchema.parse(example()).projects).toHaveLength(1));
test("ICS exports escaped Unicode, round trips, and deduplicates", () => {
  const row = { ...item("हिंदी, test;\n" + "long ".repeat(40)), due: reference };
  const data = calendar([row]);
  expect(data.split("\r\n").every((l) => Buffer.byteLength(l) <= 75)).toBe(
    true,
  );
  const r = readCalendar(data, [], "");
  expect(r.rows[0]).toMatchObject({ due: reference, title: row.title });
  expect(readCalendar(data, r.rows, "").rows).toEqual([]);
  expect(readCalendar(data, [row], "").rows).toEqual([]);
});
test("no recurrence expansion", () => {
  const row = { ...item("x"), due: reference };
  expect(
    readCalendar(
      calendar([row]).replace("SUMMARY", "RRULE:FREQ=DAILY\r\nSUMMARY"),
      [],
      "",
    ).skipped,
  ).toBe(1);
});
test("moved deadlines clear old reminders", () => {
  const a = { ...item("a"), due: reference, snooze: reference },
    b = { ...item("b"), due: "2026-12-22T10:29" };
  expect(overlaps(a, b)).toBe(true);
  const moved = update(a, { due: "2026-12-22T09:59" });
  expect(moved.snooze).toBe("");
  expect(moved.history).toHaveLength(1);
  expect(overlaps(moved, b)).toBe(false);
});
test("adapter requires confirmation", async () => {
  const create = vi.fn().mockResolvedValue("ok"),
    a = { ...item("a"), due: reference };
  await expect(publishEvent(a, false, { create })).rejects.toThrow();
  expect(create).not.toHaveBeenCalled();
  expect(await publishEvent(a, true, { create })).toBe("ok");
});
test("SRT refuses unavailable timing", () => {
  const v = { startMs: 0, endMs: 1000, text: "Hi" };
  expect(subtitles([v])).toContain("00:00:01,000");
  expect(subtitles([v, v])).toBe("");
  expect(subtitles([{ ...v, startMs: null }])).toBe("");
});
test("text has no audio timestamp or bytes", () => {
  const n = {
    id: "x",
    revision: 1,
    speaker: "",
    seconds: 0,
    receipt: "",
    bytes: 0,
    segments: [{ id: "s", text: "a", edited: false }],
  };
  const s = { notes: [n], confirmed: true, partial: false };
  validateMedia(s);
  n.bytes = 1;
  expect(() => validateMedia(s)).toThrow();
});
test("local wall clock round trip", () =>
  expect(wall(new Date(reference))).toBe(reference));
