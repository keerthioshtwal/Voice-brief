# VoiceBrief AI · Local milestone review

## Scope and audit

Work was confined to the nested VoiceBrief AI application. Baseline ccc6012 was clean. The outer repository and the separate Revision Brief project were left alone. No remote pushes, deployments, paid service activation, live Gemini calls, client messages, publishing or external calendar writes were performed for this milestone.

Existing strengths included a guest editor, FFmpeg isolation and audio receipts, browser recording, Gemini prompts and schemas, conflict review, source playback, approval safeguards, exports, Supabase personal workspaces and an evaluation harness. There was no cross-project planning surface or calendar, local speech generation, client knowledge retrieval or creative comparison. The public route intentionally skipped sign-in. The release preserves that entry point. Baseline type check, lint and local production build passed. Vitest passed 99 tests with two live opt-ins skipped.

## Acceptance by capability

The labels describe the entire requested feature, including gaps. The tests below cover narrower behaviors.

| Feature | Status | What works locally and what remains |
| --- | --- | --- |
| Voice-to-text | PARTIALLY IMPLEMENTED | Capture, upload, preview, editing, exports, input language hints and optional alternate views. Synthetic transport, transcription and validation tests only. No live accuracy or physical microphone conclusion. |
| Text-to-voice | PARTIALLY IMPLEMENTED | Real Windows desktop voices, rate, waveform, replay, WAV and Ogg/Opus. No synced generated audio library, universal multilingual coverage or pronunciation dictionary. |
| Smart revision checklist | PARTIALLY IMPLEMENTED | Evidence-backed task handoff, status, priority, role, scheduling, manual edits, selection and exports. Category and role suggestions are limited. Automatic urgency inference is absent. |
| Contradiction resolution | PARTIALLY IMPLEMENTED | Existing explicit reversal, source comparison and manual decision history retained. Scripted cases still miss some conflicts. |
| Voice-to-video mapping | PARTIALLY IMPLEMENTED | Spoken numbers, ordinal seconds, ranges, relative clips, reference clock syntax, manual markers and seeks. Missing visual anchor inference and frame-accurate navigation. |
| Revision verification | PARTIALLY IMPLEMENTED | Frame capture and downsampled pixel comparison, local OCR, first-channel RMS and human evidence records. No automated semantic correctness, brand logo recognition or persistent linked video versions. |
| Client memory | PARTIALLY IMPLEMENTED | Client-specific brand text, colour, restricted terms, text documents, projects and scope. No PDF, logo asset ingestion or preference learning. |
| Ask your voice notes | PARTIALLY IMPLEMENTED | Project lexical retrieval and validated excerpt selection, links into the open editor. Embeddings, vector search and broad date filters are absent. |
| Smart reply | PARTIALLY IMPLEMENTED | Source-aware composition, editable templates, manual replacement guards and speech handoff. No full multilingual tone rewriting or independent promise validation. |
| Approval, deadlines and revision tracking | PARTIALLY IMPLEMENTED | Human assessments with version and evidence, publishing kept separate, round counts, agreed scope and rate. Single current version plus history. No automatic billing or comprehensive scope inference. |
| Calendar | PARTIALLY IMPLEMENTED | Day, week, month, agenda, upcoming, client/project/type/priority filters, overlaps, in-app reminders, explicit event confirmation, capacity totals and subset ICS import/export. Limited timezone, working-hours and natural-language support. No recurring series, intelligent rescheduling, background delivery or connected Google account. |

| Supporting work | Status | Evidence |
| --- | --- | --- |
| Editor entry, sidebar, themes and sample isolation | IMPLEMENTED AND VERIFIED | Chrome across seven widths and sample transition tests. |
| Session planner backup/restore | IMPLEMENTED AND VERIFIED | Web Crypto round trip and browser download, clear and restore. |
| Database RLS and stale planner writes | IMPLEMENTED AND VERIFIED | Isolated PGlite migrations and role tests. |
| Real Supabase sign-in, protected objects and planner sync | BLOCKED BY EXTERNAL CONFIGURATION | Docker engine unavailable. No production service contacted. HTTP fixture tests simulated identity and API traffic. |
| Live provider quality | BLOCKED BY EXTERNAL CONFIGURATION | Live processing not authorized under the milestone. Mock results cannot support model-quality claims. |
| Windows OCR and TTS | IMPLEMENTED AND VERIFIED | Synthetic price image and local voice playback. Installed OCR languages on this machine included en-US and en-GB. |
| Semantic embeddings and external calendar connection | NOT IMPLEMENTED | Lexical matching and a disabled adapter boundary only. |
| Physical microphone, actual WhatsApp handoff and device-specific speech quality | IMPLEMENTED BUT UNVERIFIED | Manual device checks needed. No automatic delivery feature. |

## Implementation and files

