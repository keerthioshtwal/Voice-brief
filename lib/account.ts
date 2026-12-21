import { createClient } from "@supabase/supabase-js";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
  key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
export const account = url && key ? createClient(url, key) : null;
export async function authorization(): Promise<Record<string, string>> {
  const token = (await account?.auth.getSession())?.data.session?.access_token;
  return token ? { Authorization: "Bearer " + token } : {};
}
export async function vault(
  action: string,
  brief = "",
  note = "",
  body?: ArrayBuffer,
) {
  const res = await fetch(
    "/api/vault?" + new URLSearchParams({ action, brief, note }),
    {
      method: "POST",
      headers: await authorization(),
      body,
      signal: AbortSignal.timeout(45000),
    },
  );
  if (!res.ok) throw Error((await res.json()).error);
  return res;
}
