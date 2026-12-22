import { useEffect, useRef, useState } from "react";
import { authorization } from "../lib/account";
export function Ask({
  question,
  passages,
}: {
  question: string;
  passages: string[];
}) {
  const [answer, set] = useState<number[]>(),
    [busy, wait] = useState(false),
    [message, say] = useState("");
  const job = useRef<AbortController | null>(null);
  useEffect(() => () => job.current?.abort(), []);
  async function run() {
    if (
      !confirm(
        "Send this question and the displayed matching excerpts to Gemini?",
      )
    )
      return;
    wait(true);
    say("");
    const controller = new AbortController();
    job.current = controller;
    try {
      const r = await fetch("/api/citations", {
        method: "POST",
        headers: { "x-voicebrief": "1", ...(await authorization()) },
        body: JSON.stringify({ question, passages }),
        signal: controller.signal,
      });
      const json = await r.json();
      if (!r.ok) throw Error(json.error || "Lookup failed");
      set(json.indices);
    } catch (e) {
      if (!controller.signal.aborted) say((e as Error).message);
    } finally {
      wait(false);
    }
  }
  return (
    <div className="stack">
      <button className="outline" disabled={busy} onClick={run}>
        {busy ? "Reviewing…" : "Find direct quotes with Gemini"}
      </button>
      {message && <p role="alert">{message}</p>}
      {answer && (
        <section className="pad">
          <h3>
            {answer.length
              ? "Check these excerpts in context"
              : "No direct evidence found"}
          </h3>
          {answer.map((i) => (
            <blockquote key={i}>
              [{i + 1}] {passages[i]}
            </blockquote>
          ))}
        </section>
      )}
    </div>
  );
}
