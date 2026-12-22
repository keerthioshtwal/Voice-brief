import { useRef, useState, useEffect } from "react";
import { authorization } from "../lib/account";
import { download } from "../lib/studio";
import { useStudio } from "./Studio";
export function TranscriptMode({ text }: { text: string }) {
  const [mode, set] = useState("Clean"),
    [output, show] = useState(""),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  const job = useRef<AbortController | null>(null),
    tools = useStudio();
  useEffect(() => () => job.current?.abort(), []);
  async function run() {
    if (
      !confirm(
        "Send this transcript to Gemini for a " + mode.toLowerCase() + " view?",
      )
    )
      return;
    const controller = new AbortController();
    job.current = controller;
    wait(true);
    fail("");
    try {
      const r = await fetch("/api/transcript-view", {
        method: "POST",
        signal: controller.signal,
        headers: { "x-voicebrief": "1", ...(await authorization()) },
        body: JSON.stringify({ mode, lines: text.split("\n") }),
      });
      const value = await r.json();
      if (!r.ok) throw Error(value.error || "View failed");
      if (!controller.signal.aborted)
        show(
          value.lines
            .map(
              (l: { text: string; sources: number[] }) =>
                l.text + " [" + l.sources.join(", ") + "]",
            )
            .join("\n"),
        );
    } catch (e) {
      if (!controller.signal.aborted) fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  return (
    <div className="stack">
      <label>
        Alternate view
        <select
          disabled={busy}
          value={mode}
          onChange={(e) => {
            set(e.target.value);
            show("");
            fail("");
          }}
        >
          {[
            "Clean",
            "English translation",
            "Short summary",
            "Action summary",
          ].map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
      </label>
      <button disabled={busy} onClick={run}>
        {busy ? "Preparing…" : "Generate view with Gemini"}
      </button>
      {error && <p role="alert">{error}</p>}
      {output && (
        <>
          <small>
            AI draft · Check source line numbers, names, dates and negations.
          </small>
          <p style={{ whiteSpace: "pre-wrap" }}>{output}</p>
          <button onClick={() => download("view.txt", output)}>
            Export draft
          </button>
          <button
            onClick={() => tools.voice(output.replace(/ \[[0-9, ]+\]/g, ""))}
          >
            Read draft
          </button>
        </>
      )}
    </div>
  );
}
