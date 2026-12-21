import { limits } from "./limits";
import { spawn } from "node:child_process";
import {
  mkdtempSync,
  openSync,
  closeSync,
  writeFileSync,
  unlinkSync,
  rmdirSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import binary from "ffmpeg-static";
export class Failure extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}
export function decode(input: Buffer) {
  if (!input.length) throw new Failure("Empty recording.");
  if (input.length > limits.bytes)
    throw new Failure("File exceeds " + limits.bytes / 1e6 + " MB.");
  const head = input.toString("latin1", 0, 12);
  const format = head.startsWith("OggS")
    ? "ogg"
    : head.startsWith("RIFF") && head.endsWith("WAVE")
      ? "wav"
      : head.slice(4, 8) === "ftyp"
        ? "mov"
        : input.readUInt8() === 26
          ? "matroska"
          : head.startsWith("ID3") || input[0] === 255
            ? "mp3"
            : "";
  if (!format)
    throw new Failure(
      "Unsupported audio container. Choose MP3, WAV, M4A, Ogg/Opus or WebM.",
    );
  return new Promise<Buffer>((resolve, reject) => {
    // A seekable, unlinked descriptor supports trailing MP4 metadata on POSIX.
    let fd: number | undefined;
    if (format === "mov") {
      const dir = mkdtempSync(join(tmpdir(), "voicebrief-")),
        path = join(dir, "input");
      try {
        writeFileSync(path, input, { mode: 0o600 });
        fd = openSync(path, "r");
      } finally {
        try {
          unlinkSync(path);
        } finally {
          rmdirSync(dir);
        }
      }
    }
    if (format === "wav" && input.readUInt32LE(4) === 0xffffffff) {
      const tag = input.indexOf("data", 12);
      if (
        tag > 0 &&
        tag + 8 <= input.length &&
        input.readUInt32LE(tag + 4) === 0xffffffff
      ) {
        input.writeUInt32LE(input.length - 8, 4);
        input.writeUInt32LE(input.length - tag - 8, tag + 4);
      }
    }
    const child = spawn(
      /* turbopackIgnore: true */ process.env.FFMPEG_PATH || binary || "ffmpeg",
      [
        "-nostdin",
        "-hide_banner",
        "-loglevel",
        "error",
        "-xerror",
        "-max_alloc",
        "33554432",
        "-threads",
        "1",
        "-protocol_whitelist",
        fd === undefined ? "pipe" : "fd",
        "-codec_whitelist",
        "opus,mp3,mp3float,aac,vorbis,alac,pcm_s16le,pcm_s24le,pcm_s32le,pcm_u8,pcm_f32le",
        "-f",
        format,
        "-i",
        fd === undefined ? "pipe:0" : "fd:",
        "-map",
        "0:a:0",
        "-ac",
        "1",
        "-ar",
        "16000",
        "-t",
        String(limits.seconds + 1),
        "-f",
        "s16le",
        "pipe:1",
      ],
      {
        stdio: [fd ?? "pipe", "pipe", "pipe"],
        env: { NODE_ENV: process.env.NODE_ENV, PATH: process.env.PATH },
      },
    );
    if (fd !== undefined) closeSync(fd);
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      reject(new Failure("Audio decoding timed out.", 408));
    }, 15000);
    const chunks: Buffer[] = [];
    let errors = "";
    child.stdin?.on("error", () => {});
    child.stdin?.end(input);
    child.stderr!.on("data", (b) => {
      if (errors.length < 2048) errors += b;
    });
    let bytes = 0;
    child.stdout!.on("data", (b) => {
      bytes += b.length;
      if (bytes > limits.seconds * 32000) {
        child.kill("SIGKILL");
        reject(
          new Failure("Recording exceeds " + limits.seconds / 60 + " minutes."),
        );
        return;
      }
      chunks.push(b);
    });
    child.on("error", () =>
      reject(new Failure("Audio decoder unavailable.", 503)),
    );
    child.on("close", (code) => {
      clearTimeout(timer);
      const pcm = Buffer.concat(chunks);
      if (code)
        return reject(
          new Failure(
            /matches no streams/i.test(errors)
              ? "No audio stream."
              : /whitelist/i.test(errors)
                ? "Unsupported audio codec."
                : "Corrupt or unreadable audio.",
          ),
        );
      if (!pcm.length) return reject(new Failure("Empty audio stream."));
      if (pcm.length > limits.seconds * 32000)
        return reject(
          new Failure("Recording exceeds " + limits.seconds / 60 + " minutes."),
        );
      if (
        !new Int16Array(pcm.buffer, pcm.byteOffset, pcm.length / 2).some(
          (x) => Math.abs(x) > 20,
        )
      )
        return reject(new Failure("No speech detected. Recording is silent."));
      const h = Buffer.alloc(44);
      h.write("RIFF");
      h.writeUInt32LE(pcm.length + 36, 4);
      h.write("WAVEfmt ", 8);
      h.writeUInt32LE(16, 16);
      h.writeUInt16LE(1, 20);
      h.writeUInt16LE(1, 22);
      h.writeUInt32LE(16000, 24);
      h.writeUInt32LE(32000, 28);
      h.writeUInt16LE(2, 32);
      h.writeUInt16LE(16, 34);
      h.write("data", 36);
      h.writeUInt32LE(pcm.length, 40);
      resolve(Buffer.concat([h, pcm]));
    });
  });
}
