"use client";
import { useEffect, useState } from "react";
import { account, vault } from "../../lib/account";
import { Menu, SunMoon, AudioLines } from "lucide-react";
import {
  type Project,
  type Saved,
  saveProject,
  projects,
} from "../../lib/projects";
import Link from "next/link";
const pages = ["All briefs", "Clients", "Archived", "Settings"];
const modes = ["Sign in", "Sign up", "Recover password", "Set password"];
type Version = {
  revision: number;
  change: string;
  name: string;
  payload: Saved;
  created_at: string;
  author: string;
};
function compare(v: Version) {
  const p = v.payload;
  return [
    v.name,
    "Client transcript",
    ...p.notes.flatMap((n) => n.segments.map((s) => s.text)),
    "Interpretation",
    p.text,
    ...p.history.map((h) => h.choice + " " + h.reason),
    p.analysis.model + " · " + p.analysis.prompt,
    v.change,
    new Date(v.created_at).toLocaleString(),
    "Saved by " + v.author,
  ].join("\n");
}
export default function Workspace() {
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState(""),
    [page, go] = useState("Sign in"),
    [busy, wait] = useState(false),
    [msg, say] = useState(""),
    [rows, set] = useState<Project[]>([]),
    [dark, theme] = useState(false),
    [drawer, toggle] = useState(false);
  const [search, query] = useState(""),
    [approval, filter] = useState(""),
    [review, status] = useState(""),
    [reverse, sort] = useState(false);
  const [versions, history] = useState<Version[]>([]),
    [selected, select] = useState<Project>(),
    [left, first] = useState(0),
    [right, last] = useState(0);
  useEffect(() => {
    if (!account || !user) return;
    const { data } = account.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" || (session && session.user.id !== user)) {
        set([]);
        setUser("");
        history([]);
        select(undefined);
        go("Sign in");
        say("Session ended. Sign in again.");
      }
    });
    return () => data.subscription.unsubscribe();
  }, [user]);
  async function run(fn: () => Promise<void>) {
    if (busy) return;
    wait(true);
    say("");
    try {
      await fn();
    } catch (e) {
      setReady(true);
      say(
        e instanceof Error
          ? e.message
          : "Could not complete the operation. Refresh and try again.",
      );
    } finally {
      wait(false);
    }
  }
  async function refresh() {
    set(await projects());
  }
  async function enter() {
    const { uid } = await (await vault("init")).json();
    await refresh();
    setUser(uid);
    go("All briefs");
  }
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    queueMicrotask(() => {
      if (!account) {
        location.replace("/");
        return;
      }
      theme(localStorage.theme === "dark");
      const mode = params.get("mode");
      if (mode === "reset") go("Set password");
      else if (mode === "signup") go("Sign up");
      else if (mode === "recover") go("Recover password");
      else {
        void run(async () => {
          if (account && (await account.auth.getSession()).data.session) {
            await enter();
          } else if (mode !== "account") {
            location.replace("/");
            return;
          }
          setReady(true);
        });
        return;
      }
      setReady(true);
    });
    // Only restore a session on the first visit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  async function submit(data: FormData) {
    const auth = account!.auth,
      email = String(data.get("email")),
      password = String(data.get("password"));
    const url = location.origin + "/workspace";
    const res =
      page === "Sign in"
        ? await auth.signInWithPassword({ email, password })
        : page === "Sign up"
          ? await auth.signUp({
              email,
              password,
              options: { emailRedirectTo: url },
            })
          : page === "Recover password"
            ? await auth.resetPasswordForEmail(email, {
                redirectTo: url + "?mode=reset",
              })
            : await auth.updateUser({ password });
    if (res.error) throw Error(res.error.message);
    if (
      page === "Recover password" ||
      (page === "Sign up" && !("session" in res.data && res.data.session))
    ) {
      say("Check your email for the next step.");
      return;
    }
    window.history.replaceState(null, "", url);
    await enter();
  }
  const find = (id: string | null) => rows.find((x) => x.id === id);
  const clients = rows.filter((x) => x.kind === "client");
  const briefs = rows.filter((x) => x.kind === "brief");
  function mutate(
    x: Project | undefined,
    kind: string,
    parent: string | null,
    action: string,
  ) {
    const name = ["Rename", "Create"].includes(action)
      ? prompt(kind + " name", x?.name)?.trim()
      : x?.name;
    if (
      !name ||
      (action === "Delete" &&
        !confirm(
          "Permanently delete this " +
            kind +
            ", all versions and associated audio?",
        ))
    )
      return;
    void run(async () => {
      const db = account!.from("projects");
      if (!x || action === "Duplicate") {
        const payload = action === "Duplicate" ? x!.payload : {};
        await db
          .insert({
            workspace: user,
            kind,
            parent,
            name:
              action === "Duplicate" ? ("Copy of " + name).slice(0, 100) : name,
            payload,
            change: action,
          })
          .select("id")
          .single()
          .throwOnError();
      } else {
        const q =
          action === "Delete"
            ? db.delete()
            : db.update({
                name,
                change: action,
                archived: action === "Rename" ? x.archived : !x.archived,
              });
        await q
          .eq("id", x.id)
          .eq("revision", x.revision)
          .select("id")
          .single()
          .throwOnError();
        if (action === "Delete") await vault("clean");
      }
      await refresh();
    });
  }
  const action = (x: Project, label: string) => (
    <button onClick={() => mutate(x, x.kind, x.parent, label)}>{label}</button>
  );
  const settings = (
    <div className="stack">
      <h2>Account and privacy</h2>
      <p>
        Preview sends audio to this server. Live transcription and analysis use
        Google Gemini. Saves keep transcripts and revisions until deletion.
        Audio is optional. Archiving retains data. Provider and backup retention
        may continue after deletion.
      </p>
      <button
        onClick={() => {
          setUser("");
          go("Set password");
        }}
      >
        Change password
      </button>
      <button
        className="error"
        onClick={() => {
          if (
            prompt(
              "Delete your account, briefs and recordings permanently? Type DELETE.",
            ) === "DELETE"
          )
            void run(async () => {
              await vault("erase");
              await account!.auth.signOut({ scope: "local" });
              location.replace("/");
            });
        }}
      >
        Delete account and data
      </button>
    </div>
  );
  const visible = briefs
    .filter((x) => {
      const campaign = find(x.parent),
        client = find(campaign?.parent ?? null);
      return (
        (x.archived || !!client?.archived) === (page === "Archived") &&
        [client?.name, x.name]
          .join(" ")
          .toLowerCase()
          .includes(search.toLowerCase()) &&
        (!approval || x.payload.approval === approval) &&
        (!review || x.payload.review === review)
      );
    })
    .sort(
      (a, b) => (reverse ? 1 : -1) * a.updated_at.localeCompare(b.updated_at),
    );
  if (!ready) return null;
  return (
    <div className={"shell" + (dark ? " dark" : "")}>
      <header>
        <nav>
          <Link href="/" className="logo">
            <AudioLines />
            VoiceBrief
          </Link>
          <button
            aria-label="Toggle theme"
            onClick={() => {
              localStorage.theme = dark ? "light" : "dark";
              theme(!dark);
            }}
          >
            <SunMoon />
          </button>
          {user && (
            <>
              <button
                className="drawer"
                aria-expanded={drawer}
                aria-label="Navigation"
                onClick={() => toggle(!drawer)}
              >
                <Menu />
              </button>
              <button
                onClick={() => {
                  go("Settings");
                  toggle(false);
                }}
              >
                Account
              </button>
              <button
                onClick={() =>
                  run(async () => {
                    const r = await account!.auth.signOut();
                    if (r.error) throw Error("Sign out failed");
                    location.replace("/");
                  })
                }
              >
                Sign out
              </button>
            </>
          )}
        </nav>
      </header>
      {!user ? (
        <main className="auth">
          <section className="pad stack">
            <h1>{page}</h1>
            {!account && (
              <p className="warn">
                Supabase configuration required for accounts. Samples are
                available without sign-in.
              </p>
            )}
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault();
                const data = new FormData(e.currentTarget);
                void run(() => submit(data));
              }}
            >
              {page !== "Set password" && (
                <label>
                  Email
                  <input
                    required
                    autoComplete="email"
                    name="email"
                    type="email"
                  />
                </label>
              )}
              {page !== "Recover password" && (
                <label>
                  Password
                  <input
                    name="password"
                    autoComplete={
                      page === "Sign in" ? "current-password" : "new-password"
                    }
                    required
                    type="password"
                    minLength={8}
                  />
                </label>
              )}
              <button className="primary" disabled={!account || busy}>
                {page}
              </button>
            </form>
            <p role="status">{msg}</p>
            <div className="row">
              {modes
                .slice(0, 3)
                .filter((x) => x !== page)
                .map((x) => (
                  <button
                    key={x}
                    onClick={() => {
                      go(x);
                      say("");
                    }}
                  >
                    {x}
                  </button>
                ))}
            </div>
            <Link href="/?sample=1">Explore a demo brief</Link>
          </section>
        </main>
      ) : (
        <main className="desk">
          <aside className={drawer ? "stack open" : "stack"}>
            <strong>VoiceBrief</strong>
            <Link href="/">＋ New brief</Link>
            {pages.map((x) => (
              <button
                key={x}
                className={page === x ? "accent" : ""}
                onClick={() => {
                  go(x);
                  toggle(false);
                  select(undefined);
                  say("");
                }}
              >
                {x}
              </button>
            ))}
          </aside>
          <div className="stack">
            <div className="row between">
              <h1>Personal workspace</h1>
              <Link href="/">＋ New brief</Link>
            </div>
            <p role="status">{busy ? "Updating…" : msg}</p>
            {page === "Settings" ? (
              settings
            ) : page === "Clients" ? (
              <>
                <button
                  className="primary"
                  onClick={() => mutate(undefined, "client", null, "Create")}
                >
                  Create client
                </button>
                {clients.map((c) => (
                  <section key={c.id} className="pad stack">
                    <div className="row">
                      <strong>{c.name}</strong>
                      {action(c, "Rename")}
                      {action(c, c.archived ? "Restore" : "Archive")}
                    </div>
                    {rows
                      .filter((x) => x.parent === c.id)
                      .map((x) => (
                        <div key={x.id} className="row">
                          {x.name}
                          {action(x, "Rename")}
                          {action(x, "Delete")}
                          <Link href={"/?campaign=" + x.id}>New brief</Link>
                        </div>
                      ))}
                    <button
                      onClick={() =>
                        mutate(undefined, "campaign", c.id, "Create")
                      }
                    >
                      Add campaign
                    </button>
                  </section>
                ))}
              </>
            ) : (
              <>
                <div className="row">
                  <input
                    type="search"
                    placeholder="Search briefs or clients"
                    value={search}
                    onChange={(e) => query(e.target.value)}
                  />
                  {(["approval", "review"] as const).map((k) => (
                    <select
                      aria-label={k}
                      key={k}
                      onChange={(e) =>
                        (k === "approval" ? filter : status)(e.target.value)
                      }
                    >
                      <option value="">All {k} statuses</option>
                      {Array.from(new Set(briefs.map((x) => x.payload[k]))).map(
                        (v) => (
                          <option key={v}>{v}</option>
                        ),
                      )}
                    </select>
                  ))}
                  <button onClick={() => sort(!reverse)}>
                    {reverse ? "Oldest first" : "Recent first"}
                  </button>
                </div>
                {selected && versions.length > 0 && (
                  <section className="pad stack">
                    <h2>Compare revisions</h2>
                    <div className="compare">
                      {[left, right].map((v, i) => (
                        <div key={i}>
                          <select
                            aria-label={"Revision " + (i + 1)}
                            value={v}
                            onChange={(e) =>
                              (i ? last : first)(Number(e.target.value))
                            }
                          >
                            {versions.map((y, j) => (
                              <option key={j} value={j}>
                                r{y.revision} · {y.change}
                              </option>
                            ))}
                          </select>
                          <pre>{compare(versions[v])}</pre>
                        </div>
                      ))}
                    </div>
                    <button
                      onClick={() => {
                        if (confirm("Append the right revision as a new save?"))
                          void run(async () => {
                            const v = versions[right];
                            await saveProject(
                              selected,
                              v.name,
                              v.payload,
                              "Restored r" + v.revision,
                            );
                            select(undefined);
                            await refresh();
                          });
                      }}
                    >
                      Restore right revision
                    </button>
                    <button onClick={() => select(undefined)}>
                      Close history
                    </button>
                  </section>
                )}
                {!visible.length && (
                  <section className="pad stack">
                    <h2>No matching briefs</h2>
                    <p>
                      Create a client and campaign under Clients, then save your
                      first brief.
                    </p>
                    <Link href="/?sample=1">Try the music reversal demo</Link>
                  </section>
                )}
                {visible.map((x) => (
                  <section className="pad stack" key={x.id}>
                    <Link href={"/?brief=" + x.id}>
                      <strong>{x.name}</strong>
                    </Link>
                    <small>
                      {find(find(x.parent)?.parent ?? null)?.name} /{" "}
                      {find(x.parent)?.name} · {x.payload.demo ? "Demo · " : ""}
                      {x.payload.notes.length} notes ·{" "}
                      {new Date(x.updated_at).toLocaleString()}
                    </small>
                    <div>
                      {x.payload.approval.replaceAll("_", " ")} ·{" "}
                      {x.payload.review} · r{x.revision}
                    </div>
                    <div className="row">
                      {action(x, "Duplicate")}
                      {action(x, x.archived ? "Restore" : "Archive")}
                      {action(x, "Delete")}
                      <button
                        onClick={() =>
                          run(async () => {
                            const v = (
                              await account!
                                .from("brief_versions")
                                .select("*")
                                .eq("brief", x.id)
                                .order("revision", { ascending: false })
                                .throwOnError()
                            ).data;
                            history(v);
                            first(Math.min(1, v.length - 1));
                            last(0);
                            select(x);
                            scrollTo(0, 0);
                          })
                        }
                      >
                        History
                      </button>
                    </div>
                  </section>
                ))}
              </>
            )}
          </div>
        </main>
      )}
    </div>
  );
}
