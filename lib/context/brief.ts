import type { Analysis, Atom, Review } from "./model";
import type { Result } from "../schema";
export type Work = {
  id: string;
  text: string;
  sources: Atom[];
  manual: boolean;
  keep: boolean;
};
export function decisions(a: Analysis) {
  const actions = a.atoms.filter(
    (x) => x.status === "active" && x.kind === "edit",
  );
  const relevant = a.atoms.filter((x) => x.kind !== "information");
  const mixed =
    new Set(relevant.map((x) => x.asset + "|" + x.version)).size > 1;
  const blocked =
    a.atoms.some((x) => x.edited) ||
    a.partial ||
    !a.confirmed ||
    !!a.alerts.length ||
    mixed ||
    a.conflicts.some((c) => c.status !== "resolved") ||
    a.atoms.some((x) => ["ambiguous", "unresolved"].includes(x.status));
  const clear = (x: Atom) =>
    !x.edited &&
    x.asset !== "unknown" &&
    x.scope !== "unknown" &&
    !/previous|last version|old version|pichl|not approved|unapproved|approve nahi|approved nahi|don't approve/i.test(
      x.quote,
    ) &&
    !["previous", "unknown", "last"].includes(x.version.toLowerCase());
  const approvals = relevant.filter(
    (x) =>
      x.kind === "approve" &&
      clear(x) &&
      /\bapproved\b|\bapprove\b|final hai|मंजूर|स्वीकृत/i.test(x.quote),
  );
  const uncertainPositive = relevant.some(
    (x) =>
      (x.kind === "approve" && !approvals.includes(x)) ||
      (x.kind === "allow" && !clear(x)),
  );
  const revoked = relevant.some((x) => x.kind === "revoke");
  function status(scope: Atom["scope"]): Result["approvalStatus"] {
    const applies = (x: Atom) =>
      scope === "overall" ||
      x.scope === scope ||
      (x.scope === "overall" && scope === "creative");
    const edits = actions.some(applies);
    if (revoked || blocked || uncertainPositive)
      return edits ? "changes_requested" : "unclear";
    if (
      approvals.some((x) =>
        scope === "overall"
          ? x.scope === "overall" ||
            (x.scope === "creative" &&
              !relevant.some((y) => y.scope === "caption"))
          : scope === x.scope ||
            (scope === "creative" && x.scope === "overall"),
      )
    )
      return edits ? "conditional_approval" : "approved";
    return edits ? "changes_requested" : "no_approval_given";
  }
  const hold = relevant.some(
    (x) =>
      x.kind === "block" ||
      /don't (post|publish)|do not (post|publish)|(?:post|publish) mat|(?:पोस्ट|प्रकाशित) मत|मत डाल/i.test(
        x.quote,
      ),
  );
  const allow = relevant.some(
    (x) =>
      x.kind === "allow" &&
      clear(x) &&
      /\b(post|publish|upload|schedule)\b|पोस्ट/i.test(x.quote),
  );
  const publishing: Result["publishingPermission"] = hold
    ? "explicitly_blocked"
    : allow
      ? blocked || uncertainPositive || actions.length || revoked
        ? "unclear"
        : "explicitly_allowed"
      : "not_stated";
  return {
    overall: status("overall"),
    creative: status("creative"),
    caption: status("caption"),
    publishing,
    review: blocked || uncertainPositive || revoked || publishing === "unclear",
    mixed,
  };
}
export function derive(a: Analysis, history: Review[]) {
  const byId = (id: string) => a.atoms.find((x) => x.id === id)!;
  const work: Work[] = [],
    questions: string[] = [],
    corrections: string[] = [];
  function add(x: Atom, manual = false) {
    if (!["edit", "keep"].includes(x.kind) || work.some((t) => t.id === x.id))
      return;
    work.push({
      id: x.id,
      text:
        ([x.asset, x.version]
          .filter((v) => !["current", "unknown"].includes(v))
          .join(" · ")
          ? "[" +
            [x.asset, x.version]
              .filter((v) => !["current", "unknown"].includes(v))
              .join(" · ") +
            "] "
          : "") + x.instruction,
      sources: [x, ...x.duplicates.map(byId)],
      manual,
      keep: x.kind === "keep",
    });
  }
  for (const x of a.atoms) {
    if (x.status === "active") add(x);
    if (x.status === "ambiguous") questions.push(x.instruction);
  }
  const rejected = new Set<string>();
  const choices = a.conflicts.map((c) => {
    const r = history.filter((x) => x.id === c.id).at(-1);
    if (c.status === "resolved") return undefined;
    if (
      !r ||
      r.choice === "Clarify" ||
      r.choice === "Custom" ||
      r.choice === "Ignore"
    ) {
      rejected.add(c.earlier);
      rejected.add(c.later);
    }
    if (r?.choice === "Earlier") rejected.add(c.later);
    if (r?.choice === "Later") rejected.add(c.earlier);
    return r;
  });
  a.conflicts.forEach((c, i) => {
    const x = byId(c.earlier),
      y = byId(c.later),
      r = choices[i];
    if (c.status === "resolved") {
      corrections.push(x.instruction + " → " + c.resolution);
      return;
    }
    if (!r || r.choice === "Clarify") {
      questions.push(c.resolution);
      return;
    }
    if (r.choice === "Custom")
      work.push({
        id: c.id,
        text: r.reason,
        sources: [x, y],
        manual: true,
        keep: false,
      });
    for (const item of [x, y]) if (!rejected.has(item.id)) add(item, true);
    corrections.push(
      "Human review · " +
        r.choice +
        " — " +
        (r.reason || c.type.replaceAll("_", " ")),
    );
  });
  const decision = decisions(a);
  if (a.partial) questions.push("Could you confirm the missing feedback?");
  if (!a.confirmed)
    questions.push("Could you confirm the order of the voice notes?");
  if (decision.mixed)
    questions.push("Which creative and version should we use?");
  return { decision, work, questions: [...new Set(questions)], corrections };
}
export function composeReply(
  work: Work[],
  questions: string[],
  hold: boolean,
  partial: boolean,
) {
  return [
    "Thanks for the feedback!",
    partial ? "We’re still checking the remaining notes." : "",
    work.length
      ? "Here’s our understanding: " +
        [...work]
          .sort((a, b) => Number(a.keep) - Number(b.keep))
          .map((t) => t.text)
          .join(" ")
      : "",
    hold ? "We’ll hold off on posting." : "",
    ...questions,
  ]
    .filter(Boolean)
    .join(" ");
}
