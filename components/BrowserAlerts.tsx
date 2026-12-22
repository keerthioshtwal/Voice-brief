import { useEffect, useRef, useState } from "react";
import type { Item } from "../lib/studio";
export function BrowserAlerts({
  items,
  visible,
}: {
  items: Item[];
  visible: boolean;
}) {
  const [enabled, enable] = useState(false),
    [message, say] = useState("");
  const notified = useRef(new Set<string>());
  useEffect(() => {
    if (!enabled) return;
    for (const row of items) {
      const key = [row.id, row.due, row.lead, row.snooze].join("/");
      if (notified.current.has(key)) continue;
      notified.current.add(key);
      try {
        new Notification("VoiceBrief reminder", {
          body: "An item is due. Open your planner for details.",
          tag: row.id,
        });
      } catch {
        queueMicrotask(() => {
          enable(false);
          say("Browser alerts unavailable. In-app reminders still work.");
        });
        break;
      }
    }
  }, [enabled, items]);
  if (!visible) return null;
  return (
    <div className="row">
      <button
        onClick={async () => {
          if (enabled) {
            enable(false);
            return;
          }
          try {
            if ((await Notification.requestPermission()) !== "granted")
              throw Error();
            enable(true);
            say("");
          } catch {
            say("Browser permission unavailable. Use in-app reminders.");
          }
        }}
      >
        {enabled
          ? "Disable browser alerts"
          : "Enable browser alerts for this tab"}
      </button>
      {message && <small>{message}</small>}
    </div>
  );
}
