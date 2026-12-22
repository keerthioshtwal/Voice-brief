import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import {
  LayoutDashboard,
  CalendarDays,
  SquareCheckBig,
  Users,
  Mic,
  AudioLines,
  Film,
  Search,
  Settings,
  PanelLeft,
  SunMoon,
  Bell,
  Plus,
  Library,
  FolderOpen,
  Archive,
} from "lucide-react";
import type { Recording } from "./useConversation";
import type { Work } from "../lib/context/brief";
import {
  empty,
  example,
  item,
  update,
  searchScore,
  dateKey,
  download,
  type Book,
  type Item,
} from "../lib/studio";
import { account } from "../lib/account";
import { loadPlanner, savePlanner } from "../lib/plannerStore";
import { Speech } from "./Speech";
import { Planner } from "./Planner";
import { ReviewFilm } from "./ReviewFilm";
import { LocalBook } from "./LocalBook";
import { BrowserAlerts } from "./BrowserAlerts";
import { invalidateSources } from "../lib/retention";
import { Ask } from "./Ask";
import { replay } from "./Timeline";
type Transfer = {
  name: string;
  notes: Recording[];
  tasks: Work[];
  body: string;
  reply: string;
  conflicts: number;
};
type Tools = {
  voice: (s: string) => void;
  plan: (text: string, reference: string, id: string) => void;
  transfer: (x: Transfer) => void;
  invalidate: (ids: string[]) => void;
};
const Context = createContext<Tools | null>(null);
export function useStudio() {
  return useContext(Context)!;
}
const pages = [
  ["Dashboard", LayoutDashboard],
  ["Calendar", CalendarDays],
  ["My tasks", SquareCheckBig],
  ["Clients", Users],
  ["Projects", FolderOpen],
  ["Voice briefs", Mic],
  ["Text to voice", AudioLines],
  ["Video review", Film],
  ["Search", Search],
  ["Brand library", Library],
  ["Archived", Archive],
  ["Settings", Settings],
] as const;
const editor = "Voice briefs";
export type Suggestion = { text: string; reference: string; id: string };
export function Studio({
  children,
  demo,
  toggle,
  newBrief,
}: {
  children: ReactNode;
  demo: boolean;
  toggle: () => void;
  newBrief: () => void;
}) {
  const [live, save] = useState(empty),
    [sample, seed] = useState(example);
  const b = demo ? sample : live,
    set = demo ? seed : save;
  const [page, go] = useState(editor),
    [open, menu] = useState(false),
    [small, collapse] = useState(false),
    [chosen, pick] = useState(""),
    [query, ask] = useState(""),
    [speech, write] = useState(""),
    [proposal, suggest] = useState<Suggestion>(),
    [notice, tell] = useState(""),
    [now, tick] = useState(0),
    [sync, stamp] = useState({ owner: "", revision: 0 }),
    [busy, wait] = useState(false);
  useEffect(() => {
    const id = setInterval(() => tick(Date.now()), 15000);
    const start = setTimeout(() => {
      tick(Date.now());
      if (new URLSearchParams(location.search).get("voice-reply") === "1")
        go("Text to voice");
    }, 0);
    return () => {
      clearTimeout(start);
      clearInterval(id);
    };
  }, []);
  useEffect(() => {
    if (!account) return;
    const { data } = account.auth.onAuthStateChange((event, s) => {
      if (event === "SIGNED_OUT" || (sync.owner && s?.user.id !== sync.owner)) {
        save(empty());
        stamp({ owner: "", revision: 0 });
        write("");
        suggest(undefined);
        go(editor);
      }
    });
    return () => data.subscription.unsubscribe();
  }, [sync.owner]);
  const [wasDemo, remember] = useState(demo);
  if (wasDemo !== demo) {
    remember(demo);
    write("");
    suggest(undefined);
    ask("");
    pick("");
    go(editor);
    tell("");
  }
  const projects = b.projects.filter(
    (p) => !p.archived && !b.clients.find((c) => c.id === p.client)?.archived,
  );
  const project =
      chosen === "inbox"
        ? undefined
        : projects.find((p) => p.id === chosen) || projects[0],
    pid = project?.id || "",
    client = b.clients.find((c) => c.id === project?.client);
  const today = dateKey(new Date(now)),
    outstanding = b.items.filter((t) => t.state !== "Completed"),
    scheduled = outstanding
      .filter((t) => t.due)
      .sort((a, c) => a.due.localeCompare(c.due)),
    alerts = scheduled.filter(
      (t) =>
        t.lead >= 0 &&
        (t.snooze ? +new Date(t.snooze) : +new Date(t.due) - t.lead * 60000) <=
          now,
    );
  function change(id: string, fields: Partial<Item>) {
    set({
      ...b,
      items: b.items.map((t) => (t.id === id ? update(t, fields) : t)),
    });
  }
  function visit(next: string) {
    document
      .querySelectorAll("audio,video")
      .forEach((x) => (x as HTMLMediaElement).pause());
    menu(false);
    go(next);
    tell("");
    window.scrollTo(0, 0);
  }
  const tools: Tools = {
    voice(s) {
      write(s);
      visit("Text to voice");
    },
    plan(text, reference, id) {
      suggest({ text, reference, id });
      visit("Calendar");
    },
    invalidate(ids) {
      set((current) => invalidateSources(current, ids));
      write("");
      suggest(undefined);
    },
    transfer(x) {
      const sources = x.notes.map((n) => n.id),
        prior = b.briefs.find(
          (a) =>
            a.project === pid && a.sources.some((id) => sources.includes(id)),
        );
      const id = prior?.id || crypto.randomUUID();
      const body =
        x.body +
        "\n\n" +
        x.notes
          .map(
            (n) =>
              n.name +
              " · " +
              n.speaker +
              " " +
              n.message +
              "\n" +
              n.segments
                .map(
                  (s) =>
                    (s.startMs === null ? "" : s.startMs / 1000 + "s · ") +
                    s.text,
                )
                .join("\n"),
          )
          .join("\n");
      if (body.length > 60000) {
        window.alert(
          "This handoff exceeds the planner limit. Export it from the editor.",
        );
        return;
      }
      const brief = {
        id,
        project: pid,
        title: x.name,
        body,
        reply: x.reply,
        created: new Date().toISOString(),
        conflicts: x.conflicts,
        sources,
        citations: x.notes.flatMap((n) =>
          n.segments.map((s) => ({
            recording: n.id,
            segment: s.id,
            label: [n.name, n.speaker, n.message, n.original?.language]
              .filter(Boolean)
              .join(" · "),
            text: s.text,
            ms: s.startMs,
          })),
        ),
      };
      const imported = x.tasks.map((w) => {
        const origin = id + ":" + w.id,
          source = w.sources
            .map((a) => a.recordingId + " · " + a.segmentId + " · " + a.quote)
            .join("\n");
        const old = b.items.find((t) => t.origin === origin);
        if (old && old.source === source && prior?.body === body) return old;
        if (old)
          return {
            ...update(old, { title: w.text, source, state: "Needs review" }),
            review: "",
            proof: "",
            marker: undefined,
          };
        return {
          ...item(w.text, pid),
          origin,
          source,
          role: w.sources[0]?.category || "",
        };
      });
      const remaining = b.items
        .filter(
          (t) =>
            !t.origin.startsWith(id + ":") ||
            (!imported.some((i) => i.origin === t.origin) && !!t.due),
        )
        .map((t) =>
          t.origin.startsWith(id + ":")
            ? { ...t, state: "Needs review" as const, lead: -1 }
            : t,
        );
      set({
        ...b,
        items: [...imported, ...remaining],
        briefs: [brief, ...b.briefs.filter((a) => a.id !== id)],
      });
      visit("My tasks");
      tell(
        x.name +
          " · " +
          imported.length +
          " active revisions · " +
          (project?.name || "Inbox"),
      );
    },
  };
  async function persist(load: boolean) {
    wait(true);
    try {
      if (load) {
        const result = await loadPlanner();
        if (
          result.book &&
          !confirm("Replace the current planner with your saved workspace?")
        )
          return;
        if (result.book) save(result.book);
        stamp({ owner: result.owner, revision: result.revision });
        tell("Workspace opened. Save changes explicitly.");
      } else {
        const revision = await savePlanner(live, sync.owner, sync.revision);
        stamp({ ...sync, revision });
        tell("Saved revision " + revision);
      }
    } catch (e) {
      tell((e as Error).message);
    } finally {
      wait(false);
    }
  }
  function directory(kind: string) {
    const clients = kind === "Clients",
      archive = kind === "Archived";
    return (
      <div className="stack">
        {!archive && (
          <form
            className="row"
            onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget),
                name = String(fd.get("name")).trim(),
                id = crypto.randomUUID();
              if (!name) return;
              if (clients)
                set({
                  ...b,
                  clients: [
                    ...b.clients,
                    {
                      id,
                      name,
                      color: String(fd.get("color")),
                      brand: "",
                      avoid: "",
                      sources: [],
                      archived: false,
                    },
                  ],
                });
              else {
                set({
                  ...b,
                  projects: [
                    ...b.projects,
                    {
                      id,
                      name,
                      client: String(fd.get("client")),
                      archived: false,
                      approval: "Pending",
                      evidence: "",
                      history: [],
                    },
                  ],
                });
                pick(id);
              }
              e.currentTarget.reset();
            }}
          >
            {clients ? (
              <input
                aria-label="Client colour"
                type="color"
                name="color"
                defaultValue="#5b50e8"
              />
            ) : (
              <select required name="client" aria-label="Project client">
                <option value="">Choose client</option>
                {b.clients
                  .filter((c) => !c.archived)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </select>
            )}
            <input
              name="name"
              maxLength={100}
              required
              placeholder={clients ? "Client name" : "Campaign / project name"}
            />
            <button className="primary">
              {clients ? "Create client" : "Create project"}
            </button>
          </form>
        )}
        {(clients || archive) &&
          b.clients
            .filter((c) => c.archived === archive)
            .map((c) => (
              <section
                key={c.id}
                className="pad row"
                style={{ borderLeft: "5px solid " + c.color }}
              >
                <strong>{c.name}</strong>
                <span>
                  {b.projects.filter((p) => p.client === c.id).length} projects
                </span>
                <button
                  onClick={() =>
                    set({
                      ...b,
                      clients: b.clients.map((x) =>
                        x === c ? { ...c, archived: !archive } : x,
                      ),
                    })
                  }
                >
                  {archive ? "Restore" : "Archive"}
                </button>
              </section>
            ))}
        {!clients &&
          b.projects
            .filter((p) => p.archived === archive)
            .map((p) => {
              const rows = b.items.filter((t) => t.project === p.id);
              function edit(fields: Partial<typeof p>) {
                set({
                  ...b,
                  projects: b.projects.map((q) =>
                    q === p ? { ...p, ...fields } : q,
                  ),
                });
              }
              return (
                <section className="pad stack" key={p.id}>
                  <div className="row">
                    <strong>
                      {b.clients.find((c) => c.id === p.client)?.name} /{" "}
                      {p.name}
                    </strong>
                    <button onClick={() => edit({ archived: !archive })}>
                      {archive ? "Restore" : "Archive"}
                    </button>
                  </div>
                  <p>
                    {rows.filter((t) => t.state === "Completed").length} of{" "}
                    {rows.length} completed · {p.approval}
                  </p>
                  <details>
                    <summary>
                      Scope and revision rounds · {p.rounds || 0} completed
                    </summary>
                    <div className="fields">
                      <label>
                        Agreed scope
                        <textarea
                          maxLength={2000}
                          value={p.scope || ""}
                          onChange={(e) => edit({ scope: e.target.value })}
                        />
                      </label>
                      <label>
                        Included rounds
                        <input
                          type="number"
                          min="0"
                          value={p.included ?? ""}
                          onChange={(e) =>
                            edit({
                              included:
                                e.target.value === ""
                                  ? undefined
                                  : Math.max(0, Math.floor(+e.target.value)),
                            })
                          }
                        />
                      </label>
                      <label>
                        Agreed extra rate
                        <input
                          value={p.rate || ""}
                          maxLength={80}
                          onChange={(e) => edit({ rate: e.target.value })}
                        />
                      </label>
                    </div>
                    {p.included !== undefined && (
                      <p>
                        {Math.max(0, p.included - (p.rounds || 0))} rounds
                        remaining
                      </p>
                    )}
                    <button
                      onClick={() => {
                        if (confirm("Record one completed feedback round?"))
                          edit({
                            rounds: (p.rounds || 0) + 1,
                            history: [
                              ...p.history,
                              new Date().toISOString() + " · Round completed",
                            ],
                          });
                      }}
                    >
                      Complete round
                    </button>
                    {p.included !== undefined &&
                      (p.rounds || 0) >= p.included && (
                        <p className="warn">
                          Included rounds exhausted. Ask the client to confirm
                          scope before additional work.
                        </p>
                      )}
                  </details>
                  <p>
                    Version {p.version || "unconfirmed"} · Publishing{" "}
                    {p.publishing || "not stated"}
                  </p>
                  <form
                    className="stack"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const fd = new FormData(e.currentTarget),
                        version = String(fd.get("version")).trim(),
                        evidence = String(fd.get("evidence")).trim(),
                        approval = String(fd.get("approval"));
                      if (
                        !evidence ||
                        !version ||
                        !confirm(
                          "Record this human assessment for " +
                            p.name +
                            "? No content will be published.",
                        )
                      )
                        return;
                      edit({
                        version,
                        approval: approval.startsWith("Publishing")
                          ? version === p.version
                            ? p.approval
                            : "Pending"
                          : approval,
                        publishing: approval.startsWith("Publishing")
                          ? approval.slice(11)
                          : version === p.version &&
                              approval !== "Revoked" &&
                              approval !== "Changes requested"
                            ? p.publishing
                            : "not stated",
                        evidence,
                        history: [
                          ...p.history,
                          new Date().toLocaleString() +
                            " · " +
                            version +
                            " · " +
                            approval +
                            " · " +
                            evidence,
                        ],
                      });
                      e.currentTarget.reset();
                    }}
                  >
                    <input
                      required
                      name="version"
                      placeholder="Creative version"
                      maxLength={100}
                    />
                    <select name="approval" aria-label="Approval assessment">
                      {[
                        "Pending",
                        "Changes requested",
                        "Conditional",
                        "Creative approved",
                        "Publishing blocked",
                        "Publishing permitted",
                        "Revoked",
                      ].map((a) => (
                        <option key={a}>{a}</option>
                      ))}
                    </select>
                    <input
                      required
                      name="evidence"
                      placeholder="Speaker and supporting quote"
                      maxLength={1000}
                    />
                    <button>Record decision</button>
                  </form>
                  {p.history.map((s, i) => (
                    <p key={i}>{s}</p>
                  ))}
                </section>
              );
            })}
        {archive &&
          !b.clients.some((c) => c.archived) &&
          !b.projects.some((p) => p.archived) && (
            <p>
              Archived clients and projects appear here. Commitments stay on the
              calendar.
            </p>
          )}
      </div>
    );
  }
  function brand() {
    return b.clients.length ? (
      b.clients.map((c) => {
        function edit(fields: Partial<typeof c>) {
          set({
            ...b,
            clients: b.clients.map((x) => (x === c ? { ...c, ...fields } : x)),
          });
        }
        return (
          <section key={c.id} className="pad stack">
            <h3>{c.name}</h3>
            <label>
              Confirmed preferences
              <textarea
                placeholder="Colours, tone, fonts, products and preferred language"
                value={c.brand}
                maxLength={6000}
                onChange={(e) => edit({ brand: e.target.value })}
              />
            </label>
            <label>
              Restricted terms
              <input
                placeholder="Comma separated"
                value={c.avoid}
                maxLength={500}
                onChange={(e) => edit({ avoid: e.target.value })}
              />
            </label>
            <label>
              Import approved text or Markdown
              <input
                type="file"
                accept=".txt,.md"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  try {
                    if (file.size > 60000) throw Error();
                    const text = new TextDecoder("utf-8", {
                      fatal: true,
                    }).decode(await file.arrayBuffer());
                    if (!text.trim() || text.includes("\0")) throw Error();
                    const source = {
                      id: crypto.randomUUID(),
                      name: file.name,
                      text,
                    };
                    set((old) => ({
                      ...old,
                      clients: old.clients.map((v) =>
                        v.id === c.id
                          ? { ...v, sources: [...v.sources, source] }
                          : v,
                      ),
                    }));
                  } catch {
                    tell("Choose a UTF-8 text document under 60 KB.");
                  }
                }}
              />
            </label>
            {c.sources.map((s) => (
              <details key={s.id}>
                <summary>{s.name}</summary>
                <p>{s.text}</p>
                <button
                  onClick={() =>
                    edit({ sources: c.sources.filter((x) => x !== s) })
                  }
                >
                  Remove document
                </button>
              </details>
            ))}
          </section>
        );
      })
    ) : (
      <button onClick={() => visit("Clients")}>Add your first client</button>
    );
  }

  const results =
    page !== "Search" || !query.trim()
      ? []
      : [
          ...b.briefs
            .filter((x) => x.project === pid)
            .flatMap((x) =>
              (x.citations || []).map((c) => ({
                label:
                  x.title +
                  " · " +
                  c.label +
                  (c.ms === null ? "" : " · " + c.ms / 1000 + "s"),
                text: c.text,
                citation: c,
              })),
            ),
          ...b.briefs
            .filter((x) => x.project === pid)
            .map((x) => ({
              label: x.title + " · Brief",
              text: x.body.split("\n\nMessage 1")[0],
            })),
          ...b.items
            .filter((x) => x.project === pid && !x.invalidated)
            .map((x) => ({ label: x.state, text: x.title + " " + x.source })),
          ...(client
            ? [
                { label: client.name, text: client.brand },
                ...client.sources.map((s) => ({ label: s.name, text: s.text })),
              ]
            : []),
        ]
          .flatMap((x) =>
            x.text.split("\n").map((text) => ({
              label: x.label,
              citation:
                "citation" in x
                  ? (x.citation as {
                      recording: string;
                      segment: string;
                      ms: number | null;
                    })
                  : undefined,
              text: text.slice(0, 1200),
              score: searchScore(query, text),
            })),
          )
          .filter((x) => x.score)
          .sort((a, b) => b.score - a.score)
          .slice(0, 20);
  const planner = {
    b,
    set,
    pid,
    change,
    proposal,
    clear: () => suggest(undefined),
  };
  const agenda = (rows: Item[]) =>
    rows.length ? (
      rows.map((t) => (
        <div className="row" key={t.id}>
          <time>{t.due.replace("T", " ")}</time>
          <strong>{t.title}</strong>
          <button
            onClick={() =>
              change(t.id, {
                priority: t.priority === "Urgent" ? "Medium" : "Urgent",
              })
            }
          >
            {t.priority}
          </button>
          <button onClick={() => change(t.id, { state: "Completed" })}>
            Done
          </button>
        </div>
      ))
    ) : (
      <p>No commitments here.</p>
    );
  return (
    <Context.Provider value={tools}>
      <div className={"studio" + (small ? " slim" : "")}>
        <button
          className="mobilebar"
          aria-expanded={open}
          onClick={() => menu(!open)}
        >
          <PanelLeft />
          {page} · {demo ? "Demo" : "Workspace"}
        </button>
        <aside
          className={"rail" + (open ? " expanded" : "")}
          aria-label="Workspace navigation"
        >
          <button
            className="fold"
            aria-label="Collapse sidebar"
            onClick={() => collapse(!small)}
          >
            <PanelLeft />
            <span>Workspace</span>
          </button>
          <button
            className="primary"
            title="Start a brief"
            onClick={() => {
              newBrief();
              visit(editor);
            }}
          >
            <Plus />
            <span>Start a brief</span>
          </button>
          {pages.map(([p, Icon], i) => (
            <div key={p}>
              {[0, 5, 9].includes(i) && (
                <small>
                  {i === 0 ? "Organize" : i === 5 ? "Studio" : "Library"}
                </small>
              )}
              <button
                title={p}
                aria-label={p}
                aria-current={page === p ? "page" : undefined}
                onClick={() => visit(p)}
              >
                <Icon />
                <span>{p}</span>
              </button>
            </div>
          ))}
        </aside>
        <div className="room">
          <div className="studioBar">
            <span>{demo ? "Fictional demo" : "Session workspace"}</span>
            <select
              aria-label="Active project"
              value={pid}
              onChange={(e) => pick(e.target.value || "inbox")}
            >
              <option value="">Inbox</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {b.clients.find((c) => c.id === p.client)?.name} / {p.name}
                </option>
              ))}
            </select>
            <button
              aria-label="Find in project"
              onClick={() => visit("Search")}
            >
              <Search />
            </button>
            <button aria-label="Reminders" onClick={() => visit("Reminders")}>
              <Bell />
              {alerts.length}
            </button>
            {page !== editor && (
              <button aria-label="Change theme" onClick={toggle}>
                <SunMoon />
              </button>
            )}
          </div>
          {client?.brand && (
            <details className="brandHint">
              <summary>{client.name} · Brand guidelines</summary>
              {client.brand} · Avoid {client.avoid}
            </details>
          )}
          <div hidden={page !== editor}>{children}</div>
          {!demo && (
            <BrowserAlerts items={alerts} visible={page === "Reminders"} />
          )}
          {page !== editor && page !== "Video review" && (
            <main className="hub stack">
              <h1>{page}</h1>
              {notice && <p role="status">{notice}</p>}
              {page === "Dashboard" && (
                <>
                  <p>
                    {b.name ? "Hello, " + b.name + " · " : ""}
                    {today} · From voice notes to work done.
                  </p>
                  <div className="row">
                    {[
                      editor,
                      "Clients",
                      "My tasks",
                      "Calendar",
                      "Video review",
                      "Text to voice",
                    ].map((s) => (
                      <button
                        key={s}
                        className="outline"
                        onClick={() => visit(s)}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                  <div className="panels">
                    <section className="pad stack">
                      <h3>Today</h3>
                      {agenda(scheduled.filter((t) => t.due.startsWith(today)))}
                    </section>
                    <section className="pad stack">
                      <h3>Overdue</h3>
                      {agenda(
                        scheduled.filter((t) => t.due.slice(0, 10) < today),
                      )}
                    </section>
                    <section className="pad stack">
                      <h3>Up next</h3>
                      {agenda(
                        scheduled
                          .filter((t) => t.due.slice(0, 10) > today)
                          .slice(0, 5),
                      )}
                    </section>
                    <section className="pad stack">
                      <h3>Client workload</h3>
                      {!projects.length && (
                        <button onClick={() => visit("Projects")}>
                          Create a campaign
                        </button>
                      )}
                      {projects.map((p) => (
                        <p key={p.id}>
                          {p.name} ·{" "}
                          {outstanding.filter((t) => t.project === p.id).length}{" "}
                          open · {p.approval}
                        </p>
                      ))}
                    </section>
                  </div>
                  <h3>Recent briefs</h3>
                  {!b.briefs.length && (
                    <p>
                      Generate a brief and choose Send to my tasks. Try the
                      Music reversal sample for a guided demo.
                    </p>
                  )}
                  {b.briefs.map((x) => (
                    <section className="pad stack" key={x.id}>
                      <details>
                        <summary>
                          {x.title} · {x.conflicts} flagged conflicts
                        </summary>
                        <pre>{x.body}</pre>
                      </details>
                      <div className="row">
                        <button onClick={() => tools.voice(x.reply)}>
                          Read reply
                        </button>
                        <button onClick={() => download("brief.txt", x.body)}>
                          Download
                        </button>
                        <button
                          onClick={() => {
                            if (
                              confirm(
                                "Forget this brief and its searchable evidence? Linked tasks remain for review.",
                              )
                            )
                              tools.invalidate(x.sources);
                          }}
                        >
                          Forget sources
                        </button>
                      </div>
                    </section>
                  ))}
                </>
              )}
              {["Clients", "Projects", "Archived"].includes(page) &&
                directory(page)}
              {page === "Brand library" && brand()}
              {page === "Search" && (
                <>
                  <p>
                    Exact words in the active project · Quotes from linked
                    briefs, tasks and brand notes
                  </p>
                  <input
                    type="search"
                    aria-label="Search project"
                    maxLength={400}
                    value={query}
                    onChange={(e) => ask(e.target.value)}
                  />
                  {!results.length && (
                    <p>
                      No matching evidence. Try a product name, price or phrase.
                    </p>
                  )}
                  {!!results.length && (
                    <Ask
                      key={pid + query + JSON.stringify(results)}
                      question={query}
                      passages={results.map((s) => s.text)}
                    />
                  )}
                  {results.map((s, i) => (
                    <section key={i} className="pad">
                      <small>
                        [{i + 1}] {s.label}
                      </small>
                      <p>{s.text}</p>
                      {s.citation && (
                        <button
                          onClick={() => {
                            const c = s.citation!;
                            if (!document.getElementById(c.recording))
                              return tell(
                                "This recording is not open in the editor.",
                              );
                            visit(editor);
                            requestAnimationFrame(() =>
                              replay({
                                recordingId: c.recording,
                                segmentId: c.segment,
                              }),
                            );
                          }}
                        >
                          Open source segment
                        </button>
                      )}
                    </section>
                  ))}
                </>
              )}
              {page === "Reminders" && (
                <>
                  <p>While this tab is open · {alerts.length} due</p>
                  {alerts.map((t) => (
                    <section className="pad row" key={t.id}>
                      {t.title} · {t.due}
                      <button
                        onClick={() =>
                          change(t.id, {
                            snooze: new Date(Date.now() + 600000).toISOString(),
                          })
                        }
                      >
                        Snooze 10 min
                      </button>
                      <button onClick={() => change(t.id, { lead: -1 })}>
                        Dismiss
                      </button>
                      <button
                        onClick={() => change(t.id, { state: "Completed" })}
                      >
                        Done
                      </button>
                    </section>
                  ))}
                </>
              )}
              {page === "Settings" && (
                <section className="pad stack">
                  <label>
                    Your name
                    <input
                      value={b.name}
                      onChange={(e) => set({ ...b, name: e.target.value })}
                    />
                  </label>
                  <label>
                    Hours per day
                    <input
                      type="number"
                      min="1"
                      max="24"
                      value={b.capacity}
                      onChange={(e) =>
                        set({
                          ...b,
                          capacity: Math.max(
                            1,
                            Math.min(24, Number(e.target.value)),
                          ),
                        })
                      }
                    />
                  </label>
                  <p>
                    Temporary by default. Closing or refreshing clears session
                    data. Calendar times use{" "}
                    {Intl.DateTimeFormat().resolvedOptions().timeZone}.
                  </p>
                  {!demo && (
                    <LocalBook
                      book={live}
                      restore={(value) => {
                        save(value);
                        stamp({ owner: "", revision: 0 });
                        pick("");
                        write("");
                        ask("");
                        suggest(undefined);
                      }}
                    />
                  )}
                  {demo ? (
                    <button onClick={() => seed(example())}>
                      Reset demo planner
                    </button>
                  ) : (
                    account && (
                      <>
                        <button disabled={busy} onClick={() => persist(true)}>
                          Open private planner
                        </button>
                        {sync.owner && (
                          <button
                            disabled={busy}
                            onClick={() => persist(false)}
                          >
                            Save planner including linked text
                          </button>
                        )}
                      </>
                    )
                  )}
                  <button
                    onClick={() => {
                      if (confirm("Clear this session planner?")) {
                        set(empty());
                        write("");
                        suggest(undefined);
                        ask("");
                      }
                    }}
                  >
                    Clear session planner
                  </button>
                </section>
              )}
              {page === "Text to voice" && <Speech seed={speech} />}
              {(page === "Calendar" || page === "My tasks") && (
                <Planner
                  key={page + pid}
                  {...planner}
                  calendarView={page === "Calendar"}
                />
              )}
            </main>
          )}
          <div hidden={page !== "Video review"}>
            {page === "Video review" && (
              <ReviewFilm
                key={pid}
                items={b.items.filter((t) => t.project === pid)}
                change={change}
              />
            )}
          </div>
        </div>
      </div>
    </Context.Provider>
  );
}
