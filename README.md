# VoiceBrief AI · Phase 2

**From voice notes to clear instructions.** An agency account manager can turn up to ten English, Hindi or Hinglish client recordings into a reviewed transcript, numbered editor checklist, questions and a WhatsApp-ready reply. The editor can inspect each source, see withdrawn requests separately, change the checklist and copy the handoff. Nothing is sent to clients automatically.

![Multi-note revision brief with a withdrawn music change](screenshots/context-1440.png)

[Mobile timeline](screenshots/context-390.png) · [Stakeholder review](screenshots/review.png) · [Reasoning and architecture](CONTEXT.md)

[Dark mode handoff](screenshots/result-1440.png) · [Mobile upload](screenshots/home-390.png) · [Mobile handoff](screenshots/result-390.png)

## Run locally

Use Node 22, npm, macOS or Linux. Local validation used Node 20.20.2 on macOS. The npm install downloads a platform FFmpeg binary. Network access to npm and GitHub releases may be required.

```sh
cd voicebrief-ai
npm ci
cp .env.example .env.local
npm run dev
```

Open [localhost:3000](http://localhost:3000). Choose **Try sample** and a scenario, then **Generate brief**. Five multi-note conversations use precomputed statements with the same reconciliation rules as live mode. Three single-note examples use precomputed briefs. They have no audio or fabricated timestamps. Sample reply regeneration uses the current checklist and a local template. Restore original wording after experimenting with sample edits. Only live mode can interpret a changed transcript.

For live processing, obtain an authorized key from [Google AI Studio](https://aistudio.google.com/apikey), set GEMINI_API_KEY in .env.local and restart. GEMINI_MODEL defaults to [gemini-3.6-flash](https://ai.google.dev/gemini-api/docs/models/gemini-3.6-flash), a stable model with audio input and structured output. Change it only to a model with both capabilities available to your account. FFMPEG_PATH optionally selects a trusted, patched FFmpeg 6+ executable with fd protocol support. Keep keys server-side. Never put them in a public variable, Docker build argument or commit.

## Process a note

1. Save a WhatsApp voice message as an OGG or OPUS file. Upload or drop it. Alternatively use **Record voice note** on localhost or HTTPS, allow microphone access, stop and review the capture.
2. Check playback, seek in the waveform and adjust speed. Supported containers include MP3, PCM WAV, M4A (AAC/ALAC), Ogg (Opus/Vorbis) and WebM audio. Opus must be in a supported container. Each file can contain up to 10,000,000 bytes and 300 seconds. Each brief allows 10 recordings, 100 MB total and 20 minutes of decoded audio. Configure these limits in lib/limits.ts and rebuild. Unusual codecs, damaged containers and encrypted recordings can fail.
3. Use **Add recording**, drop multiple files or record again to add notes. Open a note’s three-dot menu to change its name, speaker or message time. Enter distinct speaker labels for stakeholders. Drag a note by its number or use the arrows. File dates never establish message order. Confirm the chronology when ready.
4. Click **Transcribe all pending** or **Transcribe audio** only with permission to share the audio with Google. Review names, prices and negations. Click an approximate timestamp to seek. Edit segments, then select **Done** and **Generate brief**. Edited segments are identified and the machine version remains restorable.
5. Failed notes can be retried on their own. You must explicitly opt into incomplete analysis. Missing feedback blocks approval and permission to post. After changing a transcript, order or speaker, regenerate and review again.
6. Compare quotes with audio before sending anything. Check creative approval and publishing separately. Correct or remove tasks, regenerate the reply if needed and copy the checklist, reply or full brief. A stale reply is omitted from full export. Resolve conflicting instructions in Conflict review. Human choices are logged separately and cannot grant client permission. Use Copy Markdown for Markdown export or Copy full brief for plain text. The original approval evidence continues to describe the client statements after task edits. New brief, replacing audio, selecting a sample or refreshing clears the previous work.

For example, “Everything is approved, bas logo thoda chhota kar do” should yield “1. Reduce the logo size slightly.” Creative approval is conditional. Publishing permission is unstated.

## Architecture and interview notes

The UI uses Next.js App Router, React, strict TypeScript, Geist, Lucide and CSS custom properties. There is no database. React owns session state, and the theme is the only preference stored locally. See components/useConversation.ts for the queue and snapshot lifecycle, components for recorder, player and handoff, and app/api/[action]/route.ts for the Node endpoints.

1. **Capture and preview.** MediaRecorder chooses a supported format. A Web Audio analyser reads microphone levels. POST /api/preview receives raw bytes and runs lib/audio.ts. FFmpeg checks the actual container and decoder, selects the first audio stream and converts to mono 16 kHz signed 16-bit PCM. Dividing the decoded byte count by 32,000 gives seconds independent of file metadata. The server returns WAV. The browser computes peak amplitudes over 100 windows, plays a Blob URL and revokes it on cleanup. Conversion allows playback even without browser Ogg support. This speech preview loses stereo and high frequencies.
2. **Transcribe.** Explicit POST /api/transcribe resends the original and repeats validation. The extra upload avoids retaining a server-side file or issuing storage credentials. The Transcriber interface in lib/provider.ts isolates the speech engine. The official @google/genai SDK sends inline WAV and a system prompt requesting original wording, language and segment times. All Gemini timings are estimates. Missing, overlapping or out-of-bounds timing disables timing for the entire transcript. The client keeps separate original and reviewed arrays and aborts obsolete fetches. Cancellation cannot guarantee a provider already processing the request stops billing.
3. **Extract statements.** The active UI posts the reviewed snapshot to /api/conversation, or /api/generate-brief with the version 2 header for one note. The server checks signed duration and size receipts. Each ordered transcript chunk produces typed statements grounded in its own source. The original Phase 1 JSON contract remains available without the version header.
4. **Compare and validate.** Gemini proposes links between statements. The application checks references and source text, then derives active tasks, do-not-change instructions, disagreements and approval signals in code. A failed schema or evidence check gets one repair attempt. A second failure stops the analysis. See [CONTEXT.md](CONTEXT.md) for the specific checks.
5. **Review and export.** React applies the session’s human decisions without rewriting the model history. The reply is assembled locally from reviewed tasks, questions and publishing holds. This avoids a separate free-form generation step. Human interpretations and transcript matches both require listening back when stakes are high.

## Privacy, security and operations

Uploading or using a capture sends it to this app server for preview. Only explicit live AI actions use Google. See [Gemini API terms](https://ai.google.dev/gemini-api/terms) for processing terms applicable to your account. Obtain client consent and check retention obligations first. No third-party zero-retention guarantee is implied. Clipboard history is controlled by your OS.

The server streams bounded bodies, uses fixed subprocess arguments without a shell, limits input protocols to pipe or fd, and never uses client filenames as paths. M4A metadata can occur at the end of the file. The server opens a private temporary copy and unlinks it before decoding via the seekable descriptor. Other formats use pipes. No intentional audio or transcript logs. Configure your proxy and monitoring to exclude bodies and secrets.

The process allows 45 requests per minute globally, four active requests, a 30-second upload read, 15-second decoder timeout and 55-second provider timeout per attempt. Phase 2 snapshots are limited to 600,000 bytes and legacy JSON to 160,000 bytes. These safeguards are local to each process. Before public use, put the service behind access controls, shared throttling, billing quotas, TLS and container resource limits. Keep the decoder patched and isolated. The custom request header is not authentication.

## Verification

```sh
npm run check
npm run lint
npm test
npm run build
npm run e2e
```

Playwright uses installed Google Chrome, runs the production server on loopback port 3187 and saves responsive captures in screenshots/. The browser microphone device is synthetic. Vitest generates audio with FFmpeg and uses mocked provider outputs. In local verification, type check, lint and production build passed, 88 Vitest tests and 18 Chrome tests passed. Two live tests were skipped. The Phase 1 baseline passed all 36 offline Vitest and nine browser tests before changes. Widths covered 1440, 1280, 768, 390 and 360 px. Tests cover audio format handling, silence, limits, transcript timing, evidence, negative instructions, retry, sample editing, stale results, clipboard, themes, simulated microphone denial and capture, playback and seeking.

tests/evaluation.json contains 15 synthetic rows ordered as transcript, expected tasks, forbidden tasks, expected creative approval and numerical details. These are manual evaluation targets. No model accuracy score has been measured. tests/context.test.ts adds deterministic multi-note cases. tests/conversation-api.test.ts exercises the route and official SDK with mocked network responses. To run optional billable single and multi-note extraction smoke tests with a shell-compatible .env.local, use the following commands.

```sh
set -a
. ./.env.local
set +a
RUN_LIVE=yes npm test
```

**UNVERIFIED** Live AI, real speech recognition in any language, real WhatsApp exports, physical microphone behavior, long recordings on mobile devices, Safari/Firefox, public deployment and production load. The fixtures demonstrate application behavior with supplied responses. They cannot establish model quality. The silence threshold catches near-zero signals. Noise can pass it and very quiet speech can fail. Accent changes, background noise, sarcasm, code switching, names, prices and negation remain challenging. A misheard “mat” can turn a prohibition into a request, and a quote may match that incorrect transcript perfectly. Review the original recording. Model latency, cost, quotas and availability vary.

## Deployment

Use one server process or sticky routing. A restart invalidates existing preview receipts because their signing key lives only in memory. Re-add the files after a restart. For a private Node host run npm ci, npm run build and npm start with secrets injected at runtime. Alternatively build and start the container locally.

```sh
docker build -t voicebrief-ai:phase2 .
docker run --rm --env-file .env.local -p 127.0.0.1:3000:3000 voicebrief-ai:phase2
```

Use a writable private /tmp, a proxy accepting 10 MB uploads and 9.6 MB WAV responses, and timeouts above 150 seconds. Do not expose an unprotected paid inference endpoint.

The supported deployment target is a Node container. [Vercel Functions limits](https://vercel.com/docs/functions/limitations) include a default 4.5 MB request limit, a 4.5 MB non-streamed response limit and a 250 MB uncompressed Node function bundle limit. [Fluid Compute duration](https://vercel.com/docs/functions/configuring-functions/duration) defaults to 300 seconds. Time alone does not solve the media size constraints. A direct default Vercel deployment will not support this contract. To use Vercel for the UI, separately host the Node API and route browser uploads directly there with explicit allowed origins and access controls. That split is not configured here.

## Next week and roadmap

First collect consented, redacted speech pairs with human transcripts, measure Hindi and Hinglish word and number errors, test approximate timing against manually marked speech and compare dedicated transcription providers behind the interface. Add adversarial multilingual approval tests and evaluate false permissions separately. Exercise iOS recording interruptions and real WhatsApp exports. Before later phases, define retention, deletion and access policies and version the evidence contract. Persistence and collaboration remain outside Phase 1.

Phase 1 Docker verification passed on Linux ARM64. The image built from the lockfile, served the workspace with HTTP 200 and returned a 32,044-byte WAV with HTTP 200 from a one-second synthetic Ogg/Opus preview in a network-isolated container.
