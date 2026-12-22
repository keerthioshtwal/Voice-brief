"use client";
import { account } from "../lib/account";
import { Studio } from "../components/Studio";
import { reopen } from "../components/Save";
import type { Project } from "../lib/projects";
import { useState, useRef, useEffect } from "react";
import { Moon, Sun, Plus, FileText, ListChecks, Play } from "lucide-react";
import { Conversation } from "../components/Conversation";
import { demos } from "../lib/context/demos";

import { Wave, Empty, Clip } from "../components/ui";
import { Handoff } from "../components/Brief";
import { samples } from "../lib/samples";

export default function Home() {
  const [dark, theme] = useState(false),
    [session, start] = useState({ key: 0, index: -1 }),
    [active, flag] = useState(false);
  const [initial, load] = useState<Project>(),
    [problem, warn] = useState("");
  useEffect(() => {
    const p = new URLSearchParams(location.search),
      id = p.get("brief");
    if (id)
      void reopen(id)
        .then((x) => {
          load(x);
          start({ key: 1, index: -1 });
          flag(true);
        })
        .catch(() => warn("Could not reopen. Check your session and reload."));
    else if (p.has("sample"))
      queueMicrotask(() => {
        start({ key: 1, index: samples.length });
        flag(true);
      });
  }, []);
  useEffect(() => {
    if (!account) return;
    const { data } = account.auth.onAuthStateChange((event, session) => {
      if (
        event === "SIGNED_OUT" ||
        (initial && session && session.user.id !== initial.workspace)
      ) {
        load(undefined);
        start((prev) => ({ key: prev.key + 1, index: -1 }));
        flag(false);
        warn("Session ended. Reopen your saved brief after signing in.");
      }
    });
    return () => data.subscription.unsubscribe();
  }, [initial]);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const pref = localStorage.getItem("theme");
    queueMicrotask(() =>
      theme(
        pref
          ? pref === "dark"
          : matchMedia("(prefers-color-scheme: dark)").matches,
      ),
    );
  }, []);
  function reset(index = -1) {
    if (
      active &&
      session.index < 0 &&
      !confirm("Clear the current session and unsaved changes?")
    )
      return;
    warn("");
    load(undefined);
    window.history.replaceState(null, "", "/");
    start({ key: session.key + 1, index });
    flag(index >= 0);
    dialog.current?.close();
  }
  return (
    <div className={"shell" + (dark ? " dark" : "")}>
      <Studio
        demo={session.index >= 0}
        newBrief={() => reset()}
        toggle={() => {
          localStorage.setItem("theme", dark ? "light" : "dark");
          theme(!dark);
        }}
      >
        <header>
          <nav>
            <div className="logo">
              <Wave values={[8, 17, 24, 14, 8]} />
              VoiceBrief
            </div>
            <button
              className="accent"
              onClick={() => dialog.current?.showModal()}
            >
              <Play />
              Try sample
            </button>
            <button
              aria-label="Toggle theme"
              onClick={() => {
                localStorage.setItem("theme", dark ? "light" : "dark");
                theme(!dark);
              }}
            >
              {dark ? <Sun /> : <Moon />}
            </button>
            {active && (
              <button
                className="outline"
                aria-label="New brief"
                title="New brief"
                onClick={() => reset()}
              >
                <Plus />
                New brief
              </button>
            )}
          </nav>
        </header>
        <dialog ref={dialog}>
          <div className="stack">
            <h3>Try a sample</h3>
            <p>
              Transcript-only demos with precomputed data. Opening a sample
              replaces this workspace.
            </p>
            {demos.map((s, i) => (
              <button
                key={s.name}
                className="outline"
                onClick={() => reset(samples.length + i)}
              >
                {s.name}
              </button>
            ))}
            <small>Single-note samples</small>
            {samples.map((s, i) => (
              <button className="outline" key={i} onClick={() => reset(i)}>
                {s.name}
              </button>
            ))}
            <button onClick={() => dialog.current?.close()}>Cancel</button>
          </div>
        </dialog>
        {problem && <p role="alert">{problem}</p>}
        {samples[session.index] ? (
          <Legacy key={session.key} sample={samples[session.index]} />
        ) : (
          <Conversation
            initial={initial}
            key={session.key}
            demo={
              initial
                ? demos.find((d) => d.name === initial.payload.demo)
                : demos[session.index - samples.length]
            }
            activate={() => flag(true)}
          />
        )}
      </Studio>
    </div>
  );
}
function Legacy({ sample }: { sample: (typeof samples)[number] }) {
  const [segments, set] = useState(sample.transcript.segments),
    [editing, edit] = useState(false),
    [ready, show] = useState(false),
    [stale, expire] = useState(false);
  const changed = segments.some(
    (s, i) => s.text !== sample.transcript.segments[i].text,
  );
  return (
    <main>
      <h1>{sample.name}</h1>
      <p>Sample mode · Transcript only · Precomputed results</p>
      <div className="grid">
        <div className="left">
          <section>
            <h2>
              <FileText />
              Transcript
            </h2>
            <div className="pad stack">
              <small>Hinglish · Timestamps unavailable</small>
              {segments.map((s, i) =>
                editing ? (
                  <textarea
                    key={s.id}
                    aria-label={"Segment " + (i + 1)}
                    value={s.text}
                    onChange={(e) => {
                      set(
                        segments.map((t) =>
                          t === s ? { ...t, text: e.target.value } : t,
                        ),
                      );
                      expire(ready);
                    }}
                  />
                ) : (
                  <div key={s.id}>{s.text}</div>
                ),
              )}
              <div className="row">
                <button onClick={() => edit(!editing)}>
                  {editing ? "Done" : "Edit transcript"}
                </button>
                <Clip
                  label="Copy transcript"
                  text={segments.map((s) => s.text).join("\n")}
                />
                {changed && (
                  <button
                    onClick={() => {
                      set(sample.transcript.segments);
                      edit(false);
                    }}
                  >
                    Restore original
                  </button>
                )}
              </div>
              {(!ready || stale) && (
                <button
                  disabled={changed || editing}
                  className="primary"
                  onClick={() => {
                    show(true);
                    expire(false);
                  }}
                >
                  {stale ? "Regenerate brief" : "Generate brief"}
                </button>
              )}
            </div>
          </section>
        </div>
        <section>
          <h2>
            <ListChecks />
            Revision brief
          </h2>
          {stale ? (
            <p className="pad warn">
              Brief outdated. Restore original and regenerate.
            </p>
          ) : ready ? (
            <Handoff
              brief={sample.brief}
              segments={segments}
              edited={() => false}
              seek={() => {}}
              busy={false}
              regenerate={async (tasks) =>
                "Thanks! " +
                tasks.join(" ") +
                (sample.brief.publishingPermission === "explicitly_blocked"
                  ? " We’ll hold off on posting."
                  : "")
              }
            />
          ) : (
            <Empty />
          )}
        </section>
      </div>
    </main>
  );
}
