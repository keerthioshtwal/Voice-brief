import { afterEach, it, vi, expect } from "vitest";
import { POST } from "../app/api/vault/route";
const uid = crypto.randomUUID(),
  brief = crypto.randomUUID();
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
function setup(mode: string) {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:55339");
  vi.stubEnv("SUPABASE_SECRET_KEY", "server-fixture");
  const calls: string[] = [];
  vi.stubGlobal(
    "fetch",
    async (input: RequestInfo | URL, options?: RequestInit) => {
      const u = new URL(input instanceof Request ? input.url : String(input));
      calls.push(u.pathname);
      if (u.pathname.endsWith("/user")) {
        expect(new Headers(options?.headers).get("authorization")).toBe(
          "Bearer viewer-fixture",
        );
        return mode === "expired"
          ? Response.json({ message: "invalid" }, { status: 401 })
          : Response.json({ id: uid });
      }
      if (u.pathname.endsWith("/consume"))
        return Response.json(mode !== "quota");
      if (u.pathname.endsWith("/projects")) {
        if (u.searchParams.get("workspace") !== "eq." + uid) throw Error();
        return Response.json(
          mode === "other" ? null : { payload: { notes: [] } },
        );
      }
      if (u.pathname.endsWith("/recordings")) {
        if (
          u.searchParams.get("workspace") !== "eq." + uid ||
          u.searchParams.get("brief") !== "eq." + brief
        )
          throw Error();
        return Response.json({ id: "clip" });
      }
      if (u.pathname.endsWith("/voicebrief/" + uid + "/clip"))
        return new Response("fixture audio");
      return Response.json({}, { status: 400 });
    },
  );
  return calls;
}
it.each([
  ["expired", 401],
  ["quota", 429],
  ["other", 404],
  ["owner", 200],
] as const)("vault playback %s", async (mode, status) => {
  const calls = setup(mode);
  const log = vi.spyOn(console, "info").mockImplementation(() => {});
  const r = await POST(
    new Request(
      "http://localhost/api/vault?action=play&brief=" + brief + "&note=n1",
      { method: "POST", headers: { authorization: "Bearer viewer-fixture" } },
    ),
  );
  expect(r.status).toBe(status);
  expect(calls.some((x) => x.includes("/storage/"))).toBe(mode === "owner");
  if (status === 200) {
    expect(r.headers.get("cache-control")).toContain("no-store");
    expect(await r.text()).toBe("fixture audio");
  }
  expect(JSON.stringify(log.mock.calls)).not.toMatch(/fixture|Bearer|clip|n1/);
});
