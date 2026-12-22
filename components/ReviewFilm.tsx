import { audioLevel } from "../lib/meter";
import { useRef, useState, useEffect } from "react";
import { videoTimes, download, type Item } from "../lib/studio";
function frame(v: HTMLVideoElement, w = v.videoWidth, h = v.videoHeight) {
  if (v.readyState < 2 || v.seeking || !w || !h || w * h > 17000000)
    throw Error("Wait for the frame to load or use a smaller video.");
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext("2d")!;
  c.drawImage(v, 0, 0, w, h);
  return c;
}
export function ReviewFilm({
  items,
  change,
}: {
  items: Item[];
  change: (id: string, x: Partial<Item>) => void;
}) {
  const first = useRef<HTMLVideoElement>(null),
    last = useRef<HTMLVideoElement>(null);
  const [reading, wait] = useState(false);
  async function recognize() {
    const videos = [first.current!, last.current!];
    const times = videos.map((v) => v.currentTime),
      sources = videos.map((v) => v.src);
    wait(true);
    tell("");
    try {
      const frames = videos.map((v) => {
        if (!v.paused) throw Error("Pause both videos first.");
        const scale = Math.min(1, 1800 / Math.max(v.videoWidth, v.videoHeight));
        return frame(
          v,
          Math.round(scale * v.videoWidth),
          Math.round(scale * v.videoHeight),
        ).canvas;
      });
      const labels = [];
      for (const canvas of frames) {
        const blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve),
        );
        const r = await fetch("/api/ocr", {
          method: "POST",
          headers: { "x-voicebrief": "1" },
          body: blob,
        });
        if (!r.ok)
          throw Error(
            "OCR unavailable. Use local Windows with installed recognition languages and a smaller frame.",
          );
        labels.push((await r.json()).text || "No readable text");
      }
      if (
        videos.every(
          (v, i) =>
            v.isConnected &&
            v.paused &&
            v.currentTime === times[i] &&
            v.src === sources[i],
        )
      )
        show(
          "OCR · Verify visually. Original " +
            times[0].toFixed(2) +
            "s — " +
            labels[0] +
            " / Revised " +
            times[1].toFixed(2) +
            "s — " +
            labels[1],
        );
    } catch (e) {
      tell((e as Error).message);
    } finally {
      wait(false);
    }
  }
  const [a, setA] = useState(""),
    [b, setB] = useState(""),
    [duration, length] = useState(0),
    [time, tick] = useState(0),
    [message, tell] = useState(""),
    [result, show] = useState(""),
    [manual, edit] = useState("");
  useEffect(
    () => () => {
      if (a) URL.revokeObjectURL(a);
    },
    [a],
  );
  useEffect(
    () => () => {
      if (b) URL.revokeObjectURL(b);
    },
    [b],
  );
  function seek(t: number) {
    if (!duration || !Number.isFinite(t) || t < 0 || t > duration)
      return tell("Choose a position within the original video.");
    for (const v of [first.current, last.current])
      if (v && v.duration) {
        v.pause();
        v.currentTime = Math.min(t, v.duration);
      }
    tick(t);
    show("");
    tell("");
  }
  function compare() {
    try {
      const v = first.current!,
        w = last.current!;
      if (!b || !v.paused || !w.paused)
        throw Error("Load and pause both versions.");
      const x = frame(v, 160, 90).getImageData(0, 0, 160, 90).data,
        y = frame(w, 160, 90).getImageData(0, 0, 160, 90).data;
      let pixels = 0;
      for (let i = 0; i < x.length; i += 4)
        if (
          Math.abs(x[i] - y[i]) +
            Math.abs(x[i + 1] - y[i + 1]) +
            Math.abs(x[i + 2] - y[i + 2]) >
          60
        )
          pixels++;
      show(
        "Original " +
          v.currentTime.toFixed(2) +
          "s / revised " +
          w.currentTime.toFixed(2) +
          "s · " +
          (pixels / 144).toFixed(1) +
          "% changed pixels at 160 × 90 · duration change " +
          (w.duration - v.duration).toFixed(2) +
          "s. Check the actual instruction visually.",
      );
      tell("");
    } catch (e) {
      tell((e as Error).message);
    }
  }
  return (
    <main className="hub stack">
      <h1>Video review</h1>
      <p>
        Compare local files. Frames stay in this view. Each review records a
        human decision for this pair.
      </p>
      <div className="panels">
        {["Original", "Revised"].map((label, i) => (
          <section key={label} className="stack pad">
            <label>
              {label} video
              <input
                type="file"
                accept="video/*"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  const bytes = new Uint8Array(
                    await f.slice(0, 12).arrayBuffer(),
                  );
                  if (
                    f.size > 500000000 ||
                    !(
                      String.fromCharCode(...bytes.slice(4, 8)) === "ftyp" ||
                      bytes.slice(0, 4).join() === "26,69,223,163"
                    )
                  )
                    return tell("Use MP4 or WebM below 500 MB.");
                  show("");
                  tell("");
                  if (!i) {
                    length(0);
                    tick(0);
                  }
                  (i ? setB : setA)(URL.createObjectURL(f));
                }}
              />
            </label>
            {(i ? b : a) && (
              <video
                controls
                playsInline
                ref={i ? last : first}
                src={i ? b : a}
                onLoadedMetadata={(e) => {
                  if (!i) length(e.currentTarget.duration);
                }}
                onError={() => tell("Browser could not decode this video.")}
                onTimeUpdate={(e) => {
                  if (!i) tick(e.currentTarget.currentTime);
                  show("");
                }}
              />
            )}
            <button
              disabled={!(i ? b : a)}
              onClick={() => {
                try {
                  frame((i ? last : first).current!).canvas.toBlob((blob) => {
                    if (blob) download(label + ".png", blob);
                  });
                } catch (e) {
                  tell((e as Error).message);
                }
              }}
            >
              Capture {label.toLowerCase()} frame
            </button>
          </section>
        ))}
      </div>
      <div className="row">
        <time>
          {time.toFixed(2)} / {duration.toFixed(2)}s
        </time>
        <button disabled={!duration} onClick={() => seek(time - 0.1)}>
          −0.1s
        </button>
        <button disabled={!duration} onClick={() => seek(time + 0.1)}>
          +0.1s
        </button>
        <button
          disabled={!b || !duration || reading}
          onClick={async () => {
            if (
              duration > 300 ||
              !last.current?.duration ||
              last.current.duration > 300
            )
              return tell("Choose two clips under five minutes.");
            wait(true);
            try {
              const x = await audioLevel(a),
                y = await audioLevel(b);
              if (first.current?.src === a && last.current?.src === b)
                tell(
                  "First-channel RMS · original " +
                    x +
                    " · revised " +
                    y +
                    ". This measures average signal level, not perceived loudness.",
                );
            } catch {
              tell(
                "Audio comparison unavailable. Use clips up to 25 MB with browser-decodable audio.",
              );
            } finally {
              wait(false);
            }
          }}
        >
          Compare audio levels
        </button>
        <button disabled={!b || !duration} onClick={compare}>
          Compare paused frames
        </button>
        <button disabled={!b || !duration || reading} onClick={recognize}>
          {reading ? "Reading frames…" : "Read frame text locally"}
        </button>
      </div>
      {message && <p role="alert">{message}</p>}
      {result && <p>{result}</p>}
      <label>
        Spoken video reference
        <input
          value={manual}
          placeholder="At 12 seconds, remove the logo"
          onChange={(e) => edit(e.target.value)}
        />
      </label>
      {manual && (
        <div className="row">
          {videoTimes(manual, duration).length
            ? videoTimes(manual, duration).map((t) => (
                <button key={t} onClick={() => seek(t)}>
                  Seek {t}s
                </button>
              ))
            : "Load the original and check the reference manually."}
        </div>
      )}
      {!items.length && (
        <p>Add tasks to the active project to place markers.</p>
      )}
      {items
        .filter((t) => !t.invalidated)
        .map((t) => (
          <section key={t.id} className="pad stack">
            <strong>{t.title}</strong>
            <div className="row">
              {videoTimes(
                t.source.split(" · ").slice(-1)[0] + " " + t.title,
                duration,
              ).map((s) => (
                <button key={s} onClick={() => seek(s)}>
                  Suggested {s}s
                </button>
              ))}
              {t.marker !== undefined && (
                <button
                  aria-pressed={Math.abs(time - t.marker) < 0.3}
                  onClick={() => seek(t.marker!)}
                >
                  Marker {t.marker.toFixed(2)}s
                </button>
              )}
              <button
                disabled={!duration}
                onClick={() => change(t.id, { marker: time })}
              >
                Pin current time
              </button>
            </div>
            <form
              key={a + b}
              className="row"
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                change(t.id, {
                  review: String(f.get("status")),
                  proof: result + " · " + String(f.get("reason")),
                });
              }}
            >
              <select name="status" aria-label="Verification">
                {[
                  "Unable to verify",
                  "Requires human review",
                  "Completed",
                  "Missing",
                  "Partially completed",
                ].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
              <input
                required
                name="reason"
                placeholder="Describe visible evidence"
              />
              <button disabled={!result}>Record human review</button>
            </form>
            {t.review && (
              <p>
                Past review · {t.review} · {t.proof}
              </p>
            )}
          </section>
        ))}
    </main>
  );
}
