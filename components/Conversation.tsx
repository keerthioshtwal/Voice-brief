import { ManualBrief } from "./ManualBrief";
import { TranscriptTools } from "./TranscriptTools";
import type { Project } from "../lib/projects";
import { useState, useRef } from "react";
import {
  AudioLines,
  Upload,
  LockKeyhole,
  ListChecks,
  Sparkles,
  Plus,
} from "lucide-react";
import { Wave, Empty, clock } from "./ui";
import { Recorder } from "./Recorder";
import { Card, exclusive, replay } from "./Timeline";
import { Handoff } from "./Brief";
import { ContextBrief } from "./ContextBrief";
import { useConversation, type Demo } from "./useConversation";
import { limits } from "../lib/limits";
export function Conversation({
  demo,
  activate,
  initial,
}: {
  initial?: Project;
  demo?: Demo;
  activate: () => void;
}) {
  const [project, updated] = useState(initial);
  const [savedDraft, saveDraft] = useState(""),
    c = useConversation(demo, initial?.payload),
    input = useRef<HTMLInputElement>(null),
    replace = useRef<string | undefined>(undefined),
    [drag, hover] = useState(false),
    [name, title] = useState(initial?.name || demo?.name || "New voice brief");
  const { notes, analysis } = c;
  const total = notes.reduce((a, n) => a + n.seconds, 0);
  const ready = notes.filter((n) => n.original).length;
  const pending = notes.filter((n) => n.wav && !n.original);
  function pick(id?: string) {
    replace.current = id;
    input.current!.multiple = !id;
    input.current!.click();
  }
  function add(files: File[], id?: string) {
    activate();
    c.add(files, id);
  }
  return (
    <main
      onPlayCapture={(e) => {
        if (e.target instanceof HTMLAudioElement) exclusive(e.target);
      }}
      onDragOver={(e) => {
        if (!demo && e.dataTransfer.types.includes("Files")) {
          e.preventDefault();
          hover(true);
        }
      }}
      onDragLeave={() => hover(false)}
      onDrop={(e) => {
        e.preventDefault();
        hover(false);
        if (!demo) add(Array.from(e.dataTransfer.files));
      }}
    >
      <div className="row between heading">
        <input
          aria-label="Brief name"
          value={name}
          maxLength={100}
          onFocus={(e) => e.target.select()}
          onChange={(e) => title(e.target.value)}
        />
        {notes.length > 0 && !demo && (
          <button className="primary" onClick={() => pick()}>
            <Plus />
            Add recording
          </button>
        )}
      </div>
      <p>
        {demo
          ? "Sample conversation · Transcript only · Precomputed statements"
          : notes.length
            ? notes.length +
              " of " +
              limits.notes +
              " notes · " +
              clock(total) +
              " of " +
              limits.totalSeconds / 60 +
              " min · " +
              ready +
              " transcribed"
            : "Preview sends audio to this server. Live AI uses Google Gemini. Audio stays temporary unless you choose to save it."}
      </p>
      <div className={"grid" + (drag ? " drag" : "")}>
        <div className="left">
          <input
            hidden
            ref={input}
            type="file"
            aria-label="Choose audio"
            multiple
            accept=".mp3,.wav,.m4a,.ogg,.opus,.webm,.mp4,.mov,audio/*"
            onChange={(e) => {
              add(Array.from(e.target.files || []), replace.current);
              e.target.value = "";
            }}
          />
          {!demo && (
            <section>
              {!notes.length && (
                <h2>
                  <AudioLines />
                  Conversation
                </h2>
              )}
              <div className={notes.length ? "compact" : "pad"}>
                {!notes.length ? (
                  <div className={"drop" + (drag ? " drag" : "")}>
                    <Wave />
                    <h3>Drop voice notes here</h3>
                    <p>or choose files from your device</p>
                    <button className="primary" onClick={() => pick()}>
                      <Upload />
                      Upload audio
                    </button>
                  </div>
                ) : (
                  <small>Drop more audio here or record another note.</small>
                )}
                <Recorder onFile={(f) => add([f])} />
                <details className="paste">
                  <summary>Language hint · {c.language || "Auto"}</summary>
                  <label>
                    Speech language
                    <select
                      value={c.language}
                      onChange={(e) => c.hint(e.target.value)}
                    >
                      <option value="">Auto</option>
                      {[
                        "English",
                        "Hindi",
                        "Hinglish",
                        "Kannada",
                        "Tamil",
                        "Telugu",
                        "Malayalam",
                        "Marathi",
                        "Bengali",
                        "Gujarati",
                      ].map((l) => (
                        <option key={l}>{l}</option>
                      ))}
                    </select>
                  </label>
                  <small>
                    Optional hint for the next transcription. Recognition
                    depends on the provider.
                  </small>
                </details>
                <details className="paste">
                  <summary>Paste feedback</summary>
                  <form
                    className="stack"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const value = String(
                        new FormData(e.currentTarget).get("text") || "",
                      );
                      if (!value.trim()) return;
                      activate();
                      c.paste(value);
                      if (
                        value.split(/\r?\n/).length <= 160 &&
                        value.split(/\r?\n/).every((l) => l.length <= 1200)
                      )
                        e.currentTarget.reset();
                    }}
                  >
                    <textarea
                      name="text"
                      aria-label="Client feedback"
                      placeholder="One message per line"
                      maxLength={limits.context}
                      required
                    />
                    <button disabled={notes.length >= limits.notes}>
                      Add text note
                    </button>
                  </form>
                </details>
                <p className="formats">
                  MP3, WAV, M4A, OGG, OPUS, WebM · {limits.bytes / 1e6} MB /{" "}
                  {limits.seconds / 60} min each
                  <br />
                  {limits.notes} notes · {limits.totalSeconds / 60} minutes ·{" "}
                  {limits.totalBytes / 1e6} MB total
                </p>
              </div>
            </section>
          )}
          {!demo && (
            <small className="privacy">
              <LockKeyhole />
              <span>
                Preview runs on this server. Gemini receives audio when you
                transcribe, then text and speaker labels when you generate.
              </span>
            </small>
          )}
          {notes.length > 1 && (
            <div className="row between">
              <h3>Conversation timeline</h3>
              {pending.length > 0 && (
                <button
                  className="outline"
                  onClick={() => c.enqueue(pending.map((x) => x.id))}
                >
                  Transcribe all pending
                </button>
              )}
              {notes.some((n) =>
                ["Queued", "Transcribing", "Validating"].includes(n.status),
              ) && (
                <button
                  onClick={() =>
                    notes
                      .filter((n) =>
                        ["Queued", "Transcribing", "Validating"].includes(
                          n.status,
                        ),
                      )
                      .forEach((n) => c.cancel(n.id))
                  }
                >
                  Cancel batch
                </button>
              )}
            </div>
          )}
          {notes.map((n, i) => (
            <div className="stack" key={n.id}>
              <Card n={n} i={i} c={c} replace={() => pick(n.id)} />
              {n.original && <TranscriptTools note={n} />}
            </div>
          ))}
          {notes.length > 1 && (
            <label>
              <input
                type="checkbox"
                checked={c.confirmed}
                onChange={(e) => c.order(e.target.checked)}
              />
              I confirm these notes are in conversation order.
            </label>
          )}
          {!c.confirmed && notes.length > 1 && (
            <small>
              Drag the note number or use the arrows. Unconfirmed order holds
              back replacements and approvals.
            </small>
          )}
          {c.error && (
            <p role="alert" className="error">
              {c.error}
            </p>
          )}
          {!demo && ready > 0 && !c.busy && (!analysis || c.stale) && (
            <ManualBrief
              key={notes.map((n) => n.id + "-" + n.revision).join(",")}
              notes={notes}
              create={c.manual}
            />
          )}
          {demo && c.changed && (
            <small>
              Restore sample text to use its precomputed statements.
            </small>
          )}
          {c.busy ? (
            <div role="status" className="row">
              <progress />
              Reconciling notes…<button onClick={c.stop}>Cancel</button>
            </div>
          ) : (
            ready > 0 &&
            (!analysis || c.stale) && (
              <button
                className="primary"
                disabled={
                  !!(demo && c.changed) ||
                  notes.some((n) => n.segments.some((s) => !s.text.trim()))
                }
                onClick={c.generate}
              >
                <Sparkles />
                {c.partial
                  ? "Analyze incomplete conversation"
                  : c.stale
                    ? "Regenerate brief"
                    : "Generate brief"}
              </button>
            )
          )}
        </div>
        <section>
          <h2>
            <ListChecks />
            Revision brief
          </h2>
          {c.stale ? (
            <div className="pad stack">
              <p className="warn">
                Brief outdated. Previous decisions are inactive. Regenerate and
                review again.
              </p>
              {savedDraft && (
                <details>
                  <summary>Previous written reply · outdated</summary>
                  <p>{savedDraft}</p>
                </details>
              )}
            </div>
          ) : analysis && "atoms" in analysis ? (
            <ContextBrief
              onSaved={updated}
              initial={project}
              restored={c.version === 0 ? initial?.payload : undefined}
              demoName={demo?.name}
              key={c.version}
              onDraft={saveDraft}
              analysis={analysis}
              notes={notes}
              name={name}
              replay={replay}
            />
          ) : analysis ? (
            <Handoff
              brief={analysis}
              segments={notes[0].segments}
              edited={() => c.changed}
              seek={(ms) => {
                const el = document.querySelector("audio");
                if (el) el.currentTime = ms / 1000;
              }}
              regenerate={async (tasks) => "Thanks! " + tasks.join(" ")}
              busy={false}
            />
          ) : (
            <Empty />
          )}
        </section>
      </div>
    </main>
  );
}
