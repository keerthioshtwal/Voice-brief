import { GoogleGenAI, Modality } from "@google/genai";
import { z } from "zod";
import { Failure } from "./audio";
import { geminiKey } from "./provider";
import { encodeAudio } from "./opus";

export const voiceRequest = z.strictObject({
  text: z.string().trim().min(1).max(1200),
  language: z.enum(["English", "Hindi"]),
  voice: z.enum(["Kore", "Puck"]),
});
export async function voiceReply(input: unknown, signal: AbortSignal) {
  const parsed = voiceRequest.safeParse(input);
  if (!parsed.success)
    throw new Failure("Choose a voice and enter 1 to 1200 characters.");
  const apiKey = geminiKey();
  if (!apiKey)
    throw new Failure("Audio export needs a Gemini key on the server.", 503);
  const { text, language, voice } = parsed.data;
  const ai = new GoogleGenAI({ apiKey });
  const response = await ai.models
    .generateContent({
      model: process.env.GEMINI_TTS_MODEL || "gemini-3.1-flash-tts-preview",
      contents:
        "Read aloud the following client reply in a clear, friendly " +
        language +
        " voice. Speak only the text after the colon, exactly as written, without translating or adding words:\n" +
        text,
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } },
        },
        abortSignal: AbortSignal.any([signal, AbortSignal.timeout(85000)]),
        httpOptions: { timeout: 85000, retryOptions: { attempts: 1 } },
      },
    })
    .catch((e) => {
      if (e.status === 429)
        throw new Failure("Voice quota reached. Try again later.", 429);
      throw new Failure(
        "Voice generation unavailable. Check your TTS model or retry shortly.",
        503,
      );
    });
  const audio = response.candidates?.[0]?.content?.parts?.find(
    (p) => p.inlineData?.data,
  )?.inlineData;
  if (
    !audio?.data ||
    !/^audio\/(L16|pcm)\b/i.test(audio.mimeType || "") ||
    !/rate=24000\b/i.test(audio.mimeType || "") ||
    audio.data.length > 16000000 ||
    response.candidates?.[0]?.finishReason !== "STOP"
  )
    throw new Failure(
      "Incomplete audio. Shorten the reply and try again.",
      502,
    );
  const pcm = Buffer.from(audio.data, "base64");
  if (!pcm.length || pcm.length % 2)
    throw new Failure("Invalid audio. Please retry.", 502);
  return encodeAudio(pcm, signal, "mp3");
}
