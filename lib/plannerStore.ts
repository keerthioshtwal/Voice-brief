import { account } from "./account";
import { bookSchema, type Book } from "./studio";
async function personal() {
  if (!account) throw Error("Configure a local Supabase workspace first.");
  const { data, error } = await account.auth.getUser();
  if (error || !data.user) throw Error("Workspace session expired.");
  return { table: account.from("planners"), workspace: data.user.id };
}
export async function loadPlanner() {
  const { table, workspace } = await personal();
  const result = await table
    .select("*")
    .eq("workspace", workspace)
    .maybeSingle();
  if (result.error)
    throw Error("Could not open the planner. Check migration 002.");
  return {
    owner: workspace,
    revision: Number(result.data?.revision || 0),
    book: result.data ? bookSchema.parse(result.data.data) : null,
  };
}
export async function savePlanner(book: Book, owner: string, revision: number) {
  const { table, workspace } = await personal();
  if (owner !== workspace) throw Error("Session changed. Reopen the planner.");
  const row = {
    workspace,
    data: bookSchema.parse(book),
    revision: revision + 1,
  };
  const op = revision
    ? table.update(row).eq("workspace", workspace).eq("revision", revision)
    : table.insert(row);
  const result = await op.select("revision").single();
  if (result.error)
    throw Error(
      "Save failed or another tab edited the planner. Changes remain in this tab.",
    );
  return row.revision;
}
