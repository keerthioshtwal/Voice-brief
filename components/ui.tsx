import { useState } from "react";
import { Copy, Check } from "lucide-react";
export const clock = (s: number) =>
  [Math.floor(s / 60), Math.floor(s % 60)]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
export function Clip({ text, label }: { text: string; label: string }) {
  const [state, set] = useState("");
  return (
    <button
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          set("Copied");
        } catch {
          window.prompt("Copy manually", text);
        }
        setTimeout(() => set(""), 1600);
      }}
    >
      {state ? <Check /> : <Copy />}
      {state || label}
    </button>
  );
}
export function Wave({ values }: { values?: number[] }) {
  return (
    <div aria-hidden className="wave">
      {(
        values || [6, 12, 20, 10, 16, 34, 46, 26, 58, 40, 18, 32, 20, 10, 6]
      ).map((h, i) => (
        <i key={i} style={{ height: h }} />
      ))}
    </div>
  );
}
export function Empty() {
  return (
    <div className="empty">
      <div className="art" aria-hidden>
        <div className="paper">
          {[1, 2, 3].map((i) => (
            <div key={i}>
              <Check />
              <i />
            </div>
          ))}
        </div>
        <b>✦</b>
        <strong>✦</strong>
      </div>
      <h3>Your brief will appear here</h3>
      <p>
        Transcribe a voice note to generate an editor checklist, clarifications
        and a client reply.
      </p>
    </div>
  );
}
