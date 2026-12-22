// Shared build configuration. Rebuild both client and server after changing.
// Two minutes of mono 16 kHz PCM fits in a Vercel Function response.
const hosted = process.env.NEXT_PUBLIC_VERCEL_LIMITS === "1";
export const limits = {
  notes: 10,
  seconds: hosted ? 120 : 300,
  totalSeconds: 1200,
  bytes: hosted ? 4_000_000 : 10_000_000,
  totalBytes: hosted ? 40_000_000 : 100_000_000,
  workers: 2,
  chunk: 8000,
  context: 60000,
};
export function checkTotals(items: { bytes: number; seconds: number }[]) {
  if (items.length > limits.notes)
    return "Maximum " + limits.notes + " recordings per brief.";
  if (items.reduce((a, b) => a + b.bytes, 0) > limits.totalBytes)
    return "Combined size exceeds " + limits.totalBytes / 1e6 + " MB.";
  if (items.reduce((a, b) => a + b.seconds, 0) > limits.totalSeconds)
    return "Combined audio exceeds " + limits.totalSeconds / 60 + " minutes.";
}
