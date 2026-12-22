export function rmsDb(samples: Float32Array) {
  if (!samples.length) return null;
  let sum = 0;
  for (const v of samples) sum += v * v;
  return sum > 0 && Number.isFinite(sum)
    ? 10 * Math.log10(sum / samples.length)
    : null;
}
export async function audioLevel(url: string) {
  const ctx = new AudioContext({ sampleRate: 16000 });
  try {
    const data = await (await fetch(url)).blob();
    if (data.size > 25000000) throw Error();
    const sample = await ctx.decodeAudioData(await data.arrayBuffer());
    const db = rmsDb(sample.getChannelData(0));
    return db === null ? "silent" : db.toFixed(1) + " dBFS";
  } finally {
    void ctx.close();
  }
}
