import { useEffect, useState } from "react";
import { download } from "../lib/studio";
type Voice = { name: string; language: string };
export function Speech({ seed }: { seed: string }) {
  const [voices, set] = useState<Voice[]>([]),
    [voice, select] = useState(""),
    [text, edit] = useState(seed),
    [rate, speed] = useState(0),
    [url, link] = useState(""),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [played, review] = useState(false),
    [bars, draw] = useState<number[]>([]);
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );
  async function run() {
    wait(true);
    fail("");
    link("");
    review(false);
    try {
      const r = await fetch("/api/speech", {
        method: "POST",
        headers: { "x-voicebrief": "1" },
        body: JSON.stringify(voice ? { voice, rate, text } : { list: true }),
      });
      if (!r.ok) throw Error();
      if (!voice) {
        const v: Voice[] = await r.json();
        if (!v.length) throw Error();
        set(v);
        select(v[0].name);
      } else {
        const wav = await r.blob(),
          ctx = new AudioContext();
        try {
          const s = (
            await ctx.decodeAudioData(await wav.arrayBuffer())
          ).getChannelData(0);
          draw(
            Array.from({ length: 160 }, (_, i) => {
              let peak = 0;
              for (
                let j = Math.floor((i * s.length) / 160);
                j < ((i + 1) * s.length) / 160;
                j++
              )
                peak = Math.max(peak, Math.abs(s[j] || 0));
              return peak;
            }),
          );
          link(URL.createObjectURL(wav));
        } finally {
          void ctx.close();
        }
      }
    } catch {
      fail(
        "Offline speech requires localhost on Windows with an installed desktop voice. Retry after other jobs finish.",
      );
    } finally {
      wait(false);
    }
  }
  return (
    <section className="stack pad" onChange={() => link("")}>
      <h3>Voice message</h3>
      <p>
        Windows speech · Review names, numbers and pronunciation before sharing.
      </p>
      <textarea
        aria-label="Voice message"
        rows={6}
        disabled={busy}
        maxLength={1200}
        value={text}
        onChange={(e) => edit(e.target.value)}
      />
      <small>{text.length} / 1200 characters</small>
      {!!voice && (
        <>
          <select
            aria-label="Language and voice"
            disabled={busy}
            value={voice}
            onChange={(e) => select(e.target.value)}
          >
            {voices.map((v) => (
              <option key={v.name} value={v.name}>
                {v.language} · {v.name}
              </option>
            ))}
          </select>
          <label>
            Rate {rate}
            <input
              type="range"
              min="-5"
              max="5"
              value={rate}
              disabled={busy}
              onChange={(e) => speed(+e.target.value)}
            />
          </label>
        </>
      )}
      <button
        className="primary"
        disabled={busy || (!!voice && (!text.trim() || text.length > 1200))}
        onClick={run}
      >
        {busy
          ? "Preparing…"
          : voice
            ? "Generate audio"
            : "Find installed voices"}
      </button>
      {error && <p role="alert">{error}</p>}
      {url && (
        <>
          <svg viewBox="0 0 480 72" aria-label="Speech waveform">
            {bars.map((v, i) => (
              <rect
                key={i}
                x={i * 3}
                y={35 - v * 35}
                width="2"
                height={1 + 70 * v}
                fill="var(--accent)"
              />
            ))}
          </svg>
          <audio controls src={url} onEnded={() => review(true)} />
          <button
            disabled={!played}
            onClick={async () =>
              download("voice-message.wav", await (await fetch(url)).blob())
            }
          >
            Download WAV after listening
          </button>
          <button
            disabled={!played || busy}
            onClick={async () => {
              wait(true);
              try {
                const data = await (await fetch(url)).blob();
                const result = await fetch("/api/opus", {
                  method: "POST",
                  headers: { "x-voicebrief": "1" },
                  body: data,
                });
                if (!result.ok) throw Error();
                download("voice-message.ogg", await result.blob());
              } catch {
                fail("Opus export unavailable. Try downloading the WAV.");
              } finally {
                wait(false);
              }
            }}
          >
            Download Ogg / Opus
          </button>
        </>
      )}
    </section>
  );
}
