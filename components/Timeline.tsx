import { useRef, useState } from "react";
import { ArrowUp, ArrowDown, Ellipsis, Pencil, RotateCcw } from "lucide-react";
import type { Recording, useConversation } from "./useConversation";
import { Player } from "./Player";
import { Clip, clock } from "./ui";
import type { Atom } from "../lib/context/model";
const boundaries = new WeakMap<HTMLAudioElement, number>();
export function replay(a: Pick<Atom,"recordingId"|"segmentId">) {
  const card = document.getElementById(a.recordingId);
  if (!card) return;
  const details = card.querySelector<HTMLDetailsElement>(".transcript");
  if (details) details.open = true;
  const source = document.getElementById(a.recordingId + "-" + a.segmentId);
  document
    .querySelectorAll(".selected")
    .forEach((x) => x.classList.remove("selected"));
  source?.classList.add("selected");
  source?.scrollIntoView({ block: "center", behavior: "instant" });
  const audio = card.querySelector("audio");
  if (audio && source?.dataset.start && source.dataset.end) {
    if (!audio.paused) audio.pause();
    audio.currentTime = Number(source.dataset.start) / 1000;
    boundaries.set(audio, Number(source.dataset.end) / 1000);
    void audio.play().catch(() => boundaries.delete(audio));
  }
}
export function exclusive(audio: HTMLAudioElement) {
  document.querySelectorAll("audio").forEach((el) => {
    if (el !== audio) el.pause();
  });
}
function clearDrag() {
  document
    .querySelectorAll(".dropTarget")
    .forEach((x) => x.classList.remove("dropTarget"));
}
function target(e: React.PointerEvent) {
  return document.elementFromPoint(e.clientX, e.clientY)?.closest(".note");
}
export function Card({
  n,
  i,
  c,
  replace,
}: {
  n: Recording;
  i: number;
  c: ReturnType<typeof useConversation>;
  replace: () => void;
}) {
  const audio = useRef<HTMLAudioElement>(null),
    [time, tick] = useState(0),
    [editing, edit] = useState(false),
    [playing, play] = useState(false);
  const changed = n.segments.some(
    (s, j) => s.text !== n.original?.segments[j]?.text,
  );
  const running = ["Queued", "Transcribing", "Validating"].includes(n.status);
  function update(t: number) {
    tick(t);
    const el = audio.current;
    if (el && t >= (boundaries.get(el) ?? Infinity)) {
      el.pause();
      boundaries.delete(el);
    }
  }
  return (
    <section
      id={n.id}
      className={"note" + (playing ? " playing" : "")}
      onPlayCapture={() => play(true)}
      onPauseCapture={(e) => {
        play(false);
        if (e.target instanceof HTMLAudioElement && e.target.paused)
          boundaries.delete(e.target);
      }}
    >
      <div className="row between">
        <span
          className="number"
          onPointerDown={(e) => {
            if (e.button === 0) e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
            clearDrag();
            if (e.clientY < 32) window.scrollBy(0, -16);
            if (e.clientY > innerHeight - 32) window.scrollBy(0, 16);
            target(e)?.classList.add("dropTarget");
          }}
          onLostPointerCapture={clearDrag}
          onPointerUp={(e) => {
            if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
            const destination = target(e);
            clearDrag();
            if (destination)
              c.move(
                i,
                c.notes.findIndex((t) => t.id === destination.id),
              );
          }}
          title="Drag to reorder"
        >
          ⠿ Voice note {String(i + 1).padStart(2, "0")}
        </span>
        <div className="row">
          <button
            aria-label="Move up"
            disabled={!i}
            onClick={() => c.move(i, i - 1)}
          >
            <ArrowUp />
          </button>
          <button
            aria-label="Move down"
            disabled={i === c.notes.length - 1}
            onClick={() => c.move(i, i + 1)}
          >
            <ArrowDown />
          </button>
          <details className="menu">
            <summary aria-label="Recording actions">
              <Ellipsis />
            </summary>
            <div className="stack">
              <label>
                Name
                <input
                  maxLength={100}
                  value={n.name}
                  onChange={(e) => c.change(n.id, { name: e.target.value })}
                />
              </label>
              <label>
                Speaker
                <input
                  maxLength={60}
                  value={n.speaker}
                  onChange={(e) => c.change(n.id, { speaker: e.target.value })}
                />
              </label>
              <label>
                Time
                <input
                  type="time"
                  value={n.message}
                  onChange={(e) => c.change(n.id, { message: e.target.value })}
                />
              </label>
              {n.file && (
                <button className="outline" onClick={replace}>
                  Replace
                </button>
              )}
              <button className="error" onClick={() => c.remove(n.id)}>
                Remove
              </button>
            </div>
          </details>
        </div>
      </div>
      <b>{n.name || "Untitled recording"}</b>
      <div className="row">
        <small aria-live="polite">
          {[
            n.speaker,
            n.message,
            n.original?.language,
            playing ? "Playing" : n.status,
            changed ? "Edited" : "",
          ]
            .filter(Boolean)
            .join(" · ")}
        </small>
      </div>
      {n.wav && (
        <Player wav={n.wav} audio={audio} time={time} onTime={update} />
      )}
      {n.error && (
        <p className="error" role="alert">
          {n.error}
        </p>
      )}
      {running ? (
        <div className="row">
          <progress aria-label={n.status} />
          <button onClick={() => c.cancel(n.id)}>Cancel</button>
        </div>
      ) : !n.original ? (
        <button className="outline" onClick={() => c.enqueue([n.id])}>
          {n.status === "Pending"
            ? "Transcribe audio"
            : n.wav
              ? "Retry transcription"
              : "Retry validation"}
        </button>
      ) : (
        <>
          <details
            className="transcript"
            open={c.notes.length === 1 || undefined}
          >
            <summary>
              Transcript ·{" "}
              {n.segments[0]?.startMs === null
                ? "No timestamps"
                : "Approximate times"}
            </summary>
            {n.segments.map((s, j) => (
              <div
                key={s.id}
                id={n.id + "-" + s.id}
                data-start={s.startMs}
                data-end={s.endMs}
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
                  <button
                    onClick={() => {
                      const el = audio.current!;
                      boundaries.delete(el);
                      el.currentTime = s.startMs! / 1000;
                    }}
                  >
                    <time>≈ {clock(s.startMs / 1000)}</time>
                  </button>
                )}
                {editing ? (
                  <textarea
                    aria-label={"Segment " + (j + 1)}
                    maxLength={1200}
                    value={s.text}
                    onChange={(e) =>
                      c.change(n.id, {
                        revision: n.revision + 1,
                        segments: n.segments.map((x) =>
                          x === s ? { ...s, text: e.target.value } : x,
                        ),
                      })
                    }
                  />
                ) : (
                  s.text
                )}
                {s.text !== n.original?.segments[j].text && (
                  <small className="badge">Edited</small>
                )}
              </div>
            ))}
            <div className="row">
              <button onClick={() => edit(!editing)}>
                <Pencil />
                {editing ? "Done" : "Edit transcript"}
              </button>
              <Clip
                text={n.segments.map((s) => s.text).join("\n")}
                label="Copy transcript"
              />
              {changed && (
                <button
                  onClick={() => {
                    edit(false);
                    c.change(n.id, {
                      segments: n.original!.segments,
                      revision: n.revision + 1,
                    });
                  }}
                >
                  <RotateCcw />
                  Restore original
                </button>
              )}
            </div>
          </details>
          <p className="preview">{n.segments.map((s) => s.text).join(" ")}</p>
        </>
      )}
    </section>
  );
}
