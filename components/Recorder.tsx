import { limits } from "../lib/limits";
import { useState, useRef, useEffect } from "react";
import { Mic, Square } from "lucide-react";
import { clock } from "./ui";
export function Recorder({ onFile }: { onFile: (f: File) => void }) {
  const [state, set] = useState(""),
    [error, fail] = useState(""),
    [elapsed, tick] = useState(0),
    [preview, show] = useState(""),
    [level, meter] = useState(0);
  const control = useRef<MediaRecorder | null>(null),
    file = useRef<File | null>(null),
    cleanup = useRef(() => {}),
    version = useRef(0);
  function reset() {
    version.current++;
    cleanup.current();
    show("");
    set("");
    tick(0);
    fail("");
  }
  useEffect(
    () => () => {
      version.current++;
      cleanup.current();
    },
    [],
  );
  async function start() {
    reset();
    if (!window.isSecureContext)
      return fail("Recording requires HTTPS or localhost.");
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder)
      return fail("Recording unavailable in this browser.");
    const id = version.current;
    set("waiting");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const release = () => stream.getTracks().forEach((t) => t.stop());
      if (version.current !== id) return release();
      cleanup.current = release;
      const ctx = new AudioContext(),
        an = ctx.createAnalyser();
      let timer = 0;
      cleanup.current = () => {
        clearInterval(timer);
        release();
        void ctx.close();
      };
      ctx.createMediaStreamSource(stream).connect(an);
      const mimeType = [
        "audio/webm;codecs=opus",
        "audio/ogg;codecs=opus",
        "audio/mp4",
      ].find((t) => MediaRecorder.isTypeSupported(t));
      if (!mimeType) {
        reset();
        return fail("Browser has no compatible recording format.");
      }
      const rec = new MediaRecorder(stream, {
        mimeType,
        audioBitsPerSecond: 96000,
      });
      control.current = rec;
      const parts: Blob[] = [];
      rec.ondataavailable = (e) => parts.push(e.data);
      const interrupted = () => {
        if (id === version.current) {
          reset();
          fail("Recording interrupted. Try again.");
        }
      };
      rec.onerror = interrupted;
      stream.getAudioTracks()[0].onended = interrupted;
      rec.onstop = () => {
        if (id !== version.current) return;
        cleanup.current();
        const f = new File(parts, "Voice recording", { type: mimeType });
        if (!f.size || f.size > limits.bytes) {
          reset();
          return fail(
            f.size
              ? "Recording exceeds " + limits.bytes / 1e6 + " MB."
              : "Empty recording.",
          );
        }
        file.current = f;
        const url = URL.createObjectURL(f);
        cleanup.current = () => URL.revokeObjectURL(url);
        show(url);
        set("ready");
      };
      rec.start();
      set("recording");
      const data = new Uint8Array(an.frequencyBinCount);
      let last = performance.now(),
        ms = 0;
      timer = window.setInterval(() => {
        const now = performance.now();
        if (rec.state === "recording") {
          ms += now - last;
          tick(ms / 1000);
          an.getByteFrequencyData(data);
          meter(Math.max(...data));
          if (ms >= limits.seconds * 1000 - 300) rec.stop();
        }
        last = now;
      }, 80);
    } catch (e) {
      if (id === version.current) {
        reset();
        fail(
          e instanceof DOMException && e.name === "NotAllowedError"
            ? "Microphone permission denied. Allow access and retry."
            : e instanceof DOMException && e.name === "NotFoundError"
              ? "No microphone found."
              : "Could not start microphone. Check device access.",
        );
      }
    }
  }
  const paused = state === "paused";
  return (
    <>
      {!state ? (
        <button className="outline record" onClick={start}>
          <Mic />
          Record voice note
        </button>
      ) : (
        <div className="actions">
          {state === "waiting" ? (
            "Waiting for microphone…"
          ) : preview ? (
            <>
              <audio style={{ width: "100%" }} controls src={preview} />
              <button onClick={start}>Re-record</button>
              <button
                className="primary"
                onClick={() => {
                  const f = file.current!;
                  reset();
                  onFile(f);
                }}
              >
                Use recording
              </button>
            </>
          ) : (
            <>
              <span className="error">● {paused ? "Paused" : "Recording"}</span>
              <time>
                {clock(elapsed)} · {clock(limits.seconds - elapsed)} left
              </time>
              <meter
                aria-label="Microphone level"
                value={paused ? 0 : level}
                max={255}
              />
              {typeof MediaRecorder.prototype.pause === "function" && (
                <button
                  onClick={() => {
                    const r = control.current!;
                    if (r.state === "inactive") return;
                    if (paused) r.resume();
                    else r.pause();
                    set(paused ? "recording" : "paused");
                  }}
                >
                  {paused ? "Resume" : "Pause"}
                </button>
              )}
              <button
                onClick={() => {
                  if (control.current?.state !== "inactive")
                    control.current?.stop();
                }}
              >
                <Square />
                Stop
              </button>
            </>
          )}
          <button onClick={reset}>Discard</button>
        </div>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </>
  );
}
