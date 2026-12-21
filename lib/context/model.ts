import { z } from "zod";
import { limits, checkTotals } from "../limits";
import { task } from "../schema";
const short = z.string().trim().min(1).max(100);
const line = z.string().trim().min(1).max(1200);
const id = z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/);
const source = z.strictObject({ id, text: line, edited: z.boolean() });
const note = z.strictObject({
  id,
  revision: z.int().nonnegative(),
  speaker: z.string().max(60),
  bytes: z.int().min(0).max(limits.bytes),
  seconds: z.number().min(0).max(limits.seconds),
  receipt: z.string().max(128),
  segments: z.array(source).max(160),
});
export const snapshot = z
  .strictObject({
    confirmed: z.boolean(),
    partial: z.boolean(),
    notes: z.array(note).min(1).max(limits.notes),
  })
  .superRefine(({ notes, partial }, ctx) => {
    const err = checkTotals(notes);
    const unique = (xs: { id: string }[]) =>
      xs.length === new Set(xs.map((x) => x.id)).size;
    if (
      err ||
      !unique(notes) ||
      notes.some((n) => !unique(n.segments)) ||
      !notes.some((n) => n.segments.length) ||
      (!partial && notes.some((n) => !n.segments.length))
    )
      ctx.addIssue({
        code: "custom",
        message: err || "Missing recording or invalid segment IDs.",
      });
  });
export type Snapshot = z.infer<typeof snapshot>;
export type Note = Snapshot["notes"][number];
export const atomic = z.strictObject({
  statements: z
    .array(
      z.strictObject({
        segmentId: id,
        quote: line,
        category: task.shape.category,
        subject: short,
        action: short,
        instruction: line,
        asset: short,
        version: short,
        scope: z.enum(["creative", "caption", "overall", "unknown"]),
        kind: z.enum([
          "edit",
          "keep",
          "approve",
          "revoke",
          "allow",
          "block",
          "question",
          "information",
        ]),
        explicitCorrection: z.boolean(),
      }),
    )
    .max(80),
});
export type Statement = z.infer<typeof atomic>["statements"][number];
export const relations = z.strictObject({
  links: z
    .array(
      z.strictObject({
        earlier: id,
        later: id,
        type: z.enum([
          "duplicate",
          "replacement",
          "reversal",
          "numerical_correction",
          "incompatible_instructions",
          "stakeholder_disagreement",
          "approval_conflict",
          "publishing_conflict",
          "ambiguous_reference",
        ]),
      }),
    )
    .max(200),
});
export type Link = z.infer<typeof relations>["links"][number];
export const lifecycle = z.enum([
  "active",
  "withdrawn",
  "replaced",
  "duplicate",
  "ambiguous",
  "unresolved",
  "informational",
]);
export type Atom = Statement & {
  id: string;
  recordingId: string;
  revision: number;
  sequence: number;
  speaker: string;
  edited: boolean;
  status: z.infer<typeof lifecycle>;
  supersededBy?: string;
  duplicates: string[];
};
export const conflict = z.strictObject({
  id,
  earlier: id,
  later: id,
  type: relations.shape.links.element.shape.type,
  status: z.enum([
    "resolved",
    "unresolved",
    "manually_resolved",
    "needs_clarification",
  ]),
  resolution: line,
  resolutionSource: z.enum(["explicit_client_correction", "human", "pending"]),
});
export type Conflict = z.infer<typeof conflict>;
export type Review = {
  id: string;
  original: string;
  choice: "Earlier" | "Later" | "Both" | "Ignore" | "Custom" | "Clarify";
  reason: string;
  date: string;
};
export type Analysis = {
  atoms: Atom[];
  conflicts: Conflict[];
  partial: boolean;
  confirmed: boolean;
  model: string;
  prompt: string;
  alerts: string[];
};
export const atomSchema = atomic.shape.statements.element.extend({
  id,
  recordingId: id,
  revision: z.int().nonnegative(),
  sequence: z.int().positive(),
  speaker: z.string().max(60),
  edited: z.boolean(),
  status: lifecycle,
  supersededBy: id.optional(),
  duplicates: z.array(id),
});
export const analysisSchema = z.strictObject({
  atoms: z.array(atomSchema),
  conflicts: z.array(conflict),
  partial: z.boolean(),
  confirmed: z.boolean(),
  model: short,
  prompt: short,
  alerts: z.array(line),
});
