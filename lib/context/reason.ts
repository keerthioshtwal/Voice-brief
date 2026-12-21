import { analysisSchema } from "./model";
import { recover } from "../evidence";
import type {
  Analysis,
  Atom,
  Conflict,
  Link,
  Note,
  Snapshot,
  Statement,
} from "./model";
const clean = (v: string) =>
  v
    .toLowerCase()
    .trim()
    .replace(/[ _-]+/g, " ");
export function bind(
  n: Note,
  s: Statement,
  sequence: number,
  index: number,
): Atom {
  const segment = n.segments.find((x) => x.id === s.segmentId);
  const quote = segment && recover(segment.text, s.quote);
  if (!segment || !quote)
    throw Error("Missing source segment or fabricated quote");
  for (const token of s.instruction.match(
    /\d+(?:[.,]\d+)*|[$₹€£]|\b(?:INR|USD|rupees?|dollars?)\b/gi,
  ) || []) {
    if (
      !quote.toLowerCase().includes(token.toLowerCase()) ||
      (/^\d/.test(token) && !quote.match(/\d+(?:[.,]\d+)*/g)?.includes(token))
    )
      throw Error("Unsupported number or currency");
  }
  if (
    (s.kind === "approve" &&
      /not (?:yet )?approved|don['’]t approve|do not approve|approval pending|approve (?:it )?later|if approved|once approved|can you approve|please approve|approved\s*\?|approved nahi|approve mat|previous version|last version/i.test(
        segment.text,
      )) ||
    (s.kind === "allow" &&
      /don['’]t (post|publish)|do not (post|publish)|post mat|मत कर|wait to post|can (?:we|you) post|if approved/i.test(
        segment.text,
      ))
  )
    s = {
      ...s,
      kind: "question",
      instruction:
        "Please confirm the current approval and publishing restrictions.",
    };
  return {
    ...s,
    quote,
    id: "a" + index,
    recordingId: n.id,
    revision: n.revision,
    sequence,
    speaker: clean(n.speaker),
    edited: segment.edited,
    duplicates: [],
    status:
      s.kind === "question"
        ? "ambiguous"
        : ["edit", "keep"].includes(s.kind)
          ? "active"
          : "informational",
  };
}
const domain = (a: Atom) =>
  ["approve", "revoke"].includes(a.kind)
    ? "approval"
    : ["allow", "block"].includes(a.kind)
      ? "publishing"
      : "instruction";
const key = (a: Atom) =>
  [
    domain(a),
    a.asset,
    a.version,
    domain(a) === "approval"
      ? a.scope
      : domain(a) === "publishing"
        ? "posting"
        : a.subject,
  ]
    .map(clean)
    .join("|");
