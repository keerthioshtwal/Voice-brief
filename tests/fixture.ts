import { execFileSync } from "node:child_process";
import binary from "ffmpeg-static";
export function tone(format = "ogg", seconds = 2, silent = false) {
  return execFileSync(
    process.env.FFMPEG_PATH || binary!,
    [
      "-v",
      "error",
      "-f",
      "lavfi",
      "-i",
      silent ? "anullsrc" : "sine=frequency=440",
      "-t",
      String(seconds),
      "-ac",
      "1",
      "-ar",
      "16000",
      ...(["ogg", "webm"].includes(format)
        ? ["-c:a", "libopus"]
        : format === "mp4"
          ? ["-c:a", "aac", "-movflags", "frag_keyframe+empty_moov"]
          : []),
      "-f",
      format,
      "pipe:1",
    ],
    { maxBuffer: 12000000 },
  );
}
