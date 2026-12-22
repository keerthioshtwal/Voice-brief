# VoiceBrief AI

**From voice notes to work done.**

Open the [agency workspace](https://voicebrief-ai.vercel.app/) or follow [local setup](docs/LOCAL-SETUP.md). **Text to voice** previews messages using local voices exposed by your browser. Choose a voice matching your language, adjust the rate and press **Play voice message**. Downloadable Windows speech audio, frame OCR and the Opus export helper require localhost on Windows. For other requirements see the [workspace guide](docs/FEATURES.md) and [known limitations](docs/KNOWN-FAILURES.md).

Open Voice briefs, paste a scheduling message, expand **Find & export transcript** and choose **Plan from note**. Confirm the date, then open Calendar. For a complete offline example use **Try sample**, select Music reversal, generate the example brief and choose **Send to my tasks**. Demo records are separate from the session planner.

Use **Settings → Download planner** to save a passphrase-protected file before closing the session. It contains planner records and linked text only. [Storage](docs/DATABASE.md) · [Voice](docs/TRANSCRIPTION.md) · [Speech](docs/TEXT-TO-VOICE.md) · [Review](docs/VIDEO-VERIFICATION.md) · [Calendar](docs/CALENDAR.md) · [Brand memory](docs/BRAND-MEMORY.md) · [Evidence lookup](docs/RAG-SEARCH.md).

[Open VoiceBrief](https://voicebrief-ai.vercel.app/) · [Local setup](#local-setup) · [Deploy on Vercel](docs/DEPLOYMENT.md) · [Privacy](docs/PRIVACY.md)

VoiceBrief turns English, Hindi and Hinglish voice feedback into a revision checklist, source quotes, open questions and a draft client reply. When a client changes their mind, editors can trace the final instruction back to the conversation.

**Try it without signing in.** Choose **Try sample → Music reversal · Hinglish → Generate brief**. Follow the music request through four messages, then open **Save or export** to preview the handoff.

The public demo includes five conversations and three single-note examples with precomputed transcripts. You can also preview your own audio. Live transcription and AI analysis require a server-side Gemini key. Private cloud saves require Supabase.

For a single note with simple, independent edits such as “Reduce the logo, make the colors brighter and add a transition in the middle”, **Generate brief** builds the checklist in your browser. Other requests use Gemini. If analysis times out, stay on the page and choose **Build a checklist without AI**. Select the relevant transcript lines and review conflicts and publishing restrictions yourself before sharing.

![Hinglish conversation with a withdrawn music instruction](screenshots/context-1440.png)

[Mobile conversation](screenshots/context-390.png) · [Conflict review](screenshots/review.png) · [Mobile upload](screenshots/home-360.png)

## Workflow

1. Drop MP3, WAV, M4A, Ogg/Opus or WebM files, or record using the microphone on HTTPS or localhost. Preview sends audio to the server for decoding. Vercel accepts up to 4 MB and two minutes per note. Local builds allow 10 MB and five minutes. Each brief supports ten notes and twenty minutes total.
2. Identify speakers and confirm chronology. With consent, transcribe via Google Gemini. Correct names, prices and negations before analysis.
3. Generate a brief. Check source quotes, replay available evidence, resolve conflicts and edit tasks. Check creative approval and publishing permission independently. Nothing sends automatically.
4. Copy the checklist or reply. Open **Save or export** on a conversation brief for text, Markdown or a browser PDF preview. Evidence is optional. The original single-note demo cards use the legacy handoff.
5. On a deployment with Supabase configured, visit `/workspace?mode=account`, sign in and create a client and campaign. Save a revision and opt in separately to retain private audio. Compare revisions in History or restore a previous version as a new revision.

## Architecture

Next.js App Router, React, strict TypeScript, Zod, FFmpeg, Gemini, Supabase Auth, PostgreSQL and private Storage. Vitest tests include embedded PostgreSQL. Playwright covers Chrome workflows.

```mermaid
flowchart LR
 Browser -->|preview| Node --> FFmpeg
 Browser -->|explicit analysis| Node --> Gemini
 Browser --> Auth[Supabase Auth]
 Browser -->|user JWT| DB[PostgreSQL with RLS]
 Node -->|verified owner| Storage[Private audio]
 Node -->|usage and media| DB
```

FFmpeg decodes the first audio stream into mono 16 kHz PCM. The speech prompt preserves original language. Extraction requests ordered statements with contiguous quotes. A second prompt links related changes. Application code checks segment references, numeric values, chronology and speaker scope. Explicit corrections can withdraw earlier tasks. A human decision never supplies client consent. Quotes can still support the wrong interpretation. See [pipeline](docs/AI-PIPELINE.md) and [schema](docs/ARCHITECTURE.md).

## Evaluation and failures

The [latest full mock report](evaluation-results/2026-12-21T15-54-20.197Z-mock.json) contains 60 completed synthetic text cases. Scripted extraction and real decision rules matched 31 of 32 predicted tasks against 34 reference tasks. They detected 13 of 15 conflicts, agreed with 50 of 60 approval labels and preserved 10 of 11 critical price/date task keys. The first run had three false approvals. After new guards the same set had zero among 54 non-full approvals. This cannot establish safety on new inputs.

Real model quality, speech accuracy and provider costs remain unmeasured. Held-out evaluation not yet performed. See [methodology](docs/EVALUATION.md) and [failure analysis](docs/FAILURES.md) for unresolved reversals, ambiguity and negation.

## Local setup

Install Node.js 22 or 24 and npm. The FFmpeg dependency downloads a platform binary during installation. To use a compatible local executable, set `FFMPEG_PATH`.

```sh
git clone https://github.com/keerthioshtwal/Voice-brief.git
cd Voice-brief
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). For private features copy .env.example to .env.local, apply the SQL migration to an isolated Supabase project and configure email redirects, public URL, publishable key and server-only secrets. Restart after changes. The hosted processing routes require authentication with Supabase configured. See [deployment](docs/DEPLOYMENT.md).

## Verification

```sh
npm run check
npm run lint
npm test
npm run eval:validate
npm run eval:mock
npm run build
npm run e2e
```

Local Playwright expects Google Chrome. CI uses bundled Chromium. Keep live tests disabled unless explicitly authorized. [Implementation report](docs/PHASE-3.md) · [Audit](docs/AUDIT.md)

## Privacy and trade-offs

Unsaved sessions use temporary memory. Explicit saves retain original and corrected transcripts, decisions and metadata. A saved WAV trades fidelity for consistent playback. Deleting data queues object cleanup. Third-party retention and backups have separate controls. See [privacy](docs/PRIVACY.md).

Full snapshots simplify comparisons and rollback at a storage cost. For longer recordings, use the Docker build described in the [deployment guide](docs/DEPLOYMENT.md). Before storing client data, verify account isolation and deletion in a separate staging environment.

## Development and review

The implementation extends the existing session editor and deterministic reasoning layer. [Contributing](CONTRIBUTING.md) · [Phase 2 design](CONTEXT.md) · [Two-minute demo](docs/DEMO-SCRIPT.md) · [Interview guide](docs/INTERVIEW-GUIDE.md)

## Sending a voice reply

Choose **Voice reply** under a finished brief. Edit the message in English or Hindi, choose the matching language and select Kore or Puck. **Generate MP3** sends the edited text to Gemini and uses API quota. It reads the message as written. Write the translation yourself if you need another language.

Listen through the MP3 to unlock download and sharing. On supported devices choose **Share via WhatsApp or another app**, select the client and confirm. Otherwise download the file and attach it as a document in WhatsApp. This sends an audio attachment. VoiceBrief never contacts the client automatically. Changing the text, voice or language discards the current audio.

The server uses the existing Gemini key and guest access settings. Set `GEMINI_TTS_MODEL` to override `gemini-3.1-flash-tts-preview` with a compatible 24 kHz PCM speech model. Device playback remains available without calling Gemini.
