import { z } from "zod";
const line = z.string().trim().min(1).max(1200);
export const speech = z.strictObject({
  language: z.string().min(1).max(60),
  segments: z
    .array(
      z.strictObject({
        text: line,
        startMs: z.int().nullable(),
        endMs: z.int().nullable(),
      }),
    )
    .max(160),
});
export type Segment = z.infer<typeof speech>["segments"][number] & {
  id: string;
};
export type Transcript = {
  language: string;
  durationSeconds: number;
  segments: Segment[];
};
const evidence = z
  .array(z.strictObject({ segmentId: z.string().max(24), quote: line }))
  .max(8);
export const task = z.strictObject({
  instruction: line,
  category: z.enum([
    "branding",
    "text",
    "caption",
    "audio",
    "colour",
    "typography",
    "animation",
    "timing",
    "layout",
    "visual",
    "other",
  ]),
  evidence,
});
export const schema = z.strictObject({
  summary: line,
  approvalStatus: z.enum([
    "approved",
    "changes_requested",
    "conditional_approval",
    "unclear",
    "no_approval_given",
  ]),
  approvalEvidence: evidence,
  publishingPermission: z.enum([
    "explicitly_allowed",
    "explicitly_blocked",
    "not_stated",
    "unclear",
  ]),
  publishingEvidence: evidence,
  tasks: z.array(task).max(40),
  corrections: z.array(z.strictObject({ description: line, evidence })).max(20),
  clarifications: z.array(z.strictObject({ question: line, evidence })).max(20),
  suggestedReply: line,
});
export type Result = z.infer<typeof schema>;
export type Brief = Omit<Result, "tasks"> & {
  review: string[];
  tasks: (Result["tasks"][number] & { id: string })[];
};
export const request = z.strictObject({
  segments: z
    .array(
      z.strictObject({ id: z.string().regex(/^seg_\d{1,3}$/), text: line }),
    )
    .min(1)
    .max(160),
  replyFor: z.array(line).max(40).optional(),
});
export type Input = z.infer<typeof request>;
