import { spawn } from "node:child_process";
import binary from "ffmpeg-static";
import { body } from "./body";
export async function opus(req: Request) {
  const host = new URL(req.headers.get("origin") || "https://invalid");
  if (
    !["localhost", "127.0.0.1"].includes(host.hostname) ||
    host.host !== req.headers.get("host") ||
    process.env.VERCEL
  )
    return new Response(null, { status: 403 });
  const input = await body(req, 16000000);
  if (
    input.toString("ascii", 0, 4) !== "RIFF" ||
    input.toString("ascii", 8, 12) !== "WAVE"
  )
    return new Response(null, { status: 400 });
  const bytes = await new Promise<Buffer>((resolve, reject) => {
    const child = spawn(
      /* turbopackIgnore: true */ process.env.FFMPEG_PATH || binary || "ffmpeg",
      [
        "-nostdin",
        "-v",
        "error",
        "-xerror",
        "-max_alloc",
        "33554432",
        "-threads",
        "1",
        "-protocol_whitelist",
        "pipe",
        "-codec_whitelist",
        "pcm_s16le",
        "-f",
        "wav",
        "-i",
        "pipe:0",
        "-map",
        "0:a:0",
        "-map_metadata",
        "-1",
        "-ac",
        "1",
        "-ar",
        "48000",
        "-c:a",
        "libopus",
        "-b:a",
        "32k",
        "-f",
        "ogg",
        "pipe:1",
      ],
      {
        timeout: 15000,
        windowsHide: true,
        signal: req.signal,
        env: { NODE_ENV: process.env.NODE_ENV, PATH: process.env.PATH },
      },
    );
    const chunks: Buffer[] = [];
    let size = 0;
    child.stdout.on("data", (b: Buffer) => {
      size += b.length;
      if (size > 4000000) child.kill();
      else chunks.push(b);
    });
    child.stderr.resume();
    child.stdin.on("error", reject);
    child.on("error", reject);
    child.on("close", (c) =>
      c === 0 && size && size <= 4000000
        ? resolve(Buffer.concat(chunks))
        : reject(Error()),
    );
    child.stdin.end(input);
  });
  return new Response(new Uint8Array(bytes), {
    headers: { "Content-Type": "audio/ogg", "Cache-Control": "no-store" },
  });
}
