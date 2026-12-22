# Evaluation protocol v1

Local extension. Run npm test for 50 separate deterministic scenarios in tests/studio.test.ts. They exercise deadline parsing, missing time anchors, Unicode lookup, video references, calendar round trips, duplicate handling, reminder changes, external adapter confirmation and subtitle validation. Together with the 60 original scenarios below this covers 110 development checks across two distinct suites. Do not combine their scores. Media tests separately use generated PCM, Ogg Opus, synthetic video, Windows speech and a synthetic OCR price. Citation and translation tests inject model responses. No live speech or held-out quality was measured.

Freeze the JSONL labels before changing prompts. evaluation/development.jsonl has 60 text-only synthetic cases (20 English, 15 Hindi, 25 Hinglish). These use a small set of translated templates. They measure behavior on development inputs only. Never present them as 60 independent agency conversations.

| Command | Scope |
| --- | --- |
| npm run eval:validate | Validate JSONL against evaluation/metrics.ts |
| npm run eval:mock | Scripted extraction, real binding, reconciliation and scoring |
| npm run eval:extraction | Single-note text, mock by default |
| npm run eval:context | Multi-note text, mock by default |
| npm run eval:audio | Labeled external speech and end-to-end analysis |
| npm run eval:live | Development text through Gemini |
| npm run eval:holdout | External independent text cases |
| npm run eval:report | Latest nonprivate aggregate JSON |

Only enable paid runs with permission. Export EVAL_LIVE=yes, GEMINI_API_KEY, positive integer EVAL_REQUESTS, EVAL_BUDGET_USD and EVAL_MAX_USD_PER_CALL. Use a conservative per-call upper bound based on the largest possible input and output and set a provider quota. The runner reserves the declared amount before each call including repairs. This is an estimate dependent on the configured bound. Optional EVAL_INPUT_USD_PER_MILLION and EVAL_OUTPUT_USD_PER_MILLION enable a simple blended token estimate. Audio and reasoning pricing may differ. No estimate is shown when metadata is incomplete. Add -- --live only to extraction or context for paid subsets. Keep all live variables unset in CI.

## Independent and audio manifests

The executable schema is scenario in evaluation/metrics.ts. One JSON object per UTF-8 line. Example from development, ineligible for a holdout:

```json
{"id":"english_1","language":"english","tags":["branding"],"recordings":[{"sequence":1,"transcript":"Make the logo bigger","speaker":"A"}],"expected":{"activeTasks":["logo_size:increase"],"forbiddenTasks":[],"resolvedConflicts":[],"pending":[],"approvalStatus":"changes_requested","publishingPermission":"not_stated","requiresReview":false}}
```

After prompt freeze, ask an independent reviewer to supply or approve 20 or more new scenarios. Store the file outside the repository, set EVAL_HOLDOUT to its absolute path and run npm run eval:holdout -- --validate-only. The runner rejects duplicate IDs, duplicate transcript sequences and direct development overlap. Human review must exclude translations, paraphrases and tuning leakage. Run once with approval and preserve the result. Held-out evaluation not yet performed.

Set EVAL_AUDIO to a separate manifest path. Add audio relative to its manifest directory per recording, optional dates as literal reference strings, optional startMs for the first utterance and expected.sources keyed by task ID to one-based note. On Windows, scripts/speech.ps1 produces two local English WAVs and private-eval/synthetic/manifest.jsonl. The noisy version uses seeded pink noise. Validate with npm run eval:audio -- --validate-only. These are synthetic voices. Keep real speech private. Test silence and damaged media via tests/core.test.ts. An empty ASR result counts as a failed case. Separate non-speech rejection rates require a dedicated negative corpus.

## Scoring

- Speech uses NFC, lowercase, Devanagari digit conversion and collapsed punctuation and whitespace. No transliteration or translation. WER and CER sum Levenshtein edits over reference words or code points including spaces. Number and selected negation tokens require presence. Date labels use normalized substrings. Check order, repetitions, decimal punctuation and code switching manually. First utterance alignment uses ±500 ms where labeled.
- Active edit keys use subject and action with a short alias map for synonyms. Precision divides unique matched keys by all predictions. Recall divides by expected keys. F1 is their harmonic mean. Count extras, duplicates and omissions separately. Check unmatched phrasing manually. Critical retention checks labeled price and date tasks. A correct key does not establish correct wording.
- Contradictions match earlier-later note pairs. Correct resolution requires resolved status and correct final tasks without forbidden leakage. Inspect complex pairs manually. Publishing holds and approval classes use distinct fields. False approval means an unconditional approved prediction on any other reference class, including conditional. Review is a separate flag.
- Evidence is evaluated after application validation. Matching normalized quotes against the reference measures text support. Invalid references are counted on returned atoms. Missing expected tasks count as missing evidence. Source accuracy needs explicit source labels. Rejected output appears among failures. Audio runs collapse segments into one note for reasoning, so full timestamp fidelity requires human checks.
- Quality denominators use completed cases. Reports also give attempted, failed, available, transport failures, repair counts, group denominators and nearest-rank median and p95 case times. Null means unavailable. Provider failures and quota stops are visible. External aggregates use case ordinals and live in ignored evaluation-results/private. Public reports include synthetic case IDs only. Compare matching dataset digests, mode, model and prompt versions. Never combine these layers into one score.
