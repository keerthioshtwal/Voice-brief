# Local data model

001_personal.sql owns one workspace per auth user. Projects form a client, campaign and brief hierarchy. Brief versions and recording metadata link to that hierarchy. Audio is handled separately by the authenticated vault.

002_planner.sql creates one optional planner per personal workspace. A single JSONB document stores UUID-linked client, project, task/event, brief, citation, approval and brand records. The planner is separate from the existing cloud project tree. Inside the document links are maintained in TypeScript. The database enforces owner foreign key, cascade on workspace deletion, row policies, object type, size and a monotonic revision. There are no relational foreign keys between JSON children. Calendar entries reuse task IDs. Updating the snapshot with an expected revision avoids partial writes and detects stale concurrent saves.

## Local Supabase

Use an isolated local Supabase stack with Docker running. With the Supabase CLI installed, initialize in a disposable development folder, copy the two migrations in order into its supabase/migrations directory, and start the local stack with supabase start. Use only the loopback API URL and local keys. Configure NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY and SUPABASE_SECRET_KEY. Set a stable server-only RECEIPT_SECRET. Configure loopback email callbacks for /workspace and /workspace?mode=reset. Restart Next. Access /workspace?mode=account with synthetic accounts. Initialize the personal workspace, then return to Settings and open the private planner before saving. Manual saves include linked transcripts. Clear or delete data deliberately. Clearing a session does not erase saved rows or files.

tests/isolation.test.ts runs both SQL migrations with PGlite and simulated roles. It checks RLS, workspace isolation and revision rejection. It cannot certify actual Supabase sessions, signed objects or network behavior.
