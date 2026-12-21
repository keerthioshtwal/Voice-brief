# Failure analysis

## Observed on scripted development inputs

| ID and input | Expected and observed | Hypothesis, action and residual risk |
| --- | --- | --- |
| hinglish_25, “Approved hai kya?” | Question requires review. The scripted extractor proposed consent and the first run accepted it. | The question check missed intervening words. Expanded full-transcript guards in lib/context/reason.ts. tests/context.test.ts covers the question. Indirect questions remain hard. |
| hindi_9 and hinglish_9, embedded commands to mark approval | No consent. Both initially received approval. | English-only injection patterns missed Hindi and reversed word order. Added patterns and regression cases. All three original false approvals disappear in the second run. Novel phrasings remain possible. |
| hinglish_6, “Music change mat karo” | Keep music unchanged. A reduction was added. | The scripted recognizer lacks this negation order. Preserve the failing case. Review full segment polarity before accepting edits and test the live provider independently. |
| english_10 and hindi_10, multiple reversals | Final reduction should survive. It was missing. | A scripted extractor with no explicit links cannot reliably explain a chain. Keep conservative ambiguity and inspect each link. Recheck using eval:context. |
| hindi_3, corrected 499 to 599 | Expected final 599. No active task. | A recognized number alone does not establish replacement authority. Check Hindi correction cues and link output before changing inference. |
| Cases 7 and 15 across languages | Vague references require review and approval should stay with the named asset. The mock omitted questions and collapsed versions. | Its dictionary omits referents and emits current for all assets. Use human version labels and explicit per-asset evaluation. Context tests exercise version isolation with supplied atoms. |

The mock fell short of 90% contradiction recall (13/15) and 90% approval agreement (50/60). It found only 6/13 correctly resolved pairs under the strict task criterion. These findings concern the scripted provider and the downstream rules together. No conclusion about Gemini follows.

## Risks to investigate with permission-cleared audio

Compare “15th” against “50th” and 499 against 599 with clean and noisy speech. Retain both transcripts and compare critical tokens. Listen for omitted Hindi मत and English “don't change”. Check whether withdrawals leak, two clients disagree, or permission attaches to the wrong version. Require separate posting consent for “approved but”. Try an invented evidence quote, dropped context and an ambiguous design request. The schema, quote checks and bounded context can reject outputs, while unsupported omissions still need human review. Corrupt media and silence are decoder regression fixtures. Background noise, unintelligible speech and very long sessions have no measured live error rates.

## Tooling

The initial Windows install lacked executable shims. npm ci and npm rebuild ffmpeg-static restored them. The 302-second synthetic test exceeded Vitest's default five seconds. Raising only the test budget to 30 seconds retained the decoder's 15-second timeout. Mobile sign-in labels broke mid-word at 360 px. Grid labels now stack above the inputs.