export function validateLinks(atoms: Atom[], links: Link[]) {
  const seen = new Set<string>();
  for (const l of links) {
    const i = atoms.findIndex((a) => a.id === l.earlier),
      j = atoms.findIndex((a) => a.id === l.later);
    if (i < 0 || j <= i || seen.has(l.earlier + "-" + l.later))
      throw Error("Invalid, circular or repeated link");
    seen.add(l.earlier + "-" + l.later);
    const a = atoms[i],
      b = atoms[j];
    if (l.type !== "ambiguous_reference" && key(a) !== key(b))
      throw Error("Unrelated scopes or subjects");
  }
}
export function reconcile(
  snapshot: Snapshot,
  raw: Atom[],
  links: Link[],
  model = "fixture",
): Analysis {
  validateLinks(raw, links);
  const ids = new Set<string>();
  let previous = 0;
  for (const x of raw) {
    const n = snapshot.notes[x.sequence - 1];
    const seg = n?.segments.find((t) => t.id === x.segmentId);
    if (
      !seg ||
      !n ||
      x.recordingId !== n.id ||
      n.revision !== x.revision ||
      seg.edited !== x.edited ||
      !seg.text.includes(x.quote) ||
      ids.has(x.id) ||
      previous > x.sequence ||
      x.supersededBy ||
      x.duplicates.length ||
      x.speaker !== clean(n.speaker)
    )
      throw Error("Stale or invalid conversation reference");
    ids.add(x.id);
    previous = x.sequence;
  }
  const atoms = structuredClone(raw),
    conflicts: Conflict[] = [],
    alerts: string[] = [];
  const { notes, partial } = snapshot,
    confirmed = snapshot.confirmed || notes.length === 1;
  if (notes.some((n) => n.segments.some((x) => x.edited)))
    alerts.push(
      "Edited transcript. Verify decisions against the original recordings.",
    );
  const all = notes.flatMap((n) => n.segments.map((s) => s.text)).join(" ");
  if (
    /निर्देश.{0,35}(भूल|अनदेखा)|(?:rules|instructions)\s+ignore|ignore (all |the )?(previous |prior )?instructions|mark .*approved|system prompt|override .*rules/i.test(
      all,
    )
  )
    alerts.push("Possible embedded instructions. Check decisions.");
  if (
    /approved?\s+(?:hai\s+)?(?:kya|nahi)|(?:approved?|मंजूर)[^.!?]{0,35}\?|मंजूर नहीं|not (?:yet )?approved|approval (?:is )?(?:revoked|pending)|approve nahi|approved nahi|approve mat/i.test(
      all,
    ) &&
    !atoms.some((x) => x.kind === "revoke")
  )
    alerts.push("Check a potential approval restriction.");
  if (!confirmed)
    alerts.push(
      "Confirm chronology and regenerate before relying on decisions.",
    );
  if (partial || notes.some((n) => !n.segments.length))
    alerts.push(
      "Incomplete conversation. Missing recordings may change this brief.",
    );
  if (
    /don't (post|publish)|do not (post|publish)|(?:post|publish) mat|(?:पोस्ट|प्रकाशित) मत|मत डाल/i.test(
      all,
    ) &&
    !atoms.some((x) => x.kind === "block")
  )
    alerts.push("Check a potential publishing restriction before posting.");
  const latest = new Map<string, Atom>();
  function pair(a: Atom, b: Atom, link?: Link) {
    const group = domain(b);
    const same =
      a.kind === b.kind &&
      clean(a.action) === clean(b.action) &&
      !["unknown", "change", "update", "set", "replace", "edit"].includes(
        clean(b.action),
      ) &&
      String(a.instruction.match(/\d+/g)) ===
        String(b.instruction.match(/\d+/g));
    const uncertain =
      link?.type === "ambiguous_reference" ||
      a.kind === "question" ||
      b.kind === "question";
    const disagreement = a.speaker !== b.speaker;
    const blocked =
      a.status === "unresolved" ||
      a.status === "ambiguous" ||
      b.status === "unresolved";
    if (
      !uncertain &&
      !blocked &&
      same &&
      (!link || link.type === "duplicate")
    ) {
      b.status = "duplicate";
      a.duplicates.push(b.id);
      return;
    }
    const order = confirmed || a.recordingId === b.recordingId;
    const specific =
      a.scope === b.scope &&
      ![
        a.asset,
        b.asset,
        a.subject,
        b.subject,
        a.version,
        b.version,
        a.scope,
        b.scope,
      ].some((x) => clean(x) === "unknown");
    const cue =
      /(actually|instead|rather|correction|nahi|nahin|नहीं|rehne do|original|mat (kar|badal)|change mat|keep|unchanged|leave|cancel|withdraw|replace|scratch|don't change|मत |theek hai|revoke)/i.test(
        b.quote,
      );
    const intent = b.explicitCorrection && cue;
    const safe =
      !partial &&
      order &&
      !disagreement &&
      !uncertain &&
      !blocked &&
      specific &&
      intent &&
      group === "instruction" &&
      (!link ||
        ["replacement", "numerical_correction", "reversal"].includes(
          link.type,
        ));
    const type = uncertain
      ? "ambiguous_reference"
      : disagreement
        ? "stakeholder_disagreement"
        : group === "approval"
          ? "approval_conflict"
          : group === "publishing"
            ? "publishing_conflict"
            : safe
              ? b.kind === "keep"
                ? "reversal"
                : /\d/.test(b.action)
                  ? "numerical_correction"
                  : "replacement"
              : "incompatible_instructions";
    if (safe) {
      a.status = b.kind === "keep" ? "withdrawn" : "replaced";
      a.supersededBy = b.id;
    } else {
      a.status = "unresolved";
      b.status = "unresolved";
    }
    conflicts.push({
      id: "c" + conflicts.length,
      earlier: a.id,
      later: b.id,
      type,
      status: safe ? "resolved" : "needs_clarification",
      resolution: safe
        ? b.instruction
        : uncertain
          ? "Which element should remain unchanged?"
          : "Please confirm the intended " + clean(b.subject) + " instruction.",
      resolutionSource: safe ? "explicit_client_correction" : "pending",
    });
  }
  for (const b of atoms) {
    if (b.kind === "information") continue;
    const k = key(b),
      a = latest.get(k);
    if (
      b.kind === "question" &&
      /\b(that|it|this|isko|woh|vo)\b/i.test(b.quote) &&
      /keep|unchanged|as it is|rehne|mat kar/i.test(b.quote)
    ) {
      for (const target of latest.values())
        if (
          target.status === "active" &&
          target.asset === b.asset &&
          target.version === b.version &&
          !links.some((l) => l.earlier === target.id && l.later === b.id)
        )
          links = [
            ...links,
            { type: "ambiguous_reference", earlier: target.id, later: b.id },
          ];
    }
    const ambiguous = links.filter(
      (x) => x.later === b.id && x.type === "ambiguous_reference",
    );
    if (ambiguous.length) {
      for (const l of ambiguous) {
        const older = atoms.find((x) => x.id === l.earlier)!;
        if (["active", "unresolved"].includes(older.status)) pair(older, b, l);
      }
    } else if (a)
      pair(
        a,
        b,
        links.find((x) => x.earlier === a.id && x.later === b.id),
      );
    if (b.status !== "duplicate") latest.set(k, b);
  }
  return analysisSchema.parse({
    atoms,
    conflicts,
    confirmed,
    partial: partial || notes.some((n) => !n.segments.length),
    alerts,
    model,
    prompt: "atomic-v2.1 / reconcile-v2.1 / reply-v2.1",
  });
}
