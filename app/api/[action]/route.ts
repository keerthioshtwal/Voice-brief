import { body } from "../../../lib/body";
import { verifyUser, audit } from "../../../lib/server";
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
const processing = new Set<string>();
const guestRequests = new Map<string, number>();
let until = 0,
  count = 0,
  active = 0;
export async function POST(
  req: Request,
  { params }: { params: Promise<{ action: string }> },
) {
  if (Date.now() > until) {
    until = Date.now() + 60000;
    count = 0;
    guestRequests.clear();
  }
  if (++count > Number(process.env.GLOBAL_RPM || 45) || active >= 4)
    return Response.json(
      { error: "Server busy. Retry in a minute." },
      { status: 429 },
    );
  active++;
  const start = Date.now(),
    id = crypto.randomUUID();
  let op = "unknown",
    status = 200,
    lock = "";
  try {
    if (req.headers.get("x-voicebrief") !== "1")
      throw new Failure("Missing request header.", 403);
    const { action } = await params;
    if (
      ["preview", "transcribe", "generate-brief", "conversation"].includes(
        action,
      )
    ) {
      op = action;
      const live =
        process.env.NODE_ENV === "production" &&
        process.env.GEMINI_API_KEY &&
        action !== "preview";
      let uid = "";
      if (
        process.env.NEXT_PUBLIC_SUPABASE_URL ||
        (live && process.env.GUEST_AI !== "yes")
      ) {
        uid = (await verifyUser(req, action)).uid;
      } else if (live) {
        uid = "guest:" + (req.headers.get("x-forwarded-for") || "shared");
        const used = guestRequests.get(uid) || 0;
        if (used >= 12)
          throw new Failure("Guest AI limit reached. Retry in a minute.", 429);
        guestRequests.set(uid, used + 1);
      }
      if (uid) {
        if (action === "conversation" || action === "generate-brief") {
          if (processing.has(uid))
            throw new Failure("Analysis already running.", 409);
          lock = uid;
          processing.add(uid);
        }
      }
    }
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
    status = err.status;
    return Response.json({ error: err.message }, { status: err.status });
  } finally {
    if (lock) processing.delete(lock);
    active--;
    audit(id, op, start, status);
  }
}
