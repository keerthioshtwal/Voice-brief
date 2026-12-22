import { useState } from "react";
import type { Recording } from "./useConversation";
export function ManualBrief({
  notes,
  create,
}: {
  notes: Recording[];
  create: (ids: string[]) => void;
}) {
  const [picked, set] = useState<string[]>([]);
  return (
    <details className="paste">
      <summary>Build a checklist without AI</summary>
      <div className="stack pad">
        <p>
          Select only current editing instructions. Check corrections yourself.
          No approvals or publishing permissions will be inferred.
        </p>
        {notes.map((n) =>
          n.segments.map((s) => {
            const key = n.id + ":" + s.id;
            return (
              <label key={key}>
                <input
                  type="checkbox"
                  checked={picked.includes(key)}
                  onChange={(e) =>
                    set(
                      e.target.checked
                        ? [...picked, key]
                        : picked.filter((x) => x !== key),
                    )
                  }
                />
                <span>
                  <small>{n.name}</small>
                  <br />
                  {s.text}
                </span>
              </label>
            );
          }),
        )}
        <button
          className="outline"
          disabled={!picked.length}
          onClick={() => create(picked)}
        >
          Create checklist from selection
        </button>
      </div>
    </details>
  );
}
