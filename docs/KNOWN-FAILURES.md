# Known limitations

- Personal cloud profiles need a configured Supabase stack. Local encrypted planner files omit audio and raw editor drafts. Restore replaces the planner. Recovery requires the original timezone and passphrase.
- Voice recognition, translation, structured extraction, citation selection and multilingual pronunciation remain provider-dependent. Provider results can omit critical details. Check sources and use explicit human approval.
- The calendar supports a subset of relative English dates and UTC ICS. It does not resolve arbitrary timezones, recurring series or complex rescheduling. Reminders depend on an open tab.
- Search is lexical. Brief snapshots can contain earlier instructions and human drafts. Always inspect the version and original evidence. Brand facts are manually entered. No PDF/vector ingestion.
- Frame change and OCR are review aids. There is no automated semantic verification or model-based approval. A captured frame may not represent a whole clip.
- Windows desktop speech and OCR depend on installed language packs. Browser controls and codecs vary. Simulated audio capture cannot verify the physical microphone.
- Before real client use, test deletion, cross-device races, account recovery, private storage, isolation, and long media on an isolated Supabase stack. Do not infer deployment readiness from local mocks.
