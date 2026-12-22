import { useState } from "react";
import { seal, unseal } from "../lib/localBook";
import { download, type Book } from "../lib/studio";
export function LocalBook({
  book,
  restore,
}: {
  book: Book;
  restore: (b: Book) => void;
}) {
  const [busy, set] = useState(false),
    [notice, say] = useState("");
  return (
    <form
      className="stack"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget,
          fd = new FormData(form),
          pw = String(fd.get("pass")),
          file = fd.get("backup");
        const load =
          (e.nativeEvent as SubmitEvent).submitter?.id === "restoreBook";
        set(true);
        say("");
        try {
          if (load) {
            if (!(file instanceof File) || !file.size)
              return say("Select a saved .vbook file.");
            const value = await unseal(file, pw);
            if (
              form.isConnected &&
              confirm("Replace the current session planner with this file?")
            ) {
              restore(value);
              say("Planner restored.");
            }
          } else {
            const data = await seal(book, pw);
            if (form.isConnected) {
              download("VoiceBrief.vbook", data);
              say("Download requested. Keep the passphrase separately.");
            }
          }
          form.reset();
        } catch (e) {
          say(
            e instanceof DOMException
              ? "Unable to open. Check the passphrase and file."
              : e instanceof Error && e.name === "Error"
                ? e.message
                : "Could not process this planner.",
          );
        } finally {
          set(false);
        }
      }}
    >
      <h3>Encrypted planner file</h3>
      <p>
        Includes linked text, clients, projects and events. Media and unlinked
        editor drafts stay out. Use a unique passphrase. Lost passphrases cannot
        be recovered.
      </p>
      <label>
        File passphrase
        <input
          name="pass"
          type="password"
          autoComplete="new-password"
          minLength={12}
          required
          maxLength={256}
        />
      </label>
      <button disabled={busy}>Download planner</button>
      <label>
        Existing planner
        <input type="file" name="backup" accept=".vbook" />
      </label>
      <button disabled={busy} id="restoreBook">
        Restore planner
      </button>
      <p role="status">{notice}</p>
    </form>
  );
}
