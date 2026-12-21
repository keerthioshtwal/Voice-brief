"use client";
import { useState, useRef, useEffect } from "react";
import {
  Moon,
  Sun,
  Plus,
  AudioLines,
  Upload,
  FileText,
  ListChecks,
  Play,
  LockKeyhole,
  Pencil,
  RotateCcw,
  Sparkles,
  X,
} from "lucide-react";
import { Recorder } from "../components/Recorder";
import { Player } from "../components/Player";
import { Wave, Empty, Clip, clock } from "../components/ui";
import { Handoff } from "../components/Brief";
import { samples } from "../lib/samples";
import type { Transcript, Segment, Brief } from "../lib/schema";
export default function Home() {
  const [dark, theme] = useState(false),
    [session, start] = useState({ key: 0, index: -1 }),
    [active, flag] = useState(false);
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
    start({ key: session.key + 1, index });
    flag(index >= 0);
    dialog.current?.close();
  }
  return (
    <div className={"shell" + (dark ? " dark" : "")}>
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
            Transcript-only demos with precomputed briefs. Opening a sample
            replaces this workspace.
          </p>
          {samples.map((s, i) => (
            <button className="outline" key={i} onClick={() => reset(i)}>
              {s.name}
            </button>
          ))}
          <button onClick={() => dialog.current?.close()}>Cancel</button>
        </div>
      </dialog>
      <Workspace
        key={session.key}
        sample={samples[session.index]}
        flag={flag}
        reset={() => reset()}
      />
    </div>
  );
}
function Workspace({
  sample,
  flag,
  reset,
}: {
  sample?: (typeof samples)[number];
  flag: (b: boolean) => void;
  reset: () => void;
}) {
  const [file, save] = useState<File>(),
    [wav, preview] = useState<ArrayBuffer>(),
    [time, tick] = useState(0),
    [drag, hover] = useState(false);
  const [original, store] = useState<Transcript | undefined>(
      sample?.transcript,
    ),
    [segments, update] = useState(sample?.transcript.segments || []),
    [editing, edit] = useState(false);
  const [brief, show] = useState<Brief>(),
    [stale, expire] = useState(false),
    [busy, wait] = useState(""),
    [error, fail] = useState("");
  const input = useRef<HTMLInputElement>(null),
    audio = useRef<HTMLAudioElement>(null),
    current = useRef<AbortController | null>(null);
  useEffect(() => () => current.current?.abort(), []);
  function cancel() {
    current.current?.abort();
    wait("");
    fail("");
  }
  async function run<T>(action: string, body: BodyInit, message: string) {
    cancel();
    const c = new AbortController();
    current.current = c;
    wait(message);
    try {
      const r = await fetch("/api/" + action, {
        method: "POST",
        body,
        headers: { "x-voicebrief": "1" },
        signal: c.signal,
      });
      if (!r.ok) throw new Error((await r.json()).error);
      const result = await (action === "preview" ? r.arrayBuffer() : r.json());
      if (!c.signal.aborted) return result as T;
    } catch (e) {
      if (!c.signal.aborted)
        fail(
          e instanceof Error && !(e instanceof SyntaxError)
            ? e.message
            : "Request failed. Retry or replace audio.",
        );
    } finally {
      if (!c.signal.aborted) wait("");
    }
  }
  async function load(f?: File) {
    if (!f) return;
    cancel();
    if (!f.size || f.size > 1e7)
      return fail(f.size ? "File exceeds 10 MB." : "Empty recording.");
    flag(true);
    save(f);
    preview(undefined);
    store(undefined);
    update([]);
    show(undefined);
    tick(0);
    edit(false);
    expire(false);
    const buffer = await run<ArrayBuffer>("preview", f, "Validating audio…");
    if (buffer) preview(buffer);
  }
  const edited = (s: Segment) =>
    original?.segments.find((x) => x.id === s.id)?.text !== s.text;
  const changed = segments.some(edited);
  function change(next: Segment[]) {
    cancel();
    update(next);
    if (brief) expire(true);
  }
  const payload = segments.map(({ id, text }) => ({ id, text }));
  async function generate() {
    if (sample) {
      show(sample.brief);
      expire(false);
      return;
    }
    const result = await run<Brief>(
      "generate-brief",
      JSON.stringify({ segments: payload }),
      "Generating brief…",
    );
    if (result) {
      show(result);
      expire(false);
    }
  }
  function seek(ms: number) {
    if (audio.current) {
      audio.current.currentTime = ms / 1000;
      tick(ms / 1000);
    }
  }
  const ready = !!file || !!sample;
  return (
    <main>
      <h1>{sample ? sample.name : "New voice brief"}</h1>
      <p>
        {sample
          ? "Sample mode · Transcript only · Precomputed results"
          : "Turn client voice notes into clear revision instructions."}
      </p>
      <div className="grid">
        <div className="left">
          {!sample && (
            <section>
              <h2>
                <AudioLines />
                Voice note{file && <span className="badge">Live AI</span>}
              </h2>
              <input
                hidden
                type="file"
                ref={input}
                aria-label="Choose audio"
                accept=".mp3,.wav,.m4a,.ogg,.opus,.webm,audio/*"
                onChange={(e) => {
                  load(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
              <div className="pad">
                {!file ? (
                  <>
                    <div
                      className={"drop" + (drag ? " drag" : "")}
                      onDragOver={(e) => {
                        e.preventDefault();
                        hover(true);
                      }}
                      onDragLeave={() => hover(false)}
                      onDrop={(e) => {
                        e.preventDefault();
                        hover(false);
                        if (e.dataTransfer.files.length !== 1)
                          return fail("Choose one audio file.");
                        load(e.dataTransfer.files[0]);
                      }}
                    >
                      <Wave />
                      <h3>
                        {drag ? "Release to upload" : "Drop a voice note here"}
                      </h3>
                      <p>or choose a file from your device</p>
                      <button
                        className="primary"
                        onClick={() => input.current?.click()}
                      >
                        <Upload />
                        Upload audio
                      </button>
                    </div>
                    <Recorder onFile={load} />
                    <p className="formats">
                      MP3, WAV, M4A, OGG, OPUS, WebM · 10 MB max · 5 min
                    </p>
                  </>
                ) : (
                  <div className="stack">
                    <div className="row between">
                      <b>{file.name}</b>
                      <button onClick={() => input.current?.click()}>
                        Replace
                      </button>
                      <button onClick={reset}>
                        <X />
                        Remove
                      </button>
                    </div>
                    {wav ? (
                      <>
                        <Player
                          wav={wav}
                          audio={audio}
                          time={time}
                          onTime={tick}
                        />
                        <small>
                          Live AI sends audio to Google Gemini for transcription
                          and reviewed text for generation. Google’s data
                          policies apply.
                        </small>
                        {!original && (
                          <button
                            className="primary"
                            disabled={!!busy}
                            onClick={async () => {
                              const t = await run<Transcript>(
                                "transcribe",
                                file,
                                "Transcribing audio…",
                              );
                              if (t) {
                                store(t);
                                update(t.segments);
                              }
                            }}
                          >
                            Transcribe audio
                          </button>
                        )}
                      </>
                    ) : (
                      !busy && (
                        <button onClick={() => load(file)}>
                          Retry validation
                        </button>
                      )
                    )}
                  </div>
                )}
              </div>
            </section>
          )}
          {!ready && (
            <small className="actions">
              <LockKeyhole size={15} />
              Audio stays off AI services until you transcribe.
            </small>
          )}
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          {busy && (
            <div className="row" role="status">
              <progress style={{ width: 60 }} />
              {busy}
              <button onClick={cancel}>Cancel</button>
            </div>
          )}
          <section>
            <h2>
              <FileText />
              Transcript
            </h2>
            {!original ? (
              <p className="pad">
                Your transcript will appear here after transcription.
              </p>
            ) : (
              <div className="stack pad">
                <div className="row">
                  <span className="badge">{original.language}</span>
                  {!sample && <time>{clock(original.durationSeconds)}</time>}
                  <small>
                    {segments[0]?.startMs == null
                      ? "Timestamps unavailable"
                      : "Approximate timestamps"}
                  </small>
                </div>
                <div>
                  {segments.map((s, i) => (
                    <div
                      key={s.id}
                      className={
                        "segment" +
                        (s.startMs !== null &&
                        time * 1000 >= s.startMs &&
                        time * 1000 < s.endMs!
                          ? " highlight"
                          : "")
                      }
                    >
                      {s.startMs !== null && (
                        <button onClick={() => seek(s.startMs!)}>
                          <time>≈ {clock(s.startMs / 1000)}</time>
                        </button>
                      )}
                      {editing ? (
                        <textarea
                          aria-label={"Segment " + (i + 1)}
                          maxLength={1200}
                          value={s.text}
                          onChange={(e) =>
                            change(
                              segments.map((x) =>
                                x === s ? { ...s, text: e.target.value } : x,
                              ),
                            )
                          }
                        />
                      ) : (
                        s.text
                      )}
                      {edited(s) && <small className="badge">Edited</small>}
                    </div>
                  ))}
                </div>
                <div className="row">
                  <button onClick={() => edit(!editing)}>
                    <Pencil />
                    {editing ? "Done" : "Edit transcript"}
                  </button>
                  <Clip
                    label="Copy transcript"
                    text={segments.map((s) => s.text).join("\n")}
                  />
                  {changed && (
                    <button
                      onClick={() => {
                        change(original.segments);
                        edit(false);
                      }}
                    >
                      <RotateCcw />
                      Restore original
                    </button>
                  )}
                </div>
                {sample && changed && (
                  <small>
                    Restore the sample transcript to use its precomputed brief.
                  </small>
                )}
                {(!brief || stale) && (
                  <button
                    className="primary"
                    disabled={
                      !!busy ||
                      editing ||
                      (sample && changed) ||
                      segments.some((s) => !s.text.trim())
                    }
                    onClick={generate}
                  >
                    <Sparkles />
                    {stale ? "Regenerate brief" : "Generate brief"}
                  </button>
                )}
              </div>
            )}
          </section>
        </div>
        <section>
          <h2>
            <ListChecks />
            Revision brief
          </h2>
          {stale ? (
            <p className="pad warn">
              Brief outdated. Regenerate from the reviewed transcript.
            </p>
          ) : brief ? (
            <Handoff
              brief={brief}
              segments={segments}
              edited={edited}
              seek={seek}
              busy={!!busy}
              regenerate={async (tasks) =>
                sample
                  ? "Thanks for the feedback! " +
                    (tasks.length
                      ? "Here’s the updated checklist: " + tasks.join(" ")
                      : "We’ve noted your feedback.") +
                    (sample.brief.publishingPermission === "explicitly_blocked"
                      ? " We’ll hold off on posting."
                      : "")
                  : (
                      await run<{ suggestedReply: string }>(
                        "generate-brief",
                        JSON.stringify({ segments: payload, replyFor: tasks }),
                        "Updating reply…",
                      )
                    )?.suggestedReply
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
