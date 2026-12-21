# VoiceBrief AI

Agency editors receive corrections across voice messages. A request to lower the music can be withdrawn three notes later. VoiceBrief turns ordered English, Hindi and Hinglish feedback into a revision checklist with sources, unanswered questions and a draft reply.

**Deployment pending.** Run locally and choose **Try sample → Music reversal → Generate brief**. The five conversation demos and three legacy examples require no account or AI key. The samples contain precomputed text without audio.

![Hinglish conversation with a withdrawn music instruction](screenshots/context-1440.png)

[Mobile conversation](screenshots/context-390.png) · [Conflict review](screenshots/review.png) · [Mobile upload](screenshots/home-360.png)

## Workflow

1. Drop MP3, WAV, M4A, Ogg/Opus or WebM files, or use the microphone on HTTPS or localhost. Preview reaches Node. Each file allows 10 MB and five minutes, up to ten notes and twenty minutes total.
2. Identify speakers and confirm chronology. With consent, transcribe via Google Gemini. Correct names, prices and negations before analysis.
3. Generate a brief. Check source quotes, replay available evidence, resolve conflicts and edit tasks. Check creative approval and publishing permission independently. Nothing sends automatically.
4. Copy the checklist or reply. Open **Save or export** on a conversation brief for text, Markdown or a browser PDF preview. Evidence is optional. The original single-note demo cards use the legacy handoff.
5. For durable work, sign in through **Workspace**, create a client and campaign, and save a revision. Opt in separately to keep private speech audio. Search or archive saved briefs and compare revisions from History. Restore appends a new revision.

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

From the directory containing package.json, install Node 22 or 24 and npm. The FFmpeg dependency downloads a platform binary. If needed set FFMPEG_PATH to a trusted compatible executable.

```sh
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

Full snapshots simplify comparisons and rollback at a storage cost. Dashboard reads should be paginated as accounts grow. A Node container keeps large audio away from constrained serverless bodies. With another week, prioritize live two-account isolation and deletion drills, independently labeled speech and durable idempotent processing.

## Development and review

The implementation extends the existing session editor and deterministic reasoning layer. [Contributing](CONTRIBUTING.md) · [Phase 2 design](CONTEXT.md) · [Two-minute demo](docs/DEMO-SCRIPT.md) · [Interview guide](docs/INTERVIEW-GUIDE.md)