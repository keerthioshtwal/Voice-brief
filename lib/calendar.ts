import { item, wall, validDate, type Item } from "./studio";
const utc = (d: Date) =>
  d.toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
const escape = (s: string) =>
  s
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/[;,]/g, (c) => "\\" + c);
function fold(s: string) {
  let line = "",
    output = "";
  for (const c of s) {
    if (new TextEncoder().encode(line + c).length > 75) {
      output += line + "\r\n";
      line = " ";
    }
    line += c;
  }
  return output + line;
}
export function calendar(items: Item[]) {
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//VoiceBrief//Agenda//EN",
    ...items
      .filter((t) => validDate(t.due))
      .flatMap((t) => [
        "BEGIN:VEVENT",
        "UID:" + escape(t.id) + "@voicebrief",
        "DTSTAMP:" + utc(new Date()),
        "DTSTART:" + utc(new Date(t.due)),
        "DTEND:" + utc(new Date(+new Date(t.due) + 60000 * t.minutes)),
        "SUMMARY:" + escape(t.title),
        "END:VEVENT",
      ]),
    "END:VCALENDAR",
    "",
  ]
    .map(fold)
    .join("\r\n");
}
function timestamp(s: string) {
  const m = s.match(/^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)00Z$/);
  if (!m) return NaN;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]));
  return Number.isFinite(+d) && utc(d) === s && +new Date(wall(d)) === +d
    ? +d
    : NaN;
}
export function readCalendar(input: string, existing: Item[], project: string) {
  const rows: Item[] = [];
  let skipped = 0;
  if (input.length > 500000 || !input.includes("BEGIN:VCALENDAR"))
    throw Error("Choose an ICS file under 500 KB.");
  for (const match of input
    .replace(/\r?\n[ \t]/g, "")
    .matchAll(/BEGIN:VEVENT\r?\n([\s\S]*?)END:VEVENT/g)) {
    const lines = match[1].split(/\r?\n/);
    const get = (name: string) =>
      lines.find((l) => l.startsWith(name + ":"))?.slice(name.length + 1) || "";
    const uid = get("UID"),
      start = timestamp(get("DTSTART")),
      duration = (timestamp(get("DTEND")) - start) / 60000,
      title = get("SUMMARY").replace(/\\([\\;,n])/g, (_, c) =>
        c === "n" ? "\n" : c,
      );
    if (
      !uid ||
      !title.trim() ||
      !Number.isFinite(duration) ||
      duration < 1 ||
      duration > 1440 ||
      lines.some((l) => /^(RRULE|RECURRENCE-ID|STATUS:CANCELLED)/.test(l)) ||
      [...existing, ...rows].some(
        (t) =>
          uid === t.id + "@voicebrief" ||
          t.origin === "ics:" + uid ||
          (t.title === title && +new Date(t.due) === start),
      )
    ) {
      skipped++;
      continue;
    }
    rows.push({
      ...item(title, project, "Meeting"),
      origin: "ics:" + uid,
      due: wall(new Date(start)),
      minutes: duration,
    });
  }
  return { rows, skipped };
}
export interface ExternalCalendar {
  create: (entry: Item) => Promise<string>;
}
export async function publishEvent(
  entry: Item,
  confirmed: boolean,
  adapter?: ExternalCalendar,
) {
  if (!adapter || !confirmed || !validDate(entry.due))
    throw Error("Connection and explicit confirmation required.");
  return adapter.create(entry);
}
