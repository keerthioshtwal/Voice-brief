import { test, expect } from "vitest";
import { tone } from "./fixture";
import { decode } from "../lib/audio";
import { opus } from "../lib/opus";
import { rmsDb } from "../lib/meter";
import { proposal, videoTimes } from "../lib/studio";
test("generated PCM → Ogg Opus → FFmpeg playback", async () => {
  const wav = await decode(tone());
  const r = await opus(
    new Request("http://localhost/api/opus", {
      method: "POST",
      headers: { origin: "http://localhost", host: "localhost" },
      body: new Uint8Array(wav),
    }),
  );
  const ogg = Buffer.from(await r.arrayBuffer());
  expect(ogg.toString("ascii", 0, 4)).toBe("OggS");
  expect((await decode(ogg)).length).toBeCloseTo(wav.length, -2);
});
test("signal amplitude and silence", () => {
  expect(rmsDb(Float32Array.from([0, 0]))).toBeNull();
  expect(rmsDb(Float32Array.from([0.5, -0.5]))).toBeCloseTo(-6.02);
});
test("forward Hinglish delivery with anchored date", () => {
  expect(
    proposal("Kal shaam 5 baje tak reel bhej dena.", "2030-01-31T11:30"),
  ).toBe("2030-02-01T17:00");
  expect(proposal("Tomorrow at 5 PM UTC", "2030-01-31T11:30")).toBe("");
  expect(proposal("Kal shaam 5 baje", "2030-01-31T11:30")).toBe("");
});
test("spoken numbers and clock times stay distinct", () => {
  expect(videoTimes("last five seconds", 40)).toEqual([35]);
  expect(videoTimes("first three seconds", 40)).toEqual([0, 3]);
  expect(videoTimes("send at 12:15 pm", 900)).toEqual([]);
});
