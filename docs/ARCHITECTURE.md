# Architecture

## Local agency workspace

Studio wraps the existing editor and keeps independent live-session and fictional planners. A transfer copies the reviewed snapshot, source segments and active work into the selected project. Task identity combines a brief UUID with the work ID. A task with a due time is itself the calendar record. Explicit scheduling uses the local wall clock. Source edits invalidate linked text and flag affected tasks. Planner history is separate from full editor version history.

The local planner is held in React state. Settings supports explicit encrypted file export and restore. A separate optional PostgreSQL planner document supports authenticated saves with optimistic revision checks. See [database](DATABASE.md). Windows-only speech and OCR workers consume data through standard input. The browser keeps video files in object URLs. Frame extraction, RGB comparison and level measurement run in browser memory.

## Existing private workspace
The Next.js app exposes a demo editor at / and a workspace at /workspace. The browser uses Supabase Auth and the PostgreSQL Data API under the user's JWT. The Node routes verify bearer tokens using [getUser](https://supabase.com/docs/reference/javascript/auth-getuser) before using a separate server client for privileged operations. The admin client bypasses row policies, so every object lookup includes the verified owner. Staff or collaborator access is outside this release.

```mermaid
erDiagram
 USERS ||--o| WORKSPACES : owns
 USERS ||--o{ WORKSPACE_MEMBERS : belongs
 WORKSPACES ||--o{ WORKSPACE_MEMBERS : lists
 WORKSPACES ||--o{ PROJECTS : contains
 PROJECTS ||--o{ PROJECTS : parents
 PROJECTS ||--o{ BRIEF_VERSIONS : records
 PROJECTS ||--o{ RECORDINGS : attaches
 RECORDINGS ||--o| PRIVATE_OBJECT : identifies
 USERS ||--o{ USAGE_EVENTS : consumes
```

The personal workspace UUID equals the user ID. Initialization idempotently creates the workspace and membership. Membership grants no additional rights. The generated parent kind and composite foreign key enforce client → campaign → brief within one workspace. User grants exclude ownership, parent changes and revision fields. A before trigger stamps revisions. The after trigger stores the author, change and complete payload atomically. The payload includes machine and corrected transcript segments, analysis with evidence, model, prompt, input revisions and generation time, manual edits, reviews and suggested reply. History is per explicit save. Restoring copies a snapshot into a new save. A comparison shows two full snapshots. Audio is separate and never restored by version rollback. Duplicates copy text only.

The revision predicate in lib/projects.ts detects concurrent updates. The dashboard reads full payloads and assumes a small workspace. Large accounts need pagination, summary projections and tighter payload schemas. A malicious owner can edit their own JSON through the Data API. Internal review is a user assertion. This design provides no attestation of client consent.

On deletion a trigger records the object key in cleanup independently of the user row. scripts/cleanup.ts retries removal. Project deletion can precede object deletion. Supabase configuration and interruption recovery need staging verification. tests/isolation.test.ts runs the actual migration in PGlite with synthetic auth roles and bucket metadata. This tests SQL behavior only.