- Shell and editor changes in app/page.tsx, app/layout.tsx, app/studio.css, components/Studio.tsx, Conversation.tsx, ContextBrief.tsx, Timeline.tsx and useConversation.ts. Editor state stays mounted during internal navigation. A copied review links to an active project through explicit transfer.
- Planner and persistence in components/Planner.tsx, LocalBook.tsx, BrowserAlerts.tsx, lib/studio.ts, calendar.ts, retention.ts, plannerStore.ts, localBook.ts and supabase/migrations/002_planner.sql. Owner-isolated snapshots and local encrypted files serve different storage needs. See [Database](DATABASE.md).
- Processing in app/api/[action]/route.ts, lib/provider.ts, context/receipt.ts, speech.ts, opus.ts, ocr.ts, meter.ts, transcriptModes.ts and citations.ts. Browser tools in components/TranscriptTools.tsx, TranscriptMode.tsx, Speech.tsx, Ask.tsx and ReviewFilm.tsx.
- Tests in tests/isolation.test.ts, studio.test.ts, modes.test.ts, citations.test.ts, localBook.test.ts, media-review.test.ts, retention.test.ts and ocr.test.ts. Browser additions in e2e/studio.spec.ts, planning.spec.ts and alerts.spec.ts. Existing synthetic screenshots were refreshed by Playwright. No dependency or lockfile change was necessary.
- README, .env.example, the architecture, pipeline, privacy, evaluation, interview and demo guides were updated. The new module guides are linked from README. The interview guide now contains 38 questions and answers.

## Local operation

From the supplied outer workspace on this machine, run the following commands in PowerShell.

```powershell
Set-Location "Voice brief/voicebrief-ai"
npm.cmd run dev -- -H 127.0.0.1 -p 3000
```

Open http://127.0.0.1:3000. On a fresh checkout first install with npm ci. Keep Windows desktop speech and OCR languages installed for local helpers. Do not run concurrent production builds and development servers against the same .next directory. See [local setup](LOCAL-SETUP.md) for full commands and the [demo walkthrough](DEMO-SCRIPT.md).

No env values are required for the offline planner and transcript samples. Keep RUN_LIVE disabled. GEMINI_API_KEY and optional GEMINI_MODEL are server-side. The previous lowercase key alias remains supported. GUEST_AI controls public provider access in production. FFMPEG_PATH may override the bundled binary. Private workspaces require NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, server-only SUPABASE_SECRET_KEY and a stable RECEIPT_SECRET. The test fixture uses synthetic values only. Do not use a production project for local QA.

## Evaluation

The [mock report](../evaluation-results/2026-12-22T06-35-07.395Z-mock.json) covers 60 validated text cases, all executed. Scripted extraction and deterministic review matched 31 of 32 predicted tasks against 34 references, with one fabricated task and three misses. They detected 13 of 15 conflicts and resolved 6 of 13 resolvable cases. Approval labels matched 50 of 60 cases. No false approvals occurred among 54 negative cases. Critical task retention was 10 of 11. All 88 supplied quotes matched, but three expected items lacked evidence. No live costs, word errors, timing accuracy, production latency, reliability or held-out quality were measured. The 50 deterministic planning and retrieval tests are additional software checks, not additional Gemini evaluation results.

## Bugs and verification notes

| Local command | Result |
| --- | --- |
| npm run check | Passed |
| npm run lint | Passed |
| npm run build | Passed, five static pages generated |
| npm test | 167 passed, zero failed, two live tests skipped |
| npm run e2e | 41 passed, zero failed, one configuration-specific skip |
| npm run e2e -- fixture.spec.ts in separate loopback fixture build | One passed, zero failed |
| npm run eval:validate and npm run eval:mock | 60 validated and 60 completed |

Chrome traversed the navigation at 360, 390, 768, 1024, 1280, 1440 and 1920 pixels with console, main landmark and overflow assertions. Guest handoff, print, archive navigation, synthetic recording, cancel and retry, demo isolation, encrypted restore, scheduling, notification refusal, repeated handoff, source removal, playback and synthetic frame comparisons were exercised. The microphone used a simulated Chrome input. Native OCR read 599 from a generated price frame. Opus export was decoded again using FFmpeg. Full accessibility compliance, real alert delivery, end-to-end OCR accuracy on arbitrary videos, browser RMS handling across codecs and uncontrolled device behavior remain unverified. The tests use e2e/alerts.spec.ts in addition to the files listed above.

The first integration run found both transcript and brief export panels sharing the same selector. Transcript controls now have a separate class. Video review rendered two main landmarks. The shell now renders one. The calendar selector and brand assertions were tightened to target the intended controls. A Windows worker environment typing issue was corrected. Edited linked records now keep confirmed dates, invalidate dependent markers and remove stale evidence from active retrieval. Review is required before relying on those tasks. Alert permission refusal never disables in-app reminders.

## Release judgment

Ready for a supervised local walkthrough with fictional data. Incomplete for unattended or production use. Before real work, test authenticated data removal and restore with a running local Supabase stack, audit cross-project transfers and version history, add durable timezone-aware job delivery, and commission independently labeled speech and creative-verification evaluations. Test actual microphones, phone playback, permission denial, browser language settings and real screen-reader navigation separately. Keep model-enabled tests opt-in. See [known limitations](KNOWN-FAILURES.md).
