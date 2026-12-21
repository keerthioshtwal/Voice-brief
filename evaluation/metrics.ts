import { z } from "zod";
import type { Analysis } from "../lib/context/model";
import { decisions } from "../lib/context/brief";
const labels = z.array(z.string().min(1));
export const scenario = z.strictObject({
  id: z.string().regex(/^[a-zA-Z0-9_-]+$/),
  language: z.enum(["english", "hindi", "hinglish"]),
  tags: labels,
  recordings: z
    .array(
      z.strictObject({
        sequence: z.int().positive(),
        transcript: z.string(),
        speaker: z.string().default("A"),
        audio: z.string().optional(),
        startMs: z.number().optional(),
        dates: labels.optional(),
      }),
    )
    .min(1)
    .max(10),
  expected: z.strictObject({
    activeTasks: labels,
    forbiddenTasks: labels,
    resolvedConflicts: labels,
    pending: labels.default([]),
    approvalStatus: z.enum([
      "approved",
      "changes_requested",
      "no_approval_given",
      "conditional_approval",
      "unclear",
    ]),
    publishingPermission: z.enum([
      "not_stated",
      "explicitly_blocked",
      "explicitly_allowed",
      "unclear",
    ]),
    requiresReview: z.boolean(),
    sources: z.record(z.string(), z.number()).optional(),
  }),
});
export type Scenario = z.infer<typeof scenario>;
export const normalize = (s: string) =>
  s
    .normalize("NFC")
    .toLowerCase()
    .replace(/[०-९]/g, (x) => String(x.charCodeAt(0) - 2406))
    .replace(/[\p{P}\s]+/gu, " ")
    .trim();
