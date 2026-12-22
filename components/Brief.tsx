import { useStudio } from "./Studio";
import { useState } from "react";
import { Pencil, Trash2, RefreshCw } from "lucide-react";
import type { Brief, Segment, Result } from "../lib/schema";
import { Clip, clock } from "./ui";
export function Handoff({
  brief: b,
  segments,
  edited,
  seek,
  regenerate,
  busy,
}: {
  brief: Brief;
  segments: Segment[];
  edited: (s: Segment) => boolean;
  seek: (t: number) => void;
  regenerate: (tasks: string[]) => Promise<string | undefined>;
  busy: boolean;
}) {
  const studio = useStudio();
  const [tasks, set] = useState(
    b.tasks.map((t) => ({ ...t, done: false, edit: false, manual: false })),
  );
  const [reply, write] = useState(b.suggestedReply),
    [dirty, mark] = useState(false);
  const list =
    tasks
      .map(
        (t, i) => i + 1 + ". " + t.instruction + (t.manual ? " (edited)" : ""),
      )
      .join("\n") || "No active revisions.";
  const status = "Creative approval — " + b.approvalStatus.replaceAll("_", " ");
  const publishing =
    "Publishing — " + b.publishingPermission.replaceAll("_", " ");
  const warning = b.review.length
    ? "Needs human review — " + b.review.join(", ")
    : "";
  const full = [
    status,
    publishing,
    warning,
    b.summary,
    "Editor checklist\n" + list,
    b.corrections.length
      ? "Corrections\n" + b.corrections.map((c) => c.description).join("\n")
      : "",
    b.clarifications.length
      ? "Clarifications\n" + b.clarifications.map((c) => c.question).join("\n")
      : "",
    reply && !dirty ? "Suggested reply\n" + reply : "",
  ]
    .filter(Boolean)
    .join("\n\n");
  function sources(items: Result["approvalEvidence"]) {
    return (
      !!items.length && (
        <details>
          <summary>View source</summary>
          {items.map((e, i) => {
            const s = segments.find((x) => x.id === e.segmentId)!;
            return (
              <blockquote key={i}>
                “{e.quote}”<br />
                <small>
                  {edited(s)
                    ? "User-edited transcript"
                    : "Transcript evidence matched"}{" "}
                  ·{" "}
                  {s.startMs === null ? (
                    "Audio evidence unavailable"
                  ) : (
                    <button onClick={() => seek(s.startMs!)}>
                      ≈ {clock(s.startMs / 1000)}
                    </button>
                  )}
                </small>
              </blockquote>
            );
          })}
        </details>
      )
    );
  }
  return (
    <div className="pad stack">
      {warning && (
        <p className="warn">{warning}. Unsupported content withheld.</p>
      )}
      <div>
        <span className="badge">{status}</span>
        {sources(b.approvalEvidence)}
        <b
          className={
            b.publishingPermission === "explicitly_blocked" ? "error" : ""
          }
        >
          {publishing}
        </b>
        {sources(b.publishingEvidence)}
        <p>{b.summary}</p>
      </div>
      <hr />
      <div className="row between">
        <h3>Editor checklist</h3>
        <Clip label="Copy checklist" text={list} />
      </div>
      {!tasks.length && <p>No active revisions.</p>}
      {tasks.map((t, i) => {
        function patch(change: Partial<typeof t>) {
          set(tasks.map((x) => (x === t ? { ...x, ...change } : x)));
        }
        return (
          <div key={t.id}>
            <div className="row">
              <input
                type="checkbox"
                aria-label={"Complete task " + (i + 1)}
                checked={t.done}
                onChange={() => patch({ done: !t.done })}
              />
              <b>{i + 1}.</b>
              {t.edit ? (
                <textarea
                  aria-label="Edit instruction"
                  maxLength={1200}
                  value={t.instruction}
                  onChange={(e) => {
                    patch({ instruction: e.target.value, manual: true });
                    mark(true);
                  }}
                />
              ) : (
                <span
                  style={{
                    flex: 1,
                    textDecoration: t.done ? "line-through" : "",
                  }}
                >
                  {t.instruction}
                </span>
              )}
              <button
                disabled={busy || !t.instruction.trim()}
                aria-label="Edit task"
                onClick={() => patch({ edit: !t.edit })}
              >
                {t.edit ? "Done" : <Pencil />}
              </button>
              <button
                disabled={busy}
                aria-label="Remove task"
                onClick={() => {
                  set(tasks.filter((x) => x !== t));
                  mark(true);
                }}
              >
                <Trash2 />
              </button>
            </div>
            <small>
              {t.category}
              {t.manual ? " · Edited task, source refers to original" : ""}
            </small>
            {sources(t.evidence)}
          </div>
        );
      })}
      {tasks.some((t) => t.manual) || tasks.length !== b.tasks.length ? (
        <small className="warn">
          Summary and status reflect the original brief.
        </small>
      ) : null}
      {!!b.corrections.length && <h3>Corrections</h3>}
      {b.corrections.map((c, i) => (
        <div key={i}>
          {c.description}
          {sources(c.evidence)}
        </div>
      ))}
      {!!b.clarifications.length && <h3>Clarifications</h3>}
      {b.clarifications.map((c, i) => (
        <div key={i}>
          {c.question}
          {sources(c.evidence)}
        </div>
      ))}
      <hr />
      <h3>Suggested client reply</h3>
      {dirty && (
        <small className="warn">
          Checklist changed. Update the reply before sharing.
        </small>
      )}
      <textarea
        aria-label="Client reply"
        rows={4}
        disabled={busy}
        value={reply}
        placeholder="Review the evidence and write your reply"
        onChange={(e) => {
          write(e.target.value);
          mark(false);
        }}
      />
      <div className="row between">
        <button
          disabled={busy || tasks.some((t) => t.edit)}
          onClick={async () => {
            const fresh = await regenerate(tasks.map((t) => t.instruction));
            if (fresh) {
              write(fresh);
              mark(false);
            }
          }}
        >
          <RefreshCw />
          Regenerate reply
        </button>
        {reply && <Clip text={reply} label="Copy reply" />}
        {reply && studio && (
          <button onClick={() => studio.voice(reply)}>Voice reply</button>
        )}
      </div>
      <div className="outline actions">
        <Clip label="Copy full brief" text={full} />
      </div>
    </div>
  );
}
