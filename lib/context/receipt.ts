import { createHmac, randomBytes } from "node:crypto";
import type { Snapshot } from "./model";
import { Failure } from "../audio";
const secret = process.env.RECEIPT_SECRET || randomBytes(32);
export function receipt(bytes: number, seconds: number) {
  return createHmac("sha256", secret)
    .update(JSON.stringify([bytes, seconds]))
    .digest("hex");
}
export function validateMedia(s: Snapshot) {
  for (const n of s.notes) {
    if (!n.receipt && n.seconds === 0 && (!n.segments.length || n.bytes === 0))
      continue;
    if (!n.bytes || !n.seconds || n.receipt !== receipt(n.bytes, n.seconds))
      throw new Failure(
        "Preview expired or recording metadata changed. Revalidate the audio.",
      );
  }
}