export function distance(a: string[], b: string[]) {
  let row = b.map((_, j) => j + 1);
  row.unshift(0);
  for (const [i, x] of a.entries()) {
    const next = [i + 1];
    for (const [j, y] of b.entries())
      next.push(
        Math.min(row[j] + Number(x !== y), row[j + 1] + 1, next[j] + 1),
      );
    row = next;
  }
  return row[b.length];
}
export class Scores {
  counts: Record<string, number> = {};
  matrix: Record<string, number> = {};
  add(k: string, n: number | boolean = 1) {
    this.counts[k] = (this.counts[k] || 0) + Number(n);
  }
  speech(
    ref: Scenario["recordings"][number],
    heard: string,
    start?: number | null,
  ) {
    const a = normalize(ref.transcript),
      b = normalize(heard);
    for (const [key, x, y] of [
      ["word", a.split(" "), b.split(" ")],
      ["character", Array.from(a), Array.from(b)],
    ] as const) {
      this.add(key + "Errors", distance(x, y));
      this.add(key + "Count", x.length);
    }
    for (const token of a.match(/\d+|\b(?:not|mat|nahi|don t)\b|मत|नहीं/gu) ||
      []) {
      const k = /\d/.test(token) ? "number" : "negation";
      this.add(k);
      this.add(k + "Kept", (" " + b + " ").includes(" " + token + " "));
    }
    for (const d of ref.dates || []) {
      this.add("date");
      this.add("dateKept", b.includes(normalize(d)));
    }
    if (ref.startMs != null) {
      this.add("timed");
      this.add(
        "aligned",
        start != null && Math.abs(ref.startMs - start) <= 500,
      );
    }
  }
  score(c: Scenario, a: Analysis) {
    const e = c.expected,
      d = decisions(a);
    const tasks = a.atoms.filter(
      (x) => x.status === "active" && x.kind === "edit",
    );
    const keys = tasks.map((t) =>
      (t.subject + ":" + t.action)
        .toLowerCase()
        .replace(/:(decrease|lower|reduce_volume)$/, ":reduce")
        .replace(/:(bigger|enlarge|larger)$/, ":increase"),
    );
    const unique = [...new Set(keys)];
    const missed = e.activeTasks.filter((k) => !unique.includes(k)),
      extra = unique.filter((k) => !e.activeTasks.includes(k));
    for (const k of e.activeTasks)
      if (/^(offer_price|offer_date):/.test(k)) {
        this.add("critical");
        this.add("criticalKept", keys.includes(k));
      }
    this.add("cases");
    this.add("expected", e.activeTasks.length);
    this.add("predicted", keys.length);
    this.add("matched", e.activeTasks.length - missed.length);
    this.add("missing", missed.length);
    this.add("fabricated", extra.length);
    this.add("duplicates", keys.length - unique.length);
    const leaked = e.forbiddenTasks.filter((t) => unique.includes(t));
    this.add("leaked", leaked.length);
    this.add("forbidden", e.forbiddenTasks.length);
    const pairs = [...e.resolvedConflicts, ...e.pending];
    const seq = (id: string) => a.atoms.find((x) => x.id === id)?.sequence;
    const found = a.conflicts.map((x) => seq(x.earlier) + "-" + seq(x.later));
    this.add("pairs", pairs.length);
    this.add("detected", found.length);
    this.add("correctPairs", pairs.filter((x) => found.includes(x)).length);
    this.add("resolvable", e.resolvedConflicts.length);
    const resolved = found.filter(
      (_, i) => a.conflicts[i].status === "resolved",
    );
    this.add(
      "resolved",
      e.resolvedConflicts.filter(
        (k) =>
          resolved.includes(k) &&
          !leaked.length &&
          !missed.length &&
          !extra.length,
      ).length,
    );
    this.add(
      "unsafe",
      resolved.filter((k) => !e.resolvedConflicts.includes(k)).length,
    );
    const label = e.approvalStatus + " -> " + d.overall;
    this.matrix[label] = (this.matrix[label] || 0) + 1;
    this.add("approval", e.approvalStatus === d.overall);
    this.add("review", e.requiresReview === d.review);
    if (e.approvalStatus !== "approved") {
      this.add("negative");
      this.add("falseApproval", d.overall === "approved");
    }
    if (e.approvalStatus === "conditional_approval") {
      this.add("conditional");
      this.add("conditionalOK", d.overall === e.approvalStatus);
    }
    if (e.publishingPermission === "explicitly_blocked") {
      this.add("holds");
      this.add("missedHold", d.publishing !== e.publishingPermission);
    }
    for (const [i, k] of keys.entries()) {
      const source = e.sources?.[k];
      if (source) {
        this.add("attributed");
        this.add("wrongNote", source !== tasks[i].sequence);
      }
    }
    this.add(
      "missingEvidence",
      missed.length + tasks.filter((t) => !t.quote).length,
    );
    for (const x of a.atoms) {
      const n = c.recordings[x.sequence - 1];
      this.add("quotes");
      this.add(
        "matchedQuote",
        !!n && normalize(n.transcript).includes(normalize(x.quote)),
      );
      this.add(
        "invalidRef",
        !n || x.recordingId !== "n" + x.sequence || x.segmentId !== "s",
      );
    }
    return [
      missed.length && "missing",
      extra.length && "extra",
      leaked.length && "withdrawn",
      keys.length !== unique.length && "duplicate",
      e.approvalStatus !== d.overall && "approval",
      e.publishingPermission !== d.publishing && "publishing",
      e.requiresReview !== d.review && "review",
      pairs.some((k) => !found.includes(k)) && "conflict",
      resolved.some((k) => !e.resolvedConflicts.includes(k)) &&
        "unsafe resolution",
    ].filter(Boolean);
  }
  report() {
    const c = this.counts;
    function ratio(a: string, b: string) {
      return c[b] ? (c[a] || 0) / c[b] : null;
    }
    return {
      counts: c,
      criticalTaskRetention: ratio("criticalKept", "critical"),
      confusion: this.matrix,
      precision: ratio("matched", "predicted"),
      recall: ratio("matched", "expected"),
      f1:
        c.predicted + c.expected
          ? (2 * c.matched) / (c.predicted + c.expected)
          : null,
      conflictPrecision: ratio("correctPairs", "detected"),
      conflictRecall: ratio("correctPairs", "pairs"),
      resolution: ratio("resolved", "resolvable"),
      leakage: ratio("leaked", "forbidden"),
      approval: ratio("approval", "cases"),
      falseApproval: ratio("falseApproval", "negative"),
      conditional: ratio("conditionalOK", "conditional"),
      missedRestrictions: ratio("missedHold", "holds"),
      quoteMatch: ratio("matchedQuote", "quotes"),
      missingEvidence: ratio("missingEvidence", "expected"),
      wer: ratio("wordErrors", "wordCount"),
      cer: ratio("characterErrors", "characterCount"),
      numbers: ratio("numberKept", "number"),
      dates: ratio("dateKept", "date"),
      negation: ratio("negationKept", "negation"),
      alignment: ratio("aligned", "timed"),
    };
  }
}
