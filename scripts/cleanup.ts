import { cleanup, admin } from "../lib/server";
async function run() {
  await admin()
    .from("recordings")
    .delete()
    .eq("ready", false)
    .lt("created_at", new Date(Date.now() - 3600000).toISOString())
    .throwOnError();
  while ((await cleanup()) === 100) {}
  await admin()
    .from("usage_events")
    .delete()
    .lt("window_start", new Date(Date.now() - 86400000).toISOString())
    .throwOnError();
}
run().catch(() => {
  console.error("Cleanup failed");
  process.exitCode = 1;
});
