import { Failure } from "./audio";
export async function body(req: Request, max: number) {
  const reader = req.body?.getReader(),
    chunks: Buffer[] = [];
  let size = 0;
  if (!reader) throw new Failure("Empty request.");
  let expired = false;
  const timer = setTimeout(() => {
    expired = true;
    void reader.cancel();
  }, 30000);
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (expired) throw new Failure("Upload timed out.", 408);
      if (done) break;
      size += value.length;
      if (size > max) {
        void reader.cancel();
        throw new Failure("Request too large.", 413);
      }
      chunks.push(Buffer.from(value));
    }
    return Buffer.concat(chunks);
  } finally {
    clearTimeout(timer);
  }
}
