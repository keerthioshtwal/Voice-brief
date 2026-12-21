import { account } from "./account";
import type { Analysis, Review } from "./context/model";
import type { Recording } from "../components/useConversation";
export type Saved = {
  notes: Recording[];
  analysis: Analysis;
  history: Review[];
  edits: Record<string, string | null>;
  draft?: string;
  dirty: boolean;
  manual: boolean;
  text: string;
  review: string;
  approval: string;
  generated: string;
  demo?: string;
};
export type Project = {
  id: string;
  workspace: string;
  parent: string | null;
  name: string;
  kind: string;
  revision: number;
  payload: Saved;
  archived: boolean;
  updated_at: string;
};
export async function projects(): Promise<Project[]> {
  return (
    await account!
      .from("projects")
      .select("*")
      .order("updated_at", { ascending: false })
      .throwOnError()
  ).data;
}
export async function saveProject(
  x: Project | undefined,
  name: string,
  payload: Saved,
  change: string,
  parent?: string,
) {
  const table = account!.from("projects");
  const fields = { name, payload, change };
  const q = x
    ? table.update(fields).eq("id", x.id).eq("revision", x.revision)
    : table.insert({
        ...fields,
        workspace: (await account!.auth.getUser()).data.user?.id,
        parent,
        kind: "brief",
      });
  const { data, error } = await q.select("*").single();
  if (error)
    throw Error(
      "Save failed. Check your session and compare the latest revision in another tab before retrying.",
    );
  return data as Project;
}
