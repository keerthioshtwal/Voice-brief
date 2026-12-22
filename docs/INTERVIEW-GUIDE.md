# Technical interview guide

Be ready to run the sample, trace one request, explain which data leaves the browser and read a failed test. Distinguish work you personally performed from assisted implementation. Demonstrate the limits before making quality claims.

1. **What problem is this solving?** Editors need the final actionable changes from fragmented feedback. components/ContextBrief.tsx presents sources, withdrawals and questions beside the handoff.
2. **Why Next.js and TypeScript?** The existing app shares types between React and Node. Zod validates untrusted boundaries where types disappear.
3. **How does the microphone work?** components/Recorder.tsx requests browser permission, picks a MediaRecorder format, captures chunks and visualizes levels through Web Audio. Test with a real device before promising compatibility.
4. **Why decode WhatsApp notes?** Ogg Opus browser support varies. lib/audio.ts uses restricted FFmpeg input and outputs mono PCM WAV.
5. **How is duration enforced?** Count decoded bytes at 32,000 bytes per second. Stop above five minutes even if file metadata lies.
6. **How does recognition work?** lib/provider.ts sends WAV inline to Gemini with the verbatim transcription prompt in lib/prompts.ts. No speech accuracy benchmark has run.
7. **How are segments identified?** The app assigns sequential IDs within each recording. One invalid timing sequence clears the estimated times.
8. **How does structured generation work?** Gemini receives instructions, untrusted text and a JSON schema derived from Zod. The model proposes statements and links separately.
9. **Why validate again?** lib/context/model.ts rejects malformed or extra fields. lib/context/reason.ts checks cross-record consistency and chronology beyond schema validation.
10. **How are quotes checked?** bind finds the named segment and recovers a contiguous quote after normalization. Numbers and currency must have textual support.
11. **Can a valid quote mislead?** Yes. Quoting only “approved” from a longer qualification or mishearing a negative changes the meaning.
12. **How are corrections resolved?** reconcile groups subjects by decision domain, asset and version. Compatible explicit corrections can withdraw or replace earlier edits.
13. **Why avoid latest-message-wins?** A second stakeholder can disagree or discuss another creative. Ask for clarification when authority is uncertain.
14. **How is approval decided?** decisions in lib/context/brief.ts requires clear positive evidence. Required changes make approval conditional. Edited or incomplete input blocks automatic clearance.
15. **Why separate publishing?** A client can approve a creative while blocking distribution. Human task choices never grant permission.
16. **What limits context?** lib/context/pipeline.ts chunks at whole segments and rejects oversized serialized reconciliation. Larger jobs would need hierarchical summarization with retained evidence.
17. **Can spoken injection succeed?** System instructions and phrase guards reduce exposure. New languages and indirect phrasing remain risks. Show the three regression cases.
18. **Where is the session checked?** Supabase JS manages the browser session. lib/server.ts verifies bearer tokens with Auth. PostgreSQL checks the Data API identity.
19. **How is tenant isolation tested?** tests/isolation.test.ts creates distinct principals, tries cross-workspace writes and checks anonymous denial. The migration also restricts membership changes.
20. **How is audio protected?** app/api/vault/route.ts checks ownership, decodes again, stores a private WAV and proxies authenticated playback. Cleanup keys survive cascades.
21. **What prevents stale writes?** lib/projects.ts includes the revision in the update predicate. A trigger appends history. Zero matching rows require reconciliation.
22. **How is quality evaluated?** evaluation/run.ts separates text and external speech. evaluation/metrics.ts reports single-note, multi-note and language groups. Mock, live and held-out results have different meanings.
23. **How do precision, recall and F1 differ?** Precision penalizes extra tasks, recall penalizes omissions, and F1 balances both. Inspect denominators and duplicate counts.
24. **What is a false approval?** Unconditional approval against a non-full-approval label. The current scripted denominator is 54. Zero observed errors cannot establish safety.
25. **What bounds inference costs?** Successful transcripts are reused. PostgreSQL limits authenticated operations, the queue bounds concurrency and extraction has one repair. Evaluation reserves a configured per-call amount. Configure actual billing controls separately.
26. **What happens during an outage?** Provider failures become controlled messages. Retry failed notes individually. A failed analysis leaves the last persisted snapshot intact.
27. **How would this scale?** Use shared receipt secrets, durable jobs with deduplication and a bounded worker pool. Move dashboard reads to paginated metadata. Keep long-running media off constrained function bodies.
28. **What remains unproven?** Hosted Auth, private storage, true speech quality, device behavior and independent evaluation. Show the status report.
29. **What would you build next?** Test deletion under interruptions, add independent multilingual speech labels and inspect the most costly false permissions with reviewers.
30. **How do calendar changes reach tasks?** A calendar entry is a dated item in the same planner. Rescheduling changes that record and resets snooze.
31. **What happens when a relative date lacks a message date?** The parser abstains. The user must supply the original date and time or fill in a manual commitment.
32. **How are voice and video timestamps distinguished?** Segment bounds seek audio. Creative markers use spoken references or manual pins within the uploaded video.
33. **What does a frame comparison establish?** It reports the percentage of sampled pixels crossing an RGB threshold. A human reviews the actual instruction.
34. **How does evidence lookup handle unsupported citations?** It validates every index against supplied excerpts and displays exact excerpts. Invalid indices cause an error.
35. **Why does the planner have two storage paths?** A local encrypted file supports offline use. Supabase provides optional account-based persistence and concurrency checks.
36. **Why separate delivery and publishing decisions?** A client may approve the creative while blocking publication. Human decisions include a version and evidence.
37. **How does the application count revision rounds?** A person records each completed round. Individual tasks do not increment the counter.
38. **Why separate mock results from voice quality?** Scripted extraction measures application decisions on fixed inputs. It cannot establish word error rates or pronunciation accuracy.
