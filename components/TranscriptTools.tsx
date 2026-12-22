import { TranscriptMode } from "./TranscriptMode";
import { useState } from "react";
import type { Recording } from "./useConversation";
import { download, subtitles } from "../lib/studio";
import { useStudio } from "./Studio";
export function TranscriptTools({ note: n }: { note: Recording }) {
  const [query, set] = useState(""),
    studio = useStudio();
  const srt = subtitles(n.segments),
    text = n.segments.map((s) => s.text).join("\n");
  return (
    <details className="transcriptTools">
      <summary>Find & export transcript</summary>
      <div className="stack pad">
        <TranscriptMode key={text} text={text} />
        <input
          type="search"
          placeholder="Find words in this note"
          aria-label="Find words"
          value={query}
          onChange={(e) => set(e.target.value)}
        />
        {query &&
          n.segments.map((s) => {
            const i = s.text.toLowerCase().indexOf(query.toLowerCase());
            return i < 0 ? null : (
              <p key={s.id}>
                {s.text.slice(0, i)}
                <mark>{s.text.slice(i, i + query.length)}</mark>
                {s.text.slice(i + query.length)}
              </p>
            );
          })}
        <div className="row">
          <button onClick={() => download("transcript.txt", text)}>TXT</button>
          <button
            onClick={() =>
              download("transcript.md", "# " + n.name + "\n\n" + text)
            }
          >
            Markdown transcript
          </button>
          {srt && (
            <button onClick={() => download("transcript.srt", srt)}>SRT</button>
          )}
          <button
            onClick={() => {
              const win = window.open("", "_blank");
              if (win) {
                win.opener = null;
                win.document.body.style.whiteSpace = "pre-wrap";
                win.document.body.textContent = text;
                win.print();
              }
            }}
          >
            Print / PDF
          </button>
          <button onClick={() => studio.voice(text)}>Read aloud</button>
          <button onClick={() => studio.plan(text, n.message, n.id)}>
            Plan from note
          </button>
        </div>
      </div>
    </details>
  );
}
