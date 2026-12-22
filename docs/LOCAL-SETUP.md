# Local setup

Use the app checkout containing package.json. This milestone uses the existing dependencies. The development machine has Node 24 and Chrome. For a new installation, npm ci requires packages and the ffmpeg-static binary to be available. Do not overwrite an existing .env.local.

```powershell
Set-Location "Voice brief/voicebrief-ai"
# On a clean checkout only
npm.cmd ci
npm.cmd run dev -- -H 127.0.0.1 -p 3000
```

Open http://127.0.0.1:3000. The editor, samples, transcription exports, local planner, file import and video comparison work without a provider. Windows desktop voices and OCR language packs are optional. The local helpers check the request host and origin. Keep the server on loopback. They require Windows PowerShell and are disabled on Vercel.

## Offline tests

Use a clean shell without RUN_LIVE or EVAL_LIVE. Do not authorize provider requests for this suite. Unit and browser tests use synthetic data. Close any other process serving port 3187. Generated browser screenshots replace the corresponding synthetic reference images.

```powershell
npm.cmd run check
npm.cmd run lint
npm.cmd test
npm.cmd run eval:validate
npm.cmd run eval:mock
npm.cmd run build
npm.cmd run e2e
```

On Windows a OneDrive lock can prevent Next from clearing its generated .next folder. Stop the dev server before building. Move only that generated directory outside the project if needed. Rebuild after changing public variables. The optional HTTP fixture uses a separate shell and build.

```powershell
$env:NEXT_PUBLIC_SUPABASE_URL="http://127.0.0.1:55339"
$env:NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY="fixture"
$env:WORKSPACE_FIXTURE="yes"
npm.cmd run build
npm.cmd run e2e -- fixture.spec.ts
```

Close the fixture shell and build again in a normal shell. For actual local database setup see [Database](DATABASE.md). Live model actions need server credentials and explicit consent. Keep real recordings out of tests. No cloud setup is needed for the demo.
