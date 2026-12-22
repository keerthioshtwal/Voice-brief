import { VoiceFile } from "./VoiceFile";
import { useEffect, useState, useRef } from "react";
import { download } from "../lib/studio";
type Voice = { name: string; language: string };
export function Speech({ seed }: { seed: string }) {
  const [desktop, setDesktop] = useState(false);
  const [local, setLocal] = useState(false);
  const [device, setDevice] = useState<SpeechSynthesisVoice[]>([]);
  const [uri, choose] = useState("");
  const active = useRef<SpeechSynthesisUtterance | null>(null);
  useEffect(() => {
    const synth = window.speechSynthesis;
    const refresh = () =>
      setDevice(synth?.getVoices().filter((v) => v.localService) ?? []);
    const timer = setTimeout(() => {
      const win =
        ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname) &&
        /Windows/.test(navigator.userAgent);
      setLocal(win);
      refresh();
    }, 0);
    synth?.addEventListener("voiceschanged", refresh);
    return () => {
      clearTimeout(timer);
      synth?.removeEventListener("voiceschanged", refresh);
      if (active.current) {
        active.current = null;
        synth?.cancel();
      }
    };
  }, []);
  const current = device.find((v) => v.voiceURI === uri) ?? device[0];
  function speak() {
    const synth = window.speechSynthesis;
    if (active.current) {
      active.current = null;
      synth.cancel();
      wait(false);
      return;
    }
    if (!current || !synth) return;
    fail("");
    const u = new SpeechSynthesisUtterance(text.trim());
    u.voice = current;
    u.lang = current.lang;
    u.rate = 2 ** (rate / 5);
    active.current = u;
    wait(true);
    function finish(error = false) {
      if (active.current !== u) return;
      active.current = null;
      wait(false);
      if (error)
        fail(
          "Playback failed. Try another device voice or check your speech settings.",
        );
    }
    u.onend = () => finish();
    u.onerror = () => finish(true);
    try {
      synth.speak(u);
    } catch {
      finish(true);
    }
  }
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
      setDesktop(false);
      select("");
      fail(
        "Windows export unavailable. Your text is saved in this tab. Try browser playback or retry export.",
      );
    } finally {
      wait(false);
    }
  }
  return (
    <section className="stack pad" onChange={() => link("")}>
      <h3>Send a voice reply</h3>
      <textarea
        aria-label="Voice message"
        placeholder="Type or paste your reply here"
        rows={4}
        disabled={busy}
        maxLength={1200}
        value={text}
        onChange={(e) => edit(e.target.value)}
      />
      <small>{text.length} / 1200 characters</small>
      <VoiceFile text={text} disabled={busy} />
      <h3>Device playback</h3>
      <p>
        {desktop ? "Windows audio export" : "On-device voice preview"} · Review
        names, numbers and pronunciation before sharing.
      </p>
      {local && (
        <button
          disabled={busy}
          onClick={() => {
            setDesktop(!desktop);
            fail("");
            link("");
            if (!desktop && !voice) void run();
          }}
        >
          {desktop ? "Use browser playback" : "Use Windows audio export"}
        </button>
      )}
      {!desktop && !current && (
        <p role="status">
          Waiting for device voices. If none appear, enable a text-to-speech
          voice in your device language settings and reload.
        </p>
      )}
      {(desktop ? !!voice : !!current) && (
        <>
          <select
            aria-label="Language and voice"
            disabled={busy}
            value={desktop ? voice : current?.voiceURI}
            onChange={(e) =>
              desktop ? select(e.target.value) : choose(e.target.value)
            }
          >
            {!desktop
              ? device.map((v) => (
                  <option key={v.voiceURI} value={v.voiceURI}>
                    {v.lang} · {v.name}
                  </option>
                ))
              : voices.map((v) => (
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
      {!desktop ? (
        <button
          className="primary"
          disabled={!busy && (!current || !text.trim() || text.length > 1200)}
          onClick={speak}
        >
          {busy ? "Stop playback" : "Play voice message"}
        </button>
      ) : (
        <button
          className="primary"
          disabled={busy || (!!voice && (!text.trim() || text.length > 1200))}
          onClick={run}
        >
          {busy ? "Preparing…" : "Generate audio"}
        </button>
      )}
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
