import { useEffect, useState, useRef } from "react";
import { authorization } from "../lib/account";
import { download } from "../lib/studio";
import { Download, Share2 } from "lucide-react";

export function VoiceFile({
  text,
  disabled,
}: {
  text: string;
  disabled: boolean;
}) {
  const [language, setLanguage] = useState(
    /[\u0900-\u097f]/.test(text) ? "Hindi" : "English",
  );
  const [voice, setVoice] = useState("Kore");
  return (
    <section
      className="stack"
      aria-label="Shareable voice reply"
      onChange={(e) => e.stopPropagation()}
    >
      <h3>Send a voice reply</h3>
      <p>
        Write your reply above in the language you want spoken. Generating an
        MP3 sends the text to Gemini. These voices are separate from device
        playback.
      </p>
      <div className="row">
        <label>
          Reply language
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
          >
            <option>English</option>
            <option>Hindi</option>
          </select>
        </label>
        <label>
          Reply voice
          <select value={voice} onChange={(e) => setVoice(e.target.value)}>
            <option value="Kore">Kore · Female</option>
            <option value="Puck">Puck · Male</option>
          </select>
        </label>
      </div>
      <RenderFile
        key={JSON.stringify([text, language, voice])}
        input={{ text, language, voice }}
        disabled={disabled}
      />
    </section>
  );
}
function RenderFile({
  input,
  disabled,
}: {
  input: { text: string; voice: string; language: string };
  disabled: boolean;
}) {
  const [file, setFile] = useState<File>();
  const [busy, setBusy] = useState(false);
  const [message, tell] = useState("");
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  async function generate() {
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    tell("");
    try {
      const res = await fetch("/api/voice-reply", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-voicebrief": "1",
          ...(await authorization()),
        },
        body: JSON.stringify(input),
        signal: controller.signal,
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        tell(data?.error || "Could not generate audio. Please retry.");
        return;
      }
      const blob = await res.blob();
      if (!blob.size || blob.type !== "audio/mpeg") throw Error();
      setFile(new File([blob], "voice-reply.mp3", { type: "audio/mpeg" }));
    } catch {
      tell("Could not load audio. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      {!file && (
        <button
          className="primary"
          disabled={
            disabled || busy || !input.text.trim() || input.text.length > 1200
          }
          onClick={generate}
        >
          {busy ? "Generating MP3…" : "Generate MP3"}
        </button>
      )}
      {busy && (
        <small>
          Editing the text or changing the voice cancels this request.
        </small>
      )}
      {message && <p role="alert">{message}</p>}
      {file && <Review file={file} reset={() => setFile(undefined)} />}
    </>
  );
}
function Review({ file, reset }: { file: File; reset: () => void }) {
  const player = useRef<HTMLAudioElement>(null);
  const [played, review] = useState(false);
  const [message, tell] = useState("");
  useEffect(() => {
    const src = URL.createObjectURL(file);
    if (player.current) player.current.src = src;
    return () => URL.revokeObjectURL(src);
  }, [file]);
  const share = !!navigator.share && !!navigator.canShare?.({ files: [file] });
  return (
    <>
      <p>
        Listen to the full MP3 before sending. Check names, dates and numbers.
      </p>
      <audio
        ref={player}
        aria-label="Voice reply preview"
        controls
        onEnded={() => review(true)}
        onError={() => tell("Playback failed. Try generating again.")}
      />
      <div className="row">
        <button
          className="primary"
          disabled={!played}
          onClick={() => download(file.name, file)}
        >
          <Download />
          Download MP3
        </button>
        {share && (
          <button
            className="outline"
            disabled={!played}
            onClick={async () => {
              tell("");
              try {
                await navigator.share({ files: [file] });
              } catch (e) {
                if ((e as Error).name !== "AbortError")
                  tell(
                    "Sharing unavailable. Download the MP3 and attach it in WhatsApp.",
                  );
              }
            }}
          >
            <Share2 />
            Share via WhatsApp or another app
          </button>
        )}
      </div>
      <small>
        {share
          ? "Choose WhatsApp in the share menu, then select your client and confirm. "
          : ""}
        To attach manually, download the MP3 and open your client’s WhatsApp
        chat. Choose Attach → Document and select voice-reply.mp3.
      </small>
      {message && <p role="status">{message}</p>}
      <button onClick={reset}>Discard MP3</button>
    </>
  );
}
