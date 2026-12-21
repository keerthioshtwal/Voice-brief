import { decode, Failure } from "../../../lib/audio";
import { generate, transcriber } from "../../../lib/provider";
import { request } from "../../../lib/schema";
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
    const wav = await decode(await body(req, 1e7));
    return action === "preview"
      ? new Response(new Uint8Array(wav), {
          headers: { "Content-Type": "audio/wav", "Cache-Control": "no-store" },
        })
      : Response.json(await transcriber().transcribe(wav));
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
