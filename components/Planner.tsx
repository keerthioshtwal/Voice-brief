import { useState, type Dispatch, type SetStateAction } from "react";
import type { Suggestion } from "./Studio";
import {
  type Book,
  type Item,
  item,
  stages,
  priorities,
  proposal as parse,
  overlaps,
  download,
  dateKey,
  validDate,
  wall,
  itemSchema,
} from "../lib/studio";
import { calendar, readCalendar } from "../lib/calendar";
type Props = {
  b: Book;
  set: Dispatch<SetStateAction<Book>>;
  pid: string;
  change: (id: string, x: Partial<Item>) => void;
  proposal?: Suggestion;
  clear: () => void;
  calendarView: boolean;
};
const localDay = (day: string, n: number) => {
  const d = new Date(day + "T12:00");
  d.setDate(d.getDate() + n);
  return dateKey(d);
};
export function Planner({
  b,
  set,
  pid,
  change,
  proposal,
  clear,
  calendarView: cal,
}: Props) {
  const [view, mode] = useState("Agenda"),
    [day, date] = useState(() => dateKey()),
    [filter, status] = useState(""),
    [message, say] = useState(""),
    [selected, check] = useState<string[]>([]),
    [draft, edit] = useState<Item>(() => ({
      ...item(
        proposal?.text.slice(0, 140) || "",
        pid,
        cal ? "Meeting" : "Task",
      ),
      source: proposal?.text || "",
      origin: proposal?.id || "",
      due: proposal ? parse(proposal.text, proposal.reference) : "",
    }));
  const [reference, stamp] = useState(
    proposal?.reference?.includes("T") ? proposal.reference : "",
  );
  const [clientFilter, clientChoice] = useState(""),
    [projectFilter, projectChoice] = useState(""),
    [priority, rank] = useState(""),
    [kind, category] = useState(""),
    [hide, hideDone] = useState(false);
  function step(n: number) {
    const d = new Date(first + "T12:00");
    if (view === "Month") d.setMonth(d.getMonth() + n);
    else d.setDate(d.getDate() + n * (view === "Week" ? 7 : 1));
    if (view === "Agenda" || view === "Upcoming") mode("Day");
    date(dateKey(d));
  }
  const first =
    view === "Month"
      ? day.slice(0, 7) + "-01"
      : view === "Week"
        ? localDay(day, -((new Date(day + "T12:00").getDay() + 6) % 7))
        : day;
  const length =
    view === "Month"
      ? new Date(+day.slice(0, 4), +day.slice(5, 7), 0).getDate()
      : view === "Week"
        ? 7
        : 1;
  const days = Array.from({ length }, (_, i) => localDay(first, i));
  const rows = b.items.filter((t) =>
    cal
      ? t.due &&
        (!hide || t.state !== "Completed") &&
        (!priority || t.priority === priority) &&
        (!kind || t.kind === kind) &&
        (!projectFilter || t.project === projectFilter) &&
        (!clientFilter ||
          b.projects.some(
            (p) => p.client === clientFilter && p.id === t.project,
          )) &&
        (view === "Agenda" ||
          (view === "Upcoming"
            ? t.due >= wall(new Date()) && t.state !== "Completed"
            : days.includes(t.due.slice(0, 10))))
      : !filter || filter === t.state,
  );
  if (cal) rows.sort((a, c) => a.due.localeCompare(c.due));
  const warnings = b.items.filter((t) => overlaps(t, draft));
  function commit(t: Item) {
    if (
      !itemSchema.safeParse(t).success ||
      !t.title.trim() ||
      (cal && !validDate(t.due))
    )
      return say("Check the title, local date and duration.");
    if (
      b.items.some(
        (r) =>
          r.id !== t.id &&
          r.project === t.project &&
          ((r.due === t.due &&
            r.title.toLowerCase() === t.title.toLowerCase()) ||
            (t.origin && t.origin === r.origin && !!r.due)),
      )
    )
      return say("Already linked. Edit the existing commitment.");
    if (
      t.due &&
      !confirm(
        "Confirm " +
          t.title +
          " on " +
          t.due.replace("T", " ") +
          " (" +
          Intl.DateTimeFormat().resolvedOptions().timeZone +
          ")?",
      )
    )
      return;
    if (b.items.some((r) => r.id === t.id)) {
      const { title, project, kind, priority, role, minutes, due, lead } = t;
      change(t.id, {
        title,
        project,
        kind,
        priority,
        role,
        minutes,
        due,
        lead,
      });
    } else set({ ...b, items: [...b.items, t] });
    clear();
    edit(item("", pid, cal ? "Meeting" : "Task"));
    say("Saved in this planner.");
  }
  function move(t: Item, step: number) {
    const a = [...b.items],
      i = a.indexOf(t),
      j = i + step;
    if (j < 0 || j >= a.length) return;
    a.splice(i, 1);
    a.splice(j, 0, t);
    set({ ...b, items: a });
  }
  const grouped = cal && ["Day", "Week", "Month"].includes(view) ? days : [];
  const selectedText = rows
    .filter((t) => !selected.length || selected.includes(t.id))
    .map((t, i) => i + 1 + ". " + t.title + " · " + t.state + " " + t.due)
    .join("\n");
  return (
    <>
      <form
        className="pad stack entry"
        onSubmit={(e) => {
          e.preventDefault();
          commit({ ...draft, title: draft.title.trim() });
        }}
      >
        {draft.source && <blockquote>{draft.source}</blockquote>}
        {proposal && (
          <>
            <label>
              Original message time
              <input
                type="datetime-local"
                value={reference}
                onChange={(e) => {
                  stamp(e.target.value);
                  edit({ ...draft, due: parse(draft.source, e.target.value) });
                }}
              />
            </label>
            <p>
              {draft.due
                ? "Suggested from the note. Check the time before confirming."
                : "Specify the original date and a clear time or choose a date manually."}
            </p>
          </>
        )}
        <input
          value={draft.title}
          required
          maxLength={500}
          onChange={(e) => edit({ ...draft, title: e.target.value })}
          placeholder={cal ? "Event title" : "Task title"}
        />
        <div className="fields">
          <label>
            Project
            <select
              value={draft.project}
              onChange={(e) => edit({ ...draft, project: e.target.value })}
            >
              <option value="">Inbox</option>
              {b.projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Type
            <select
              value={draft.kind}
              onChange={(e) =>
                edit({ ...draft, kind: e.target.value as Item["kind"] })
              }
            >
              {itemSchema.shape.kind.options.map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          <label>
            Role
            <input
              value={draft.role}
              onChange={(e) => edit({ ...draft, role: e.target.value })}
            />
          </label>
          <label>
            Priority
            <select
              value={draft.priority}
              onChange={(e) =>
                edit({ ...draft, priority: e.target.value as Item["priority"] })
              }
            >
              {priorities.map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          <label>
            When · {Intl.DateTimeFormat().resolvedOptions().timeZone}
            <input
              type="datetime-local"
              required={cal}
              value={draft.due}
              onChange={(e) => edit({ ...draft, due: e.target.value })}
            />
          </label>
          <label>
            Minutes
            <input
              type="number"
              min="1"
              max="1440"
              value={draft.minutes || ""}
              required
              onChange={(e) => edit({ ...draft, minutes: +e.target.value })}
            />
          </label>
          <label>
            Reminder (minutes before, −1 off)
            <input
              type="number"
              min="-1"
              max="43200"
              value={draft.lead}
              onChange={(e) => edit({ ...draft, lead: +e.target.value })}
            />
          </label>
        </div>
        {draft.due && draft.due < wall(new Date()) && (
          <p className="warn">This time has passed.</p>
        )}
        {warnings.map((t) => (
          <p className="warn" key={t.id}>
            Overlaps {t.title}
          </p>
        ))}
        <div className="row">
          <button className="primary">
            {b.items.some((t) => t.id === draft.id)
              ? "Save changes"
              : cal
                ? "Confirm event"
                : "Create task"}
          </button>
          <button
            type="button"
            onClick={() => {
              edit(item("", pid, cal ? "Meeting" : "Task"));
              clear();
              say("");
            }}
          >
            Clear
          </button>
        </div>
        {message && <p role="status">{message}</p>}
      </form>
      {cal ? (
        <>
          <details>
            <summary>Filter calendar</summary>
            <div className="fields">
              <label>
                Client
                <select
                  value={clientFilter}
                  onChange={(e) => clientChoice(e.target.value)}
                >
                  <option value="">All clients</option>
                  {b.clients.map((c) => (
                    <option value={c.id} key={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Project
                <select
                  value={projectFilter}
                  onChange={(e) => projectChoice(e.target.value)}
                >
                  <option value="">All projects</option>
                  {b.projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Priority
                <select value={priority} onChange={(e) => rank(e.target.value)}>
                  <option value="">All priorities</option>
                  {priorities.map((p) => (
                    <option key={p}>{p}</option>
                  ))}
                </select>
              </label>
              <label>
                Kind
                <select value={kind} onChange={(e) => category(e.target.value)}>
                  <option value="">All kinds</option>
                  {itemSchema.shape.kind.options.map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
              </label>
              <label>
                Hide completed
                <input
                  type="checkbox"
                  checked={hide}
                  onChange={(e) => hideDone(e.target.checked)}
                />
              </label>
            </div>
          </details>
          <div className="row">
            {["Day", "Week", "Month", "Agenda", "Upcoming"].map((v) => (
              <button key={v} aria-pressed={view === v} onClick={() => mode(v)}>
                {v}
              </button>
            ))}
            <button onClick={() => step(-1)}>Previous</button>
            <button
              onClick={() => {
                date(dateKey());
                mode("Day");
              }}
            >
              Today
            </button>
            <button onClick={() => step(1)}>Next</button>
            <time>Now {wall(new Date()).replace("T", " ")}</time>
            <input
              type="date"
              aria-label="Calendar date"
              value={day}
              onChange={(e) => {
                if (e.target.value) {
                  date(e.target.value);
                  if (view === "Agenda" || view === "Upcoming") mode("Day");
                }
              }}
            />
            <button
              disabled={!rows.length}
              onClick={() => download("agenda.ics", calendar(rows))}
            >
              Export view
            </button>
            <label>
              Import ICS
              <input
                type="file"
                accept=".ics"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  e.target.value = "";
                  try {
                    if (file.size > 500000) throw Error();
                    const { rows, skipped } = readCalendar(
                      await file.text(),
                      b.items,
                      pid,
                    );
                    if (
                      rows.length &&
                      confirm(
                        "Import " +
                          rows.length +
                          " local events?\n" +
                          rows
                            .slice(0, 8)
                            .map((t) => t.title + " · " + t.due)
                            .join("\n"),
                      )
                    )
                      set((old) => ({
                        ...old,
                        items: [...old.items, ...rows],
                      }));
                    say(skipped + " duplicates or unsupported events skipped.");
                  } catch {
                    say("Choose a valid ICS file under 500 KB.");
                  }
                }}
              />
            </label>
          </div>
          <div className="dates">
            {grouped.map((d) => {
              const total = rows
                .filter((t) => t.due.startsWith(d) && t.state !== "Completed")
                .reduce((n, t) => n + t.minutes, 0);
              return (
                <button
                  key={d}
                  onClick={() => {
                    date(d);
                    mode("Day");
                  }}
                >
                  <time>{d.slice(5)}</time>
                  <span className={total > b.capacity * 60 ? "warn" : ""}>
                    {total} min{" "}
                    {total > b.capacity * 60 ? "· Over capacity" : ""}
                  </span>
                </button>
              );
            })}
          </div>
          <p>
            {b.items.filter((t) => !t.due && t.state !== "Completed").length}{" "}
            unscheduled · {b.capacity} hours available daily
          </p>
        </>
      ) : (
        <div className="row">
          <select
            aria-label="Filter status"
            value={filter}
            onChange={(e) => status(e.target.value)}
          >
            <option value="">All statuses</option>
            {stages.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <button
            disabled={!selectedText}
            onClick={() => navigator.clipboard.writeText(selectedText)}
          >
            Copy selection
          </button>
          <button
            disabled={!selectedText}
            onClick={() => download("tasks.txt", selectedText)}
          >
            Export tasks
          </button>
        </div>
      )}
      {!rows.length && (
        <p>
          {cal
            ? "No confirmed events in this view."
            : "No matching tasks. Add one above or bring in a revision brief."}
        </p>
      )}
      {rows.map((t, i) => {
        const p = b.projects.find((p) => p.id === t.project),
          client = b.clients.find((c) => c.id === p?.client);
        return (
          <section
            className="pad stack"
            key={t.id}
            style={{
              borderLeft: "4px solid " + (client?.color || "var(--accent)"),
            }}
          >
            <small>
              {client?.name} {p?.name || "Inbox"} · {t.role} · {t.kind} ·{" "}
              {t.priority}
            </small>
            <div className="row">
              {!cal && (
                <input
                  type="checkbox"
                  aria-label={"Select " + t.title}
                  checked={selected.includes(t.id)}
                  onChange={(e) =>
                    check(
                      e.target.checked
                        ? [...selected, t.id]
                        : selected.filter((x) => x !== t.id),
                    )
                  }
                />
              )}
              <strong>
                {i + 1}. {t.title}
              </strong>
              <time>{t.due.replace("T", " ")}</time>
            </div>
            {t.source && (
              <details>
                <summary>Source</summary>
                {t.source}
              </details>
            )}
            {client?.avoid
              .split(",")
              .some(
                (w) =>
                  w.trim() &&
                  t.title.toLowerCase().includes(w.trim().toLowerCase()),
              ) && <p className="warn">Check restricted brand terminology.</p>}
            {b.items.some((x) => overlaps(t, x)) && (
              <p className="warn">Overlapping commitment</p>
            )}
            <div className="row">
              <select
                aria-label={"Status " + t.title}
                value={t.state}
                onChange={(e) =>
                  change(t.id, { state: e.target.value as Item["state"] })
                }
              >
                {stages.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
              <button
                onClick={() => {
                  edit(t);
                  clear();
                  window.scrollTo(0, 0);
                }}
              >
                Edit
              </button>
              {!cal && (
                <>
                  <button onClick={() => move(t, -1)}>Up</button>
                  <button onClick={() => move(t, 1)}>Down</button>
                </>
              )}
              {t.due && (
                <button onClick={() => download("event.ics", calendar([t]))}>
                  ICS
                </button>
              )}
              <button
                onClick={() => {
                  if (confirm("Delete this task and its calendar entry?")) {
                    set({ ...b, items: b.items.filter((x) => x !== t) });
                    if (draft.id === t.id) edit(item("", pid));
                  }
                }}
              >
                Delete
              </button>
            </div>
            {t.history.length > 0 && (
              <details>
                <summary>Schedule history</summary>
                {t.history.map((s, i) => (
                  <p key={i}>{s}</p>
                ))}
              </details>
            )}
          </section>
        );
      })}
    </>
  );
}
