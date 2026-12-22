import { bind, reconcile } from "./reason";
import type { Snapshot, Statement, Atom } from "./model";

// Only accept a complete list of independent editing requests. Never extract
// isolated keywords out of denials, corrections, questions or approvals.
const patterns: [RegExp, string, Statement["category"]][] = [
  [
    /^(?:reduce|increase|decrease|shrink|enlarge) (?:the )?(?:size of (?:the )?)?logo(?: size)?$/i,
    "logo_size",
    "branding",
  ],
  [/^make (?:the )?logo (?:smaller|larger|bigger)$/i, "logo_size", "branding"],
  [
    /^make (?:the )?colou?rs? (?:brighter|darker|warmer|cooler|more vibrant)$/i,
    "colour",
    "colour",
  ],
  [
    /^(?:brighten|darken) (?:the )?(?:colou?rs?|video|reel|image)$/i,
    "colour",
    "colour",
  ],
  [
    /^(?:add|insert|remove) (?:a |the )?(?:smooth |fade )?transition(?: (?:in|at) the (?:middle|start|end))?$/i,
    "transition",
    "animation",
  ],
  [
    /^(?:lower|raise|increase|reduce|decrease) (?:the )?(?:background )?(?:music|audio)(?: volume)?$/i,
    "music_volume",
    "audio",
  ],
  [/^(?:add|remove) (?:the )?(?:captions|subtitles)$/i, "captions", "caption"],
  [
    /^make (?:the )?(?:font|text) (?:smaller|larger|bigger|bold)$/i,
    "text_size",
    "typography",
  ],
];
export function directEdits(snapshot: Snapshot) {
  if (snapshot.partial || snapshot.notes.length !== 1) return;
  const n = snapshot.notes[0],
    seen = new Set<string>(),
    atoms: Atom[] = [];
  for (const segment of n.segments) {
    const text = segment.text
      .trim()
      .replace(
        /^(?:(?:to|for|in) (?:the |this )?(?:given )?(?:reel|real|video),?\s+)?(?:i (?:want|need) you to\s+)?/i,
        "",
      )
      .replace(/[.!]$/, "");
    for (const piece of text.split(
      /(?:[,;.]\s*(?:and\s+)?|\s+and\s+|\s+(?=(?:make|add|remove|insert|reduce|increase|lower|raise|brighten|darken)\s))/i,
    )) {
      const quote = piece.trim().replace(/^please\s+/i, "");
      const found = patterns.find(([pattern]) => pattern.test(quote));
      if (!found || seen.has(found[1])) return;
      const [, subject, category] = found;
      seen.add(subject);
      atoms.push(
        bind(
          n,
          {
            segmentId: segment.id,
            quote,
            subject,
            category,
            kind: "edit",
            action: quote.toLowerCase(),
            instruction: quote[0].toUpperCase() + quote.slice(1) + ".",
            scope: category === "caption" ? "caption" : "creative",
            version: "current",
            asset: "current",
            explicitCorrection: false,
          },
          1,
          atoms.length,
        ),
      );
    }
  }
  if (!atoms.length) return;
  const analysis = reconcile(snapshot, atoms, [], "local-rules");
  analysis.prompt = "direct-edits-v1";
  return analysis;
}
export function selectedEdits(snapshot: Snapshot, selected: string[]) {
  const atoms: Atom[] = [];
  for (const [index, n] of snapshot.notes.entries())
    for (const s of n.segments) {
      if (!selected.includes(n.id + ":" + s.id)) continue;
      atoms.push(
        bind(
          n,
          {
            segmentId: s.id,
            quote: s.text,
            subject: "manual_" + atoms.length,
            category: "other",
            kind: "edit",
            action: "review",
            instruction: s.text,
            scope: "creative",
            version: "current",
            asset: "current",
            explicitCorrection: false,
          },
          index + 1,
          atoms.length,
        ),
      );
    }
  if (!atoms.length) throw Error("Select at least one instruction.");
  const result = reconcile(snapshot, atoms, [], "manual");
  result.prompt = "selected-lines-v1";
  result.alerts.push(
    "Manually selected lines. Check conflicts, approvals and publishing restrictions before sharing.",
  );
  return result;
}
