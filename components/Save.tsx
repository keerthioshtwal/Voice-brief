import { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { account, vault } from "../lib/account";
import {
  type Project,
  type Saved,
  saveProject,
  projects,
} from "../lib/projects";
import type { Recording } from "./useConversation";
export async function reopen(id: string) {
  await vault("init");
  const x = (
    await account!
      .from("projects")
      .select("*")
      .match({ id, kind: "brief" })
      .single()
      .throwOnError()
  ).data as Project;
  const media = (
    await account!
      .from("recordings")
      .select("note")
      .eq("brief", id)
      .throwOnError()
  ).data;
  for (const n of x.payload.notes) {
    if (media.some((r) => r.note === n.id)) {
      try {
        n.wav = await (await vault("play", id, n.id)).arrayBuffer();
      } catch {
        n.error = "Saved audio unavailable. Reopen to retry.";
      }
    }
  }
  return x;
}
export function Save({
  onSaved,
  initial,
  name,
  notes,
  data,
  markdown,
}: {
  onSaved: (x: Project) => void;
  initial?: Project;
  name: string;
  notes: Recording[];
  data: Saved;
  markdown: string;
}) {
  const [current, set] = useState(initial),
    [rows, list] = useState<Project[]>([]),
    [campaign, choose] = useState(initial?.parent || ""),
    [audio, keep] = useState(false),
    [msg, say] = useState(""),
    [busy, wait] = useState(false),
    [evidence, include] = useState(false),
    [preview, show] = useState(false),
    [saved, media] = useState<string[]>([]),
    [reviewedKey, review] = useState("");
  const fingerprint = JSON.stringify([
    data.text,
    data.history,
    data.edits,
    data.generated,
    name,
  ]);
  const reviewed =
    reviewedKey === fingerprint ||
    (reviewedKey === "" &&
      current?.payload.review === "Internally reviewed" &&
      current.payload.generated === data.generated &&
      current.payload.text === data.text &&
      current.name === name);
  useEffect(() => {
    const parent = new URLSearchParams(location.search).get("campaign");
    if (parent) queueMicrotask(() => choose(parent));
    if (account)
      void account.auth
        .getSession()
        .then(async ({ data }) => {
          if (!data.session) return;
          list(await projects());
          if (initial)
            media(
              (
                await account!
                  .from("recordings")
                  .select("note")
                  .eq("brief", initial.id)
                  .throwOnError()
              ).data.map((r) => r.note),
            );
        })
        .catch(() =>
          say("Workspace unavailable. Sign in again in another tab."),
        );
  }, [initial]);
  const folder = rows.find((x) => x.id === campaign),
    client = rows.find((x) => x.id === folder?.parent);
  const label = [client?.name, folder?.name].filter(Boolean).join(" / ");
  const status = reviewed
    ? "Internal review recorded · no client permission granted"
    : "UNREVIEWED";
  const details = [
    data.demo ? "DEMO" : "Editor handoff",
    label || "Unassigned",
    new Date(data.generated).toLocaleString(),
    current
      ? "Working copy based on revision " + current.revision
      : "Unsaved revision",
    status,
  ].join(" · ");
  const refs = evidence
    ? "\n\nEvidence\n" +
      data.analysis.atoms
        .map(
          (a) => "Note " + a.sequence + " / " + a.segmentId + " — " + a.quote,
        )
        .join("\n")
    : "";
  const output = (md = false) =>
    details + "\n\n" + (md ? markdown : data.text) + refs;
  function download(ext: string) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([output(ext === "md")], { type: "text/plain;charset=utf-8" }),
    );
    a.download = "voicebrief." + ext;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  async function save() {
    wait(true);
    say("");
    let x: Project | undefined;
    try {
      const payload = {
        ...data,
        review: reviewed ? "Internally reviewed" : data.review,
      };
      const old = current?.payload;
      const changes = old
        ? [
            old.generated !== payload.generated && "Analysis",
            old.approval !== payload.approval && "Assessment",
            JSON.stringify(old.notes.map((n) => n.segments)) !==
              JSON.stringify(payload.notes.map((n) => n.segments)) &&
              "Transcript",
            JSON.stringify(old.edits) !== JSON.stringify(payload.edits) &&
              "Tasks",
            old.history.length !== payload.history.length && "Conflict",
            old.draft !== payload.draft && "Reply",
          ]
            .filter(Boolean)
            .join(", ")
        : "Generated brief";
      x = await saveProject(
        current,
        name,
        payload,
        changes || "Manual save",
        campaign,
      );
      set(x);
      onSaved(x);
      window.history.replaceState(null, "", "/?brief=" + x.id);
      if (audio)
        for (const n of notes)
          if (n.wav && !saved.includes(n.id)) {
            await vault("upload", x.id, n.id, n.wav);
            media((prev) => [...prev, n.id]);
          }
      say("Revision " + x.revision + " saved.");
    } catch (e) {
      say(
        (x
          ? "Brief saved. Audio incomplete. Reopen to check before retrying. "
          : "") + (e instanceof Error ? e.message : "Save unavailable."),
      );
    } finally {
      wait(false);
    }
  }
  return (
    <details className="delivery">
      <summary>Save or export</summary>
      <div className="stack pad">
        {rows.length ? (
          <select
            aria-label="Campaign"
            disabled={!!current}
            value={campaign}
            onChange={(e) => choose(e.target.value)}
          >
            <option value="">Choose campaign</option>
            {rows
              .filter((x) => x.kind === "campaign")
              .map((x) => (
                <option key={x.id} value={x.id}>
                  {rows.find((y) => y.id === x.parent)?.name} / {x.name}
                </option>
              ))}
          </select>
        ) : (
          <a href="/workspace?mode=account" target="_blank">
            Sign in and create a campaign before starting a saved brief
          </a>
        )}
        <label>
          <input
            type="checkbox"
            checked={reviewed}
            onChange={(e) =>
              review(e.target.checked ? fingerprint : "unchecked")
            }
          />{" "}
          I reviewed this handoff internally
        </label>
        {notes.some((n) => n.wav) && (
          <label>
            <input
              type="checkbox"
              checked={audio}
              onChange={(e) => keep(e.target.checked)}
            />{" "}
            Save new audio privately (speech WAV)
          </label>
        )}
        <small>
          Transcript saves retain original and corrected text. Unsaved audio
          disappears on exit. Previously saved audio remains until deleted,
          including when a note is removed.
        </small>
        {current &&
          saved.map((id) => (
            <button
              key={id}
              disabled={busy}
              onClick={async () => {
                if (
                  confirm(
                    "Delete saved audio across all revisions? Local playback remains until exit.",
                  )
                ) {
                  wait(true);
                  try {
                    await vault("remove", current.id, id);
                    media(saved.filter((x) => x !== id));
                    keep(false);
                  } catch {
                    say("Check audio deletion by reopening.");
                  } finally {
                    wait(false);
                  }
                }
              }}
            >
              Delete saved audio · {notes.find((n) => n.id === id)?.name || id}
            </button>
          ))}
        <button
          className="primary"
          disabled={!campaign || !account || busy || !name.trim()}
          onClick={save}
        >
          Save revision
        </button>
        <p role="status">{msg}</p>
        <label>
          <input
            type="checkbox"
            checked={evidence}
            onChange={(e) => include(e.target.checked)}
          />{" "}
          Include transcript quotes
        </label>
        <div className="row">
          <button onClick={() => download("txt")}>Text</button>
          <button onClick={() => download("md")}>Markdown</button>
          <button onClick={() => show(!preview)}>PDF preview</button>
        </div>
        {preview && (
          <>
            <pre className="proof">{output()}</pre>
            <button
              onClick={async () => {
                await document.fonts.ready;
                window.print();
              }}
            >
              Print / Save PDF
            </button>
            {createPortal(
              <article id="paper">
                {output()
                  .split("\n\n")
                  .map((s, i) => (
                    <div key={i}>
                      <h3>{s.split("\n")[0]}</h3>
                      {s.split("\n").slice(1).join("\n")}
                    </div>
                  ))}
              </article>,
              document.body,
            )}
          </>
        )}
      </div>
    </details>
  );
}
