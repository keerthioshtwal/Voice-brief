import { decode, Failure } from "../../../lib/audio";
import { generate, transcriber } from "../../../lib/provider";
import { request } from "../../../lib/schema";
import { limits, checkTotals } from "../../../lib/limits";
import { z } from "zod";
import { snapshot } from "../../../lib/context/model";
import { analyze } from "../../../lib/context/pipeline";
import { receipt, validateMedia } from "../../../lib/context/receipt";
export const runtime = "nodejs";
export const maxDuration = 150;
let until = 0,
  count = 0,
  active = 0;
async function body(req: Request, max: number) {
  const reader = req.body?.getReader(),
    chunks: Buffer[] = [];
  let size = 0;
  if (!reader) throw new Failure("Empty request.");
  let expired = false;
  const timer = setTimeout(() => {
    expired = true;
    void reader.cancel();
  }, 30000);
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (expired) throw new Failure("Upload timed out.", 408);
      if (done) break;
      size += value.length;
      if (size > max) {
        void reader.cancel();
        throw new Failure("Request too large.", 413);
      }
      chunks.push(Buffer.from(value));
    }
    return Buffer.concat(chunks);
  } finally {
    clearTimeout(timer);
  }
}
export async function POST(
  req: Request,
  { params }: { params: Promise<{ action: string }> },
) {
  if (Date.now() > until) {
    until = Date.now() + 60000;
    count = 0;
  }
  if (++count > 45 || active >= 4)
    return Response.json(
      { error: "Server busy. Retry in a minute." },
      { status: 429 },
    );
  active++;
  try {
    if (req.headers.get("x-voicebrief") !== "1")
      throw new Failure("Missing request header.", 403);
    const { action } = await params;
    if (
      action === "conversation" ||
      (action === "generate-brief" && req.headers.get("x-context") === "2")
    ) {
      const raw = await body(req, 600000);
      let parsed;
      try {
        parsed = snapshot.parse(JSON.parse(raw.toString()));
      } catch {
        throw new Failure(
          "Invalid conversation. Check limits, missing notes and segment IDs.",
        );
      }
      validateMedia(parsed);
      return Response.json(await analyze(parsed, undefined, req.signal));
    }
    if (action === "generate-brief") {
      const raw = await body(req, 160000);
      let value;
      try {
        value = request.parse(JSON.parse(raw.toString()));
      } catch {
        throw new Failure("Check transcript length and empty lines.");
      }
      if (
        new Set(value.segments.map((s) => s.id)).size !== value.segments.length
      )
        throw new Failure("Duplicate segment.");
      return Response.json(await generate(value));
    }
    if (!["preview", "transcribe"].includes(action))
      throw new Failure("Unknown action.", 404);
    const data = await body(req, limits.bytes);
    const wav = await decode(data);
    const siblings = req.headers.get("x-siblings");
    if (siblings) {
      let manifest;
      try {
        manifest = z
          .array(
            z.strictObject({
              bytes: z.int().nonnegative().max(limits.bytes),
              seconds: z.number().nonnegative().max(limits.seconds),
              receipt: z.string().max(128),
            }),
          )
          .max(limits.notes - 1)
          .parse(JSON.parse(siblings));
      } catch {
        throw new Failure("Invalid recording manifest.");
      }
      if (
        manifest.some(
          (n) => n.seconds && n.receipt !== receipt(n.bytes, n.seconds),
        )
      )
        throw new Failure(
          "Recording preview expired. Refresh the affected previews.",
        );
      const error = checkTotals([
        ...manifest,
        { bytes: data.length, seconds: (wav.length - 44) / 32000 },
      ]);
      if (error) throw new Failure(error);
    }
    return action === "preview"
      ? new Response(new Uint8Array(wav), {
          headers: {
            "x-receipt": receipt(data.length, (wav.length - 44) / 32000),
            "Content-Type": "audio/wav",
            "Cache-Control": "no-store",
          },
        })
      : Response.json(await transcriber().transcribe(wav, req.signal));
  } catch (e) {
    const err =
      e instanceof Failure
        ? e
        : new Failure("Processing failed. Please retry.", 500);
    return Response.json({ error: err.message }, { status: err.status });
  } finally {
    active--;
  }
}
