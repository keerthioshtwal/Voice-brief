import { z } from "zod";
export const stages = [
  "To do",
  "In progress",
  "Waiting for client",
  "Blocked",
  "Completed",
  "Needs review",
] as const;
export const priorities = ["Urgent", "High", "Medium", "Low"] as const;
const id = z.string().min(1).max(100),
  text = z.string().max(60000);
const client = z.object({
  id,
  name: text,
  color: z.string().regex(/^#[0-9a-f]{6}$/i),
  brand: text,
  avoid: text,
  archived: z.boolean(),
  sources: z.array(z.object({ id, name: text, text })),
});
const project = z.object({
  id,
  client: id,
  name: text,
  archived: z.boolean(),
  approval: text,
  scope: text.optional(),
  included: z.number().int().nonnegative().optional(),
  rounds: z.number().int().nonnegative().optional(),
  rate: text.optional(),
  version: text.optional(),
  publishing: text.optional(),
  evidence: text,
  history: z.array(text),
});
export const itemSchema = z.object({
  id,
  project: text,
  title: text,
  kind: z.enum([
    "Task",
    "Meeting",
    "Delivery",
    "Follow-up",
    "Publishing",
    "Review",
    "Reminder",
  ]),
  state: z.enum(stages),
  priority: z.enum(priorities),
  role: text,
  minutes: z.number().int().min(1).max(1440),
  due: z.string().refine((s) => !s || validDate(s)),
  lead: z.number().int().min(-1).max(43200),
  snooze: text,
  source: text,
  origin: text,
  history: z.array(text),
  marker: z.number().nonnegative().optional(),
  invalidated: z.boolean().optional(),
  review: text,
  proof: text,
});
export const bookSchema = z.object({
  clients: z.array(client),
  projects: z.array(project),
  items: z.array(itemSchema),
  capacity: z.number().min(1).max(24),
  name: text,
  briefs: z.array(
    z.object({
      id,
      project: text,
      title: text,
      body: text,
      reply: text,
      created: text,
      conflicts: z.number(),
      sources: z.array(id),
      citations: z
        .array(
          z.object({
            recording: id,
            segment: id,
            label: text,
            text,
            ms: z.number().nullable(),
          }),
        )
        .optional(),
    }),
  ),
});
export type Book = z.infer<typeof bookSchema>;
export type Item = z.infer<typeof itemSchema>;
export function empty(): Book {
  return {
    name: "",
    capacity: 7,
    clients: [],
    projects: [],
    items: [],
    briefs: [],
  };
}
export function item(
  title: string,
  project = "",
  kind: Item["kind"] = "Task",
): Item {
  return {
    id: crypto.randomUUID(),
    project,
    title,
    kind,
    state: "To do",
    priority: "Medium",
    role: "",
    minutes: 30,
    due: "",
    lead: -1,
    snooze: "",
    source: "",
    origin: "",
    history: [],
    review: "",
    proof: "",
  };
}
export function dateKey(d = new Date()) {
  return [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join("-");
}
export const pad = (i: number) => String(i).padStart(2, "0");
export function wall(d: Date) {
  return dateKey(d) + "T" + pad(d.getHours()) + ":" + pad(d.getMinutes());
}
export function validDate(s: string) {
  const d = new Date(s);
  return Number.isFinite(+d) && wall(d) === s;
}
export function proposal(input: string, reference: string) {
  let line = input.toLowerCase();
  if (/\b(bhej|send|deliver|dena|karna)\b/.test(line))
    line = line.replace(
      /\bkal\s+(shaam|sham|subah)\s+(\d{1,2})\s*baje\b/,
      (_, period, hour) =>
        "tomorrow " + hour + (period === "subah" ? " am" : " pm"),
    );
  if (
    /\b(?:ist|utc|gmt|est|pst|cet|edt|pdt|cst|cancel|cancelled|don't|not|nahi)\b/.test(
      line,
    )
  )
    return "";
  if (
    /\b(kal|parso|yesterday|next week|maybe|morning|evening)\b|कल|परसों/.test(
      line,
    )
  )
    return "";
  const explicit = line.match(/\b\d{4}-\d\d-\d\d\b/g) || [];
  const relatives =
    line.match(
      /\b(today|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/g,
    ) || [];
  const times = [
    ...line.matchAll(
      /\b(\d{1,2})(?::(\d\d))?\s*(am|pm)\b|\b([01]\d|2[0-3]):([0-5]\d)\b/g,
    ),
  ];
  if (explicit.length + relatives.length !== 1 || times.length !== 1) return "";
  const [, hour, min, am, h24, m24] = times[0];
  if (am && (+hour < 1 || +hour > 12)) return "";
  let day = explicit[0];
  if (!day) {
    if (!validDate(reference)) return "";
    const d = new Date(reference),
      w = relatives[0]!,
      index = [
        "sunday",
        "monday",
        "tuesday",
        "wednesday",
        "thursday",
        "friday",
        "saturday",
      ].indexOf(w);
    const offset =
      w === "today" ? 0 : w === "tomorrow" ? 1 : (index + 7 - d.getDay()) % 7;
    if (index >= 0 && !offset) return "";
    d.setDate(d.getDate() + offset);
    day = dateKey(d);
  }
  const s =
    day +
    "T" +
    (h24 || pad((+hour % 12) + (am === "pm" ? 12 : 0))) +
    ":" +
    (m24 || min || "00");
  return validDate(s) ? s : "";
}
export function overlaps(a: Item, b: Item) {
  const t = +new Date(a.due),
    u = +new Date(b.due);
  return (
    a.id !== b.id &&
    a.state !== "Completed" &&
    b.state !== "Completed" &&
    t < u + b.minutes * 60000 &&
    u < t + a.minutes * 60000
  );
}
export function update(row: Item, fields: Partial<Item>): Item {
  const moved = fields.due !== undefined && fields.due !== row.due;
  const changed = fields.title !== undefined && fields.title !== row.title;
  return {
    ...row,
    ...fields,
    ...(moved || fields.state === "Completed" || fields.lead !== undefined
      ? { snooze: "" }
      : {}),
    ...(changed ? { review: "", proof: "", marker: undefined } : {}),
    history: [
      ...row.history,
      ...(moved
        ? [
            new Date().toISOString() +
              " · " +
              (row.due || "Unscheduled") +
              " → " +
              (fields.due || "Unscheduled"),
          ]
        : []),
    ],
  };
}
export function videoTimes(s: string, duration: number) {
  if (!Number.isFinite(duration) || duration <= 0) return [];
  const numerals = [
    "zero",
    "one",
    "two",
    "three",
    "four",
    "five",
    "six",
    "seven",
    "eight",
    "nine",
    "ten",
    "eleven",
    "twelve",
  ];
  s = s
    .replace(
      /\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b/gi,
      (w) => String(numerals.indexOf(w.toLowerCase())),
    )
    .replace(/\b\d{1,2}:\d\d\s*(?:am|pm)\b/gi, "");
  const units = "(seconds?|secs?|s|सेकंड)",
    markers: number[] = [];
  const matches = s.matchAll(
    new RegExp(
      "(?:between\\s+(\\d+)\\s+and\\s+(\\d+)\\s*" +
        units +
        "|(?:(first|last)\\s+)?(\\d+)(?:st|nd|rd|th)?\\s*" +
        units +
        "|\\b(\\d{1,3}):([0-5]\\d)\\b)",
      "gi",
    ),
  );
  for (const m of matches) {
    if (m[1]) {
      if (+m[1] < +m[2] && +m[2] <= duration) markers.push(+m[1], +m[2]);
      continue;
    }
    if (m[7]) markers.push(+m[7] * 60 + +m[8]);
    else if (m[4]?.toLowerCase() === "first") {
      if (+m[5] <= duration) markers.push(0, +m[5]);
    } else markers.push(m[4] ? duration - Number(m[5]) : Number(m[5]));
  }
  return [...new Set(markers.filter((t) => t >= 0 && t <= duration))];
}
export function searchScore(query: string, s: string) {
  const words = (v: string) =>
    v
      .normalize("NFKC")
      .toLowerCase()
      .match(/[\p{L}\p{M}\p{N}]+/gu) || [];
  const set = new Set(words(s));
  const terms = words(query).filter(
    (t) =>
      ![
        "the",
        "is",
        "what",
        "did",
        "a",
        "when",
        "was",
        "client",
        "to",
        "and",
      ].includes(t),
  );
  if (terms.some((t) => /\d/.test(t) && !set.has(t))) return 0;
  return terms.reduce((n, t) => n + Number(set.has(t)), 0);
}
export function subtitles(
  segments: { startMs: number | null; endMs: number | null; text: string }[],
) {
  function stamp(ms: number) {
    return new Date(ms).toISOString().slice(11, 23).replace(".", ",");
  }
  let end = 0;
  const parts = [];
  for (const s of segments) {
    if (
      s.startMs === null ||
      s.endMs === null ||
      s.startMs < end ||
      s.endMs <= s.startMs ||
      s.endMs >= 86400000
    )
      return "";
    end = s.endMs;
    parts.push(
      parts.length +
        1 +
        "\n" +
        stamp(s.startMs) +
        " --> " +
        stamp(end) +
        "\n" +
        s.text.replace(/[\r\n]+/g, " "),
    );
  }
  return parts.join("\n\n");
}
export function download(name: string, data: string | Blob) {
  const url = URL.createObjectURL(
    typeof data === "string"
      ? new Blob([data], { type: "text/plain;charset=utf-8" })
      : data,
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
export function example(): Book {
  const b = empty(),
    c = crypto.randomUUID(),
    p = crypto.randomUUID();
  b.clients.push({
    id: c,
    name: "GreenLeaf Organics",
    color: "#15805e",
    brand: "Forest green #15805E · Keep product names intact.",
    avoid: "100% guaranteed",
    archived: false,
    sources: [],
  });
  b.projects.push({
    id: p,
    client: c,
    name: "Summer Sale",
    archived: false,
    approval: "Pending",
    evidence: "",
    history: [],
  });
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(17, 0);
  b.items.push(
    {
      ...item("Check the date on the end card", p),
      source: "At 12 seconds, change the date to 18 June.",
      priority: "High",
      due: wall(d),
      lead: 60,
    },
    {
      ...item("Confirm creative approval", p, "Follow-up"),
      state: "Waiting for client",
    },
  );
  return b;
}
