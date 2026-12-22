import { useStudio } from "./Studio";
import { Save } from "./Save";
import type { Project, Saved } from "../lib/projects";
import { useState } from "react";
import { Pencil, Trash2, Play, RefreshCw } from "lucide-react";
import type { Atom, Review, Analysis, Conflict } from "../lib/context/model";
import { derive, composeReply, type Work } from "../lib/context/brief";
import type { Recording } from "./useConversation";
import { Clip, clock } from "./ui";
const human = (s: string) => s.replaceAll("_", " ");
function ReviewBox({
  c,
  record,
  decisions,
}: {
  c: Conflict;
  record: (r: Review) => void;
  decisions: boolean;
}) {
  const [choice, choose] = useState<Review["choice"]>("Clarify"),
    [reason, write] = useState("");
  return (
    <div className="stack">
      <select
        aria-label="Resolution"
        value={choice}
        onChange={(e) => choose(e.target.value as Review["choice"])}
      >
        {!decisions && (
          <>
            <option value="Earlier">Accept earlier</option>
            <option value="Later">Accept later</option>
            <option value="Both">Keep both if compatible</option>
            <option value="Custom">Custom resolution</option>
          </>
        )}
        <option value="Ignore">Ignore this pair</option>
        <option value="Clarify">Request clarification</option>
      </select>
      <textarea
        aria-label="Review explanation"
        maxLength={1000}
        placeholder={
          choice === "Custom"
            ? "Write your editor instruction"
            : "Optional explanation"
        }
        value={reason}
        onChange={(e) => write(e.target.value)}
      />
      <button
        className="outline"
        disabled={choice === "Custom" && !reason.trim()}
        onClick={() =>
          record({
            id: c.id,
            choice,
            reason: reason.trim(),
            original: c.resolution,
            date: new Date().toISOString(),
          })
        }
      >
        Save review
      </button>
    </div>
  );
}
export function ContextBrief({
  analysis: a,
  onSaved,
  initial,
  restored,
  demoName,
  notes,
  name,
  replay,
  onDraft,
}: {
  onSaved: (x: Project) => void;
  initial?: Project;
  restored?: Saved;
  demoName?: string;
  onDraft: (text: string) => void;
  analysis: Analysis;
  notes: Recording[];
  name: string;
  replay: (a: Atom) => void;
}) {
  const [history, record] = useState<Review[]>(restored?.history || []),
    [edits, edit] = useState<Record<string, string | null>>(
      restored?.edits || {},
    ),
    [writing, open] = useState(""),
    [dirty, mark] = useState(restored?.dirty || false),
    [draft, write] = useState<string | undefined>(restored?.draft),
    [manual, authored] = useState(restored?.manual || false);
  const [generated] = useState(
    () => restored?.generated || new Date().toISOString(),
  );
  const { decision, work, questions, corrections } = derive(a, history);
  const studio = useStudio();
  const visible = work
    .filter((t) => edits[t.id] !== null)
    .map((t) => ({
      ...t,
      text: edits[t.id] ?? t.text,
      manual: a.model === "manual" || t.manual || edits[t.id] !== undefined,
    }));
  const tasks = visible.filter((t) => !t.keep),
    keep = visible.filter((t) => t.keep);
  const blocked = decision.publishing === "explicitly_blocked";
  const fresh = composeReply(visible, questions, blocked, a.partial);
  const reply = draft ?? fresh;
  function invalidate() {
    write(reply);
    mark(true);
  }
  function change(t: Work, value: string | null) {
    invalidate();
    edit({ ...edits, [t.id]: value });
  }
  const status = [
    a.partial ? "INCOMPLETE CONVERSATION" : "",
    ...a.alerts,
    decision.mixed ? "Multiple assets or versions. Confirm scope." : "",
    "Overall — " + human(decision.overall),
    "Creative — " + human(decision.creative),
    "Caption — " + human(decision.caption),
    "Publishing — " + human(decision.publishing),
    decision.review ? "Human review required" : "",
  ].filter(Boolean);
  const list =
    tasks
      .map((t, i) => i + 1 + ". " + t.text + (t.manual ? " (human edit)" : ""))
      .join("\n") || "No active revisions.";
  const lines = (xs: string[]) => xs.join("\n");
  function full(md: boolean) {
    return [
      (md ? "# " : "") + (name || "Untitled brief"),
      lines(status),
      ...Object.entries({
        "Editor checklist": list,
        "Do not change": lines(keep.map((t) => t.text)),
        "Corrections and reviews": lines(corrections),
        Clarifications: lines(questions),
        "Suggested reply": dirty ? "" : reply,
      })
        .filter(([, v]) => v)
        .map(([k, v]) => (md ? "## " : "") + k + "\n" + v),
    ].join("\n\n");
  }
  function source(x: Atom) {
    const n = notes.find((t) => t.id === x.recordingId),
      s = n?.segments.find((t) => t.id === x.segmentId);
    if (!n || !s || n.revision !== x.revision)
      return (
        <p key={x.id} className="error">
          Source changed. Review required.
        </p>
      );
    return (
      <blockquote key={x.id}>
        <small>
          Note {x.sequence} · {n.name} {n.speaker}
        </small>
        <div>“{x.quote}”</div>
        <small className={x.edited ? "warn" : "matched"}>
          {x.edited ? "Edited transcript" : "Transcript matched"}
        </small>
        {n.wav && s.startMs !== null && s.endMs !== null ? (
          <button onClick={() => replay(x)}>
            <Play />≈ {clock(s.startMs / 1000)}–{clock(s.endMs / 1000)}
          </button>
        ) : (
          <small> · Timing unavailable</small>
        )}
      </blockquote>
    );
  }
  function sources(xs: Atom[]) {
    return xs.length ? (
      <details>
        <summary>View sources ({xs.length})</summary>
        {xs.map(source)}
      </details>
    ) : null;
  }
  function task(t: Work, i: number) {
    return (
      <div key={t.id}>
        <div className="row">
          {!t.keep && (
            <>
              <input aria-label={"Complete task " + (i + 1)} type="checkbox" />
              <b>{i + 1}.</b>
            </>
          )}
          {writing === t.id ? (
            <textarea
              aria-label="Edit instruction"
              value={t.text}
              maxLength={1200}
              onChange={(e) => change(t, e.target.value)}
            />
          ) : (
            <span className="instruction">{t.text}</span>
          )}
          <button
            aria-label="Edit task"
            disabled={!t.text.trim() || (!!writing && writing !== t.id)}
            onClick={() => open(writing ? "" : t.id)}
          >
            {writing === t.id ? "Done" : <Pencil />}
          </button>
          <button
            aria-label="Remove task"
            onClick={() => {
              change(t, null);
              open("");
            }}
          >
            <Trash2 />
          </button>
        </div>
        {t.manual && (
          <small className="warn">
            Human edit · sources show original context
          </small>
        )}
        {sources(t.sources)}
      </div>
    );
  }
  const byId = (id: string) => a.atoms.find((x) => x.id === id)!;
  const pending = a.conflicts.filter((x) => x.status !== "resolved");
  return (
    <div className="pad stack">
      <div>
        <div className="decisions">
          {status.map((s) => {
            const [label, value] = s.split(" — ");
            return value ? (
              <div
                key={s}
                className={s.includes("explicitly blocked") ? "error" : ""}
              >
                <small>{label} — </small>
                <b>{value}</b>
              </div>
            ) : (
              <p key={s} className="warn">
                {s}
              </p>
            );
          })}
        </div>
        {sources(
          a.atoms.filter((x) =>
            ["approve", "revoke", "allow", "block"].includes(x.kind),
          ),
        )}
      </div>
      <hr />
      <div className="row between">
        <h3>Editor checklist</h3>
        {a.model === "local-rules" && (
          <small>Matched directly from transcript · No AI call</small>
        )}
        {!writing && (
          <Clip
            label="Copy checklist"
            text={(a.partial ? "INCOMPLETE\n" : "") + list}
          />
        )}
      </div>
      {!tasks.length && <p>No active revisions.</p>}
      {tasks.map(task)}
      {!!keep.length && <h3>Do not change</h3>}
      {keep.map(task)}
      {!!a.conflicts.some((c) => c.status === "resolved") && (
        <h3>Resolved corrections</h3>
      )}
      {a.conflicts
        .filter((c) => c.status === "resolved")
        .map((c) => (
          <div key={c.id}>
            <small className="badge">{human(c.type)}</small>
            <p>
              <s>{byId(c.earlier).instruction}</s>
            </p>
            {c.resolution}
            {sources([byId(c.earlier), byId(c.later)])}
          </div>
        ))}
      {!!pending.length && <h3 className="warn">Conflict review</h3>}
      {pending.map((c) => {
        const x = byId(c.earlier),
          y = byId(c.later),
          last = history.filter((r) => r.id === c.id).at(-1);
        return (
          <div key={c.id} className="review">
            <b>{human(c.type)}</b>
            <p>{c.resolution}</p>
            <div className="compare">{[x, y].map(source)}</div>
            {last && (
              <p>
                {last.choice === "Clarify"
                  ? "Clarification requested"
                  : "Manually resolved"}{" "}
                · {last.choice} {last.reason}
              </p>
            )}
            <ReviewBox
              c={c}
              decisions={[x, y].some((t) => !["edit", "keep"].includes(t.kind))}
              record={(r) => {
                if (
                  [c.id, x.id, y.id].some((id) => id in edits) &&
                  !window.confirm("Replace manual edits for this conflict?")
                )
                  return;
                invalidate();
                record([...history, r]);
                open("");
                const next = { ...edits };
                for (const id of [c.id, x.id, y.id]) delete next[id];
                edit(next);
              }}
            />
          </div>
        );
      })}
      {!!questions.length && (
        <div>
          <h3>Clarifications</h3>
          {questions.map((q) => (
            <p key={q}>{q}</p>
          ))}
          {sources(a.atoms.filter((t) => t.kind === "question"))}
          <Clip label="Copy questions" text={lines(questions)} />
        </div>
      )}
      <details>
        <summary>Instruction history · {a.atoms.length}</summary>
        {a.atoms.map((x) => (
          <div key={x.id}>
            <b>
              {x.status} · {human(x.subject)}
            </b>
            <p>{x.instruction}</p>
            {x.supersededBy && (
              <small>Superseded by note {byId(x.supersededBy).sequence}</small>
            )}
            {source(x)}
          </div>
        ))}
        <small>
          {a.model} · {a.prompt}
        </small>
      </details>
      {!!history.length && (
        <details>
          <summary>Review history</summary>
          {history.map((r, i) => (
            <p key={i}>
              {r.date} · {r.id} · {r.original} → {r.choice} {r.reason}
            </p>
          ))}
        </details>
      )}
      <hr />
      <h3>Suggested client reply</h3>
      <details>
        <summary>Draft options</summary>
        <div className="row">
          {Object.entries({
            Acknowledge:
              "Thank you for sharing your feedback. We're reviewing the details.",
            Clarify: questions.length
              ? "Could you clarify the following? " + questions.join(" ")
              : "Could you confirm which version these notes refer to?",
            "Confirm timing":
              "Could you confirm the preferred delivery date, time and timezone?",
            "Follow up":
              "Have you had a chance to review this version? Please confirm any remaining changes.",
            "Check scope":
              "Could we confirm the scope and timing of these additional revisions before proceeding?",
            "Ask to publish":
              "Could you confirm whether this version is cleared for publishing?",
          }).map(([label, text]) => (
            <button
              key={label}
              onClick={() => {
                if (manual && !confirm("Replace your edited reply?")) return;
                onDraft(text + (blocked ? " We’ll hold off on posting." : ""));
                write(text + (blocked ? " We’ll hold off on posting." : ""));
                authored(true);
                mark(false);
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </details>
      {dirty && (
        <p className="warn">
          Checklist changed. Reply outdated. Regenerate or review your draft.
        </p>
      )}
      <textarea
        aria-label="Client reply"
        rows={5}
        value={reply}
        onChange={(e) => {
          write(e.target.value);
          onDraft(e.target.value);
          authored(true);
          mark(false);
        }}
      />
      <div className="row between">
        <button
          disabled={!!writing}
          onClick={() => {
            if (manual && !window.confirm("Replace your written reply?"))
              return;
            write(fresh);
            onDraft("");
            mark(false);
            authored(false);
          }}
        >
          <RefreshCw />
          Regenerate reply
        </button>
        {!dirty && <Clip label="Copy reply" text={reply} />}
        {!dirty && (
          <button onClick={() => studio.voice(reply)}>Voice reply</button>
        )}
        {!!tasks.length && (
          <button onClick={() => studio.voice(list)}>Read checklist</button>
        )}
        {!writing && (
          <button
            className="outline"
            onClick={() =>
              studio.transfer({
                name,
                notes,
                tasks,
                body: full(false),
                reply: dirty ? "" : reply,
                conflicts: a.conflicts.filter((c) => c.status !== "resolved")
                  .length,
              })
            }
          >
            Send to my tasks
          </button>
        )}
      </div>
      {!writing && (
        <div className="actions outline">
          <Save
            onSaved={onSaved}
            name={name}
            initial={initial}
            notes={notes}
            markdown={full(true)}
            data={{
              generated,
              notes: notes.map((n) => ({
                ...n,
                file: undefined,
                wav: undefined,
                error: undefined,
              })),
              analysis: a,
              history,
              edits,
              draft,
              dirty,
              manual,
              text: full(false),
              approval: decision.overall,
              review: "Unreviewed",
              demo: demoName,
            }}
          />
          <Clip label="Copy full brief" text={full(false)} />
          <Clip label="Copy Markdown" text={full(true)} />
        </div>
      )}
    </div>
  );
}
