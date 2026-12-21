import { useEffect, useMemo, useState } from "react";
import { Play, Pause, RotateCcw, Volume2 } from "lucide-react";
import { clock } from "./ui";
export function Player({
  wav,
  audio,
  time,
  onTime,
}: {
  wav: ArrayBuffer;
  audio: React.RefObject<HTMLAudioElement | null>;
  time: number;
  onTime: (t: number) => void;
}) {
  const [playing, set] = useState(false);
  const duration = (wav.byteLength - 44) / 32000;
  const bars = useMemo(() => {
    const pcm = new Int16Array(wav, 44);
    const a = Array(100).fill(0);
    pcm.forEach((v, i) => {
      const j = Math.floor((i * 100) / pcm.length);
      a[j] = Math.max(a[j], Math.abs(v));
    });
    return a.map((n) => Math.max(3, (n * 60) / Math.max(...a)));
  }, [wav]);
  useEffect(() => {
    const el = audio.current!,
      url = URL.createObjectURL(new Blob([wav], { type: "audio/wav" }));
    el.setAttribute("src", url);
    return () => {
      el.pause();
      el.removeAttribute("src");
      el.load();
      URL.revokeObjectURL(url);
    };
  }, [audio, wav]);
  return (
    <div>
      <audio
        ref={audio}
        onPlay={() => set(true)}
        onPause={() => set(false)}
        onTimeUpdate={(e) => onTime(e.currentTarget.currentTime)}
      />
      <div
        style={{
          position: "relative",
          height: 70,
          display: "flex",
          alignItems: "center",
          gap: "0.35%",
        }}
      >
        {bars.map((height, i) => (
          <i
            key={i}
            style={{
              height,
              width: "0.65%",
              borderRadius: 5,
              background:
                i < (time / duration) * 100 ? "var(--accent)" : "var(--muted)",
              opacity: i < (time / duration) * 100 ? 1 : 0.45,
            }}
          />
        ))}
        <input
          style={{
            position: "absolute",
            width: "100%",
            height: "100%",
            opacity: 0,
            margin: 0,
          }}
          aria-label="Seek"
          type="range"
          value={time}
          max={duration}
          step=".01"
          onChange={(e) => (audio.current!.currentTime = +e.target.value)}
        />
      </div>
      <div className="row between">
        <button
          aria-label={playing ? "Pause" : "Play"}
          className="primary"
          onClick={() =>
            playing ? audio.current!.pause() : audio.current!.play()
          }
        >
          {playing ? <Pause /> : <Play />}
        </button>
        <button
          aria-label="Restart"
          onClick={() => (audio.current!.currentTime = 0)}
        >
          <RotateCcw />
        </button>
        <time>
          {clock(time)} / {clock(duration)}
        </time>
        <select
          aria-label="Speed"
          defaultValue={1}
          onChange={(e) => (audio.current!.playbackRate = +e.target.value)}
        >
          {[0.75, 1, 1.25, 1.5, 2].map((n) => (
            <option key={n} value={n}>
              {n}×
            </option>
          ))}
        </select>
        <Volume2 />
        <input
          style={{ width: 70 }}
          aria-label="Volume"
          type="range"
          defaultValue={1}
          max={1}
          step=".01"
          onChange={(e) => (audio.current!.volume = +e.target.value)}
        />
      </div>
    </div>
  );
}
