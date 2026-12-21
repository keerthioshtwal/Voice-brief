import { createClient } from "@supabase/supabase-js";
import { Failure } from "./audio";
export function admin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
    key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key)
    throw new Failure("Private workspace needs server configuration.", 503);
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
export async function verifyUser(req: Request, operation: string) {
  const token = req.headers.get("authorization")?.match(/^Bearer (\S+)$/)?.[1];
  if (!token) throw new Failure("Sign in to continue.", 401);
  const db = admin();
  const { data, error } = await db.auth.getUser(token);
  if (error || !data.user)
    throw new Failure("Session expired. Sign in again.", 401);
  const uid = data.user.id;
  const { data: allowed, error: err } = await db.rpc("consume", {
    who: uid,
    op: operation,
    ceiling: Number(process.env.USER_RPM || 15),
  });
  if (err || !allowed)
    throw new Failure("Quota unavailable. Retry in a minute.", 429);
  return { db, uid };
}
export async function cleanup(workspace?: string) {
  const db = admin();
  let q = db.from("cleanup").select("workspace,id").limit(100);
  if (workspace) q = q.eq("workspace", workspace);
  const rows = (await q.throwOnError()).data;
  if (rows.length) {
    await db.storage
      .from("voicebrief")
      .remove(rows.map((x) => x.workspace + "/" + x.id))
      .then((r) => {
        if (r.error) throw r.error;
      });
    await db
      .from("cleanup")
      .delete()
      .in(
        "id",
        rows.map((r) => r.id),
      )
      .throwOnError();
  }
  return rows.length;
}
export function audit(
  id: string,
  operation: string,
  start: number,
  status: number,
) {
  console.info(
    JSON.stringify({ id, operation, durationMs: Date.now() - start, status }),
  );
}
