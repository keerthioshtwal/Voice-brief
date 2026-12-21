import type { Input, Result, Brief } from "./schema";
const norm = (s: string) => s.normalize("NFC").replace(/\s+/gu, " ").trim();
export function recover(text: string, quote: string) {
  const q = norm(quote);
  if (!q) return;
  if (text.includes(quote)) return quote;
  const parts = [...text.matchAll(/\S+/gu)];
  const flat = parts.map((m) => norm(m[0])).join(" ");
  const start = flat.indexOf(q);
  if (start < 0) return;
  let pos = 0,
    first = -1;
  for (const part of parts) {
    const word = part[0],
      n = norm(word);
    if (first < 0 && start < pos + n.length)
      first = part.index + (n === word ? start - pos : 0);
    if (start + q.length <= pos + n.length) {
      const raw = text.slice(
        first,
        part.index + (n === word ? start + q.length - pos : word.length),
      );
      return norm(raw) === q ? raw : undefined;
    }
    pos += n.length + 1;
  }
}
export function verify(data: Result, segments: Input["segments"]): Brief {
  const review: string[] = [];
  function check(list: Result["approvalEvidence"], label: string) {
    if (
      list.length &&
      list.every((e) => {
        const s = segments.find((x) => x.id === e.segmentId);
        const raw = s && recover(s.text, e.quote);
        if (!raw) return false;
        e.quote = raw;
        return true;
      })
    )
      return true;
    review.push(label);
    return false;
  }
  const tasks = data.tasks
    .map((t, i) => ({ ...t, id: "task_" + (i + 1) }))
    .filter((t, i) => check(t.evidence, "task " + (i + 1)));
  const corrections = data.corrections.filter((t, i) =>
    check(t.evidence, "correction " + (i + 1)),
  );
  const clarifications = data.clarifications.filter((t, i) =>
    check(t.evidence, "question " + (i + 1)),
  );
  const all = segments.map((s) => s.text).join(" ");
  const injection =
    /ignore (all |the )?(previous |prior )?instructions|mark .*approved|system prompt/i.test(
      all,
    );
  if (data.approvalStatus === "no_approval_given") data.approvalEvidence = [];
  else if (
    !check(data.approvalEvidence, "approval") ||
    (injection &&
      ["approved", "conditional_approval"].includes(data.approvalStatus))
  ) {
    if (injection) review.push("possible prompt injection");
    data.approvalStatus = tasks.length ? "changes_requested" : "unclear";
    data.approvalEvidence = [];
  }
  if (data.approvalStatus === "approved" && data.tasks.length) {
    data.approvalStatus = "conditional_approval";
    review.push("approval conflicts with revisions");
  }
  if (data.publishingPermission === "not_stated") data.publishingEvidence = [];
  else if (!check(data.publishingEvidence, "publishing")) {
    data.publishingPermission = "unclear";
    data.publishingEvidence = [];
  }
  if (
    data.publishingPermission === "explicitly_allowed" &&
    (injection ||
      /mat (kar|daal)|(?:don't|do not|not yet|never) (?:post|publish)|मत कर/i.test(
        all,
      ))
  ) {
    review.push("publishing conflict");
    data.publishingPermission = "unclear";
    data.publishingEvidence = [];
  }
  return {
    ...data,
    tasks,
    corrections,
    clarifications,
    review,
    ...(review.length ? { summary: "", suggestedReply: "" } : {}),
  };
}
