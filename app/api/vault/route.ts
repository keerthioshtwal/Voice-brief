import { verifyUser, cleanup, audit } from "../../../lib/server";
import { decode, Failure } from "../../../lib/audio";
import { body } from "../../../lib/body";
import { z } from "zod";
export const runtime = "nodejs";
let active = 0;
export async function POST(req: Request) {
  const start = Date.now(),
    id = crypto.randomUUID();
  let status = 200,
    op = "vault";
  if (active >= 4)
    return Response.json(
      { error: "Server busy. Retry shortly." },
      { status: 429 },
    );
  active++;
  try {
    const p = new URL(req.url).searchParams;
    const action = z
      .enum(["init", "erase", "upload", "play", "remove", "clean"])
      .parse(p.get("action"));
    op = action;
    const { db, uid } = await verifyUser(req, action);
    if (action === "init") {
      await db
        .from("workspaces")
        .upsert({ id: uid }, { ignoreDuplicates: true })
        .throwOnError();
      await db
        .from("workspace_members")
        .upsert({ workspace: uid, member: uid }, { ignoreDuplicates: true })
        .throwOnError();
      return Response.json({ uid });
    }
    if (action === "erase") {
      const result = await db.auth.admin.deleteUser(uid);
      if (result.error) throw result.error;
      await cleanup(uid);
      return Response.json({ deleted: true });
    }
    if (action === "clean")
      return Response.json({ removed: await cleanup(uid) });
    const brief = z.uuid().parse(p.get("brief")),
      note = z
        .string()
        .regex(/^[\w-]{1,64}$/)
        .parse(p.get("note"));
    const parent = (
      await db
        .from("projects")
        .select("payload")
        .match({ id: brief, workspace: uid, kind: "brief" })
        .single()
    ).data;
    if (!parent) throw new Failure("Brief unavailable.", 404);
    const match = { workspace: uid, brief, note };
    const bucket = db.storage.from("voicebrief");
    if (action === "upload") {
      const input = await body(req, 10000000);
      const wav = await decode(input);
      if (
        !parent.payload.notes.some(
          (n: { id: string; seconds: number }) =>
            n.id === note && n.seconds === (wav.length - 44) / 32000,
        )
      )
        throw new Failure("Save the current transcript first.");
      const key = crypto.randomUUID();
      const { error } = await db
        .from("recordings")
        .insert({ ...match, id: key });
      if (error)
        throw new Failure("Recording already saved or unavailable.", 409);
      try {
        const result = await bucket.upload(
          uid + "/" + key,
          new Uint8Array(wav),
          { contentType: "audio/wav", cacheControl: "0" },
        );
        if (result.error) throw result.error;
        await db
          .from("recordings")
          .update({ ready: true })
          .select("id")
          .eq("id", key)
          .single()
          .throwOnError();
      } catch (e) {
        await db.from("recordings").delete().eq("id", key);
        await db.from("cleanup").upsert({ workspace: uid, id: key });
        await cleanup(uid);
        throw e;
      }
    } else if (action === "remove") {
      await db.from("recordings").delete().match(match).throwOnError();
      await cleanup(uid);
    } else {
      const row = (
        await db
          .from("recordings")
          .select("id")
          .match({ ...match, ready: true })
          .single()
      ).data;
      if (!row) throw new Failure("Recording unavailable.", 404);
      const result = await bucket.download(uid + "/" + row.id);
      if (result.error) throw result.error;
      return new Response(result.data, {
        headers: {
          "Cache-Control": "private, no-store",
          "Content-Type": "audio/wav",
        },
      });
    }
    return Response.json({ ok: true });
  } catch (e) {
    status =
      e instanceof Failure ? e.status : e instanceof z.ZodError ? 400 : 503;
    return Response.json(
      {
        error:
          e instanceof Failure
            ? e.message
            : "Private storage operation failed. Refresh and check saved data before retrying.",
      },
      { status },
    );
  } finally {
    active--;
    audit(id, op, start, status);
  }
}
