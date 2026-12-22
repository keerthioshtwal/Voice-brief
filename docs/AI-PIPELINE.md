# Speech and reasoning

Transcript views v1 and evidence lookup v1 use the existing provider. The first validates line indices, coverage and newly introduced numeric tokens. The second accepts only indices into the supplied excerpts. These controls do not establish entailment. Voice language hints come from an allowlist. Schedule parsing, calendar updates, review records, local voice synthesis and pixel comparison are independent of Gemini.

Manual feedback uses a zero-byte, zero-duration note without a recording receipt. Real media claims still need preview receipts. Pasted text is untrusted. Imported documents and text cannot act on the user's behalf. The application never submits an external calendar event or sends a reply.
MediaRecorder supplies browser-native audio. The queue in components/useConversation.ts uploads raw bytes for preview, then resends originals on explicit transcription. lib/audio.ts bounds bytes and duration, checks container signatures, restricts FFmpeg protocols and codecs and selects the first stream. Seekable M4A uses a temporary descriptor. The mono 16 kHz WAV is speech quality. The user may save this derivative. It loses the original codec and stereo channels.

lib/provider.ts submits inline WAV and system instructions through [Gemini structured output](https://ai.google.dev/gemini-api/docs/structured-output). Invalid segment bounds discard all timings. Timestamps remain approximate. Original text survives edits. Changes to the source order, text or speaker invalidate the interpretation.

lib/context/pipeline.ts splits whole segments at 8,000 characters, passes a compact dictionary forward and reconciles all atoms within a 60,000-character serialized input limit. Oversized contexts fail visibly. The SDK returns JSON and Zod validates shape. One repair is permitted for invalid extraction or links. Network errors surface without an application retry. Failures leave the saved version intact.

lib/context/reason.ts binds contiguous quotes to ordered segments, checks numerical tokens and rejects cross-scope substitution. Explicit corrections with compatible speaker, version and chronology can supersede earlier work. Unclear conflicts remain visible. lib/context/brief.ts derives creative, caption and overall status separately from publishing restrictions. A local reply reflects the current tasks. Human decisions modify work and never confer posting rights. Read [the scenario guide](../CONTEXT.md) for examples.

Prompt injection defenses combine untrusted-input instructions with selected English, Hindi and Hinglish patterns. These are incomplete. Even exact source quotes can be selective, mistranscribed or misinterpreted. Listen to the audio and confirm authority before action.
