# Historical Phase 2 reasoning notes

For the current workspace and storage lifecycle, see [Architecture](docs/ARCHITECTURE.md) and [Privacy](docs/PRIVACY.md). The session-only descriptions below apply to the original Phase 2 release.

# Contextual reasoning in VoiceBrief AI

## What changes over time

The timeline represents a conversation about one brief. An apparent correction can also be a second stakeholder disagreeing, an unrelated task or a different version. The most recent sentence cannot settle those distinctions.

| Earlier feedback | Later feedback | Result |
| --- | --- | --- |
| Lower the music | Actually, leave the music alone | Withdraw the edit and keep the original volume |
| Set price to 499 | 599 instead of 499 | Replace the value and retain the old one in history |
| Enlarge the logo | Shorten the caption too | Two independent tasks |
| Client A wants blue | Client B wants red | Neither is an active instruction until reviewed |
| Approved | Just fix the logo | Conditional approval and an active edit |
| Creative approved | Do not post yet | Approval and a separate posting prohibition |
| Version 2 approved | Change the logo in version 3 | No inherited approval for version 3 |

Try the music reversal sample. The two active tasks are to increase the logo size and change the end card to brand green. The music instruction moves to Do not change. Approval is conditional. Publishing permission remains unstated. Moving the reversal before the original request changes what can be inferred.

## Processing stages

- **Capture and queue.** Each live recording has a random UUID. The array position supplies sequence only. The File retains its original filename separately from the display name. Message times are user labels and never override timeline order. Enter speaker labels before generating. Without labels, the application assumes one client. Different labels signal a possible authority conflict. There is no speaker recognition or authority directory.
- **Transcribe.** Preview and transcription share a bounded queue with two workers by default. A successful transcript is reused for its recording ID. Cancelling removes queued work and aborts in-flight fetches. If a vendor has already accepted work, cancellation may still incur charges. Retrying one item leaves completed notes intact. Duplicate audio uploads remain separate notes. Repeated instructions are consolidated during analysis.
- **Freeze a snapshot.** Send stable recording IDs, transcript revisions, segment IDs, reviewed text, edit flags, speaker labels and media receipts. Do not send filenames to the model. The server checks note count, aggregate duration and size, unique IDs and missing segments. Signed metadata binds the size and duration observed at preview. It does not authenticate the user, prove the audio’s origin or attest to transcript accuracy. Separate requests cannot prove the user included every real-world message. Only the submitted conversation can be evaluated.
- **Extract.** lib/context/pipeline.ts uses versioned prompts and the official Gemini SDK. Each request covers one ordered chunk of whole segments, at most 8,000 transcript characters. Earlier subject, action, asset and version keys help naming remain consistent. Each response must parse against the strict schema in lib/context/model.ts. Audio time never comes from the extraction model.
- **Reconcile.** Keep all prior atoms, including unresolved ones. The second prompt proposes ordered links over the combined atom list. No silent truncation. Each stage input is limited to 60,000 serialized characters, a conservative application budget rather than an exact token count. An oversized reconciliation request asks the operator to reduce the conversation. A 140-second analysis deadline and provider quotas can also require shorter briefs. Large conversations can require many billable sequential calls.
- **Validate.** Each quote must occur in the named segment of its originating recording. Controlled Unicode NFC and whitespace normalization recover original wording. Check numbers and currency markers against the quote. Invalid JSON, source ordering, quotes and links trigger one targeted retry per affected stage. Continued failure blocks the result. No automatic loop on network or quota errors. The model cannot choose a different recording for a per-note statement. The server assigns IDs and positions. Backward, repeated, missing and cross-scope substitution links are rejected. Forward-only supersession prevents cycles.
- **Derive.** lib/context/reason.ts groups canonical subject and asset/version keys. Matching action values may consolidate as duplicates with multiple sources. Confirmed order, compatible scope, same speaker and explicit correction language are required for automatic replacement across notes. Uncertain or incompatible targets stay out of the active checklist. A later reversal can itself be replaced. Keep the whole chain to explain each change. lib/context/brief.ts derives the editor work, separate status fields, questions and a deterministic reply. The model ID and prompt revisions appear in instruction history.

## Decision boundaries

A matched quote proves text exists. The model can still choose an unrepresentative substring or misunderstand a negation. Narrow positive language checks and negative phrase checks supplement the prompts. Missing recordings, ambiguous scope, unconfirmed chronology, conflicting versions, edited evidence, unresolved disagreements and suspected prompt manipulation prevent automatic clearance. Required edits prevent unconditional approval for that scope. An overall statement does not establish independent caption approval. A posting prohibition stays visible even when the creative is approved. A human selecting a task can never authorize publishing.

## Review and lifecycle

Use the note menu to rename recordings, set speaker and time, replace or remove. The name is display-only. Changes to recording membership, timeline order, speaker, time or transcript invalidate prior reasoning. In-flight results cannot overwrite a newer snapshot. The transcript editor retains the machine wording and flags modified segments. Sample text must be restored before generating from fixtures.

Evidence playback expands the correct transcript, highlights the segment, seeks and plays to the estimated end. Only one player plays at a time. Browser time updates are coarse. Replay can overshoot, especially at higher speeds. Missing timing leaves the quote readable. No audio is synthesized for samples.

Review cards show both source quotes. Accept earlier or later, keep both after checking compatibility, ignore the pair, request clarification or enter a custom editor instruction. Permission-related decisions offer only ignore or clarify. The original conflict remains available with a dated manual log. A review never edits the client’s words. Shared ambiguous targets can require reviewing several pairs. Regeneration clears previous task and review decisions after confirmation. A changed checklist disables stale reply copying. Replacing an authored reply requires confirmation. All session data disappears on reset or refresh.

## Operational limits and next steps

No client database or cross-session memory is used. The app retains compressed files, WAV buffers and playback resources in browser memory. At the time limit, mono PCM alone can approach 38.4 MB, before browser copies. Test memory on actual mobile devices. Unclear code switching, prior-version references, inconsistent subject labels, sarcasm, missing stakeholder labels and conflicting numeric units can still cause errors. A provider can omit an instruction entirely. The validation layer cannot recover every omission. Always compare the final handoff with the original audio.

Before a later phase, evaluate consented multi-speaker recordings against human labels, track missed reversals and false permissions separately, test long sessions and browser interruptions, and define consent and deletion policies. No persistent history, authentication, billing, collaboration or external messaging was introduced.
