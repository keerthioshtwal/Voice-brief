import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { analyze } from "../lib/context/pipeline";
import { snapshot } from "../lib/context/model";
import { gemini, transcriber, type Provider } from "../lib/provider";
import { decode, Failure } from "../lib/audio";
import { Scores, scenario, type Scenario } from "./metrics";
import { mock } from "./mock";
const mode = process.argv[2],
  env = process.env,
  dir = "evaluation-results";
function read(file: string) {
  return fs
    .readFileSync(file, "utf8")
    .trim()
    .split(/\r?\n/)
    .map((row) => {
      const item = scenario.parse(JSON.parse(row));
      if (
        item.recordings.some((n, i) => n.sequence !== i + 1) ||
        item.expected.activeTasks.some((x) =>
          item.expected.forbiddenTasks.includes(x),
        )
      )
        throw Error();
      return item;
    });
}
async function run() {
  fs.mkdirSync(dir, { recursive: true });
  if (mode === "report") {
    const last = fs
      .readdirSync(dir)
      .filter((x) => x.endsWith(".json"))
      .sort()
      .at(-1);
    if (!last) throw Error();
    console.log(fs.readFileSync(path.join(dir, last), "utf8"));
    return;
  }
  const dev = read("evaluation/development.jsonl");
  const external =
    mode === "holdout"
      ? env.EVAL_HOLDOUT
      : mode === "audio"
        ? env.EVAL_AUDIO
        : undefined;
  if (mode === "holdout" && !external) {
    console.log("Held-out evaluation not yet performed.");
    return;
  }
  if (mode === "audio" && !external) {
    console.log("No labeled speech manifest. Audio evaluation not performed.");
    return;
  }
  const rows = external ? read(external) : dev;
  if (
    !rows.length ||
    dev.length < 60 ||
    new Set(rows.map((x) => x.id)).size !== rows.length
  )
    throw Error();
  const fingerprint = (x: Scenario) =>
    x.recordings.map((r) => r.transcript.toLowerCase().trim()).join("|");
  if (
    mode === "holdout" &&
    (rows.length < 20 ||
      rows.some((x) =>
        dev.some((y) => x.id === y.id || fingerprint(x) === fingerprint(y)),
      ) ||
      new Set(rows.map(fingerprint)).size < 20)
  )
    throw Error();
  if (mode === "validate" || process.argv.includes("--validate-only")) {
    console.log(rows.length, "validated");
    return;
  }
  const cases = rows.filter((x) =>
    mode === "context"
      ? x.recordings.length > 1
      : mode === "extraction"
        ? x.recordings.length === 1
        : true,
  );
  const live =
    ["live", "audio", "holdout"].includes(mode) ||
    (["context", "extraction"].includes(mode) &&
      process.argv.includes("--live"));
  const max = Number(env.EVAL_REQUESTS),
    budget = Number(env.EVAL_BUDGET_USD),
    cap = Number(env.EVAL_MAX_USD_PER_CALL);
  if (
    live &&
    (!env.GEMINI_API_KEY ||
      env.EVAL_LIVE !== "yes" ||
      ![max, budget, cap].every((x) => Number.isFinite(x) && x > 0) ||
      !Number.isInteger(max) ||
      budget < cap)
  ) {
    console.error(
      "Live mode requires explicit consent, key, request and spending caps.",
    );
    process.exitCode = 1;
    return;
  }
  let calls = 0,
    errors = 0,
    retries = 0,
    attempted = 0,
    completed = 0,
    recordings = 0,
    tokensIn = 0,
    tokensOut = 0,
    usage = 0;
  const groups: Record<string, Scores> = { overall: new Scores() },
    times: number[] = [],
    failures: object[] = [];
  const call: Provider = async (prompt, input, shape, wav, signal) => {
    if (live && (calls >= max || (calls + 1) * cap > budget))
      throw new Failure("Budget", 429);
    calls++;
    if (prompt.includes("Retry. Correct")) retries++;
    try {
      return live
        ? await gemini(prompt, input, shape, wav, signal, (a, b) => {
            usage++;
            tokensIn += a;
            tokensOut += b;
          })
        : await mock(prompt, input, shape, wav, signal);
    } catch (e) {
      errors++;
      throw e;
    }
  };
  for (const c of cases) {
    if (live && (calls >= max || (calls + 1) * cap > budget)) break;
    attempted++;
    const start = performance.now();
    const sets = [
      groups.overall,
      (groups[c.language] ??= new Scores()),
      (groups[c.recordings.length === 1 ? "single" : "multi"] ??= new Scores()),
    ];
    for (const s of sets) s.add("attempted");
    const id = external ? attempted : c.id;
    try {
      const notes = [];
      for (const n of c.recordings) {
        let text = n.transcript;
        if (mode === "audio") {
          if (!n.audio || !external) throw Error();
          const root = fs.realpathSync(path.dirname(external)),
            file = fs.realpathSync(path.resolve(root, n.audio));
          if (
            !file.startsWith(root + path.sep) ||
            fs.statSync(file).size > 10000000
          )
            throw Error();
          const speech = await transcriber(call).transcribe(
            await decode(fs.readFileSync(file)),
          );
          text = speech.segments.map((t) => t.text).join(" ");
          for (const s of sets) s.speech(n, text, speech.segments[0]?.startMs);
        }
        notes.push({
          id: "n" + n.sequence,
          revision: 1,
          bytes: 0,
          seconds: 0,
          receipt: "",
          speaker: n.speaker,
          segments: [{ id: "s", text, edited: false }],
        });
      }
      const a = await analyze(
        snapshot.parse({ notes, confirmed: true, partial: false }),
        call,
      );
      const issues = sets.map((s) => s.score(c, a))[0];
      if (issues.length) failures.push({ id, issues });
      completed++;
      recordings += notes.length;
    } catch (e) {
      failures.push({
        id,
        error: e instanceof Failure ? e.status : "validation",
      });
    }
    times.push(Math.round(performance.now() - start));
  }
  times.sort((a, b) => a - b);
  const date = new Date().toISOString(),
    prices = [
      Number(env.EVAL_INPUT_USD_PER_MILLION),
      Number(env.EVAL_OUTPUT_USD_PER_MILLION),
    ];
  const report = {
    date,
    mode,
    provider: live ? "Gemini" : "scripted mock",
    model: live ? env.GEMINI_MODEL || "gemini-3.6-flash" : "fixture",
    prompt: "atomic-v2.1 / reconcile-v2.1",
    dataset: createHash("sha256").update(JSON.stringify(rows)).digest("hex"),
    available: cases.length,
    attempted,
    completed,
    failed: attempted - completed,
    requests: calls,
    failedRequests: errors,
    errorRate: calls ? errors / calls : null,
    retries,
    retryRate: calls ? retries / calls : null,
    medianMs: times[Math.ceil(times.length / 2) - 1],
    p95Ms: times[Math.ceil(times.length * 0.95) - 1],
    tokens: usage ? { tokensIn, tokensOut, usage } : null,
    estimatedUSDPerRecording:
      usage && usage === calls && recordings && prices.every((x) => x > 0)
        ? (tokensIn * prices[0] + tokensOut * prices[1]) / 1e6 / recordings
        : null,
    groups: Object.fromEntries(
      Object.entries(groups).map(([k, s]) => [k, s.report()]),
    ),
    failures,
    limitations: [
      "Completed cases only for quality metrics. Inspect failure counts.",
      "Canonical key mismatches require manual review.",
      "Mock runs do not measure model quality.",
      mode === "audio"
        ? "One segment per note after transcription"
        : "Text only",
    ],
  };
  const target = external ? dir + "/private" : dir;
  fs.mkdirSync(target, { recursive: true });
  fs.writeFileSync(
    target + "/" + date.replaceAll(":", "-") + "-" + mode + ".json",
    JSON.stringify(report, null, 2),
    { flag: "wx" },
  );
  console.log({
    attempted,
    completed,
    failed: attempted - completed,
    overall: report.groups.overall,
  });
  if (completed !== attempted || attempted !== cases.length)
    process.exitCode = 1;
}
run().catch(() => {
  console.error(
    "Evaluation stopped. Check manifest, labels and configuration.",
  );
  process.exitCode = 1;
});
