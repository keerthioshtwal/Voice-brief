import { directEdits, selectedEdits } from "../lib/context/direct";
import { useStudio } from "./Studio";
import { useState, useRef, useEffect } from "react";
import { checkTotals, limits } from "../lib/limits";
import type { Segment, Transcript, Brief } from "../lib/schema";
import type { Note, Snapshot, Analysis } from "../lib/context/model";
import { demoAnalysis, demoNotes, demos } from "../lib/context/demos";
export type Demo = (typeof demos)[number];
export type Recording = Omit<Note, "segments"> & {
  file?: File;
  wav?: ArrayBuffer;
  name: string;
  message: string;
  original?: Transcript;
  segments: Segment[];
  status: string;
  error?: string;
};
type Job = {
  started?: boolean;
  id: string;
  controller: AbortController;
  type: "preview" | "transcribe";
};
import { authorization } from "../lib/account";
import type { Saved } from "../lib/projects";
export function useConversation(demo?: Demo, saved?: Saved) {
  const studio = useStudio();
  const [language, hint] = useState("");
  const [notes, set] = useState<Recording[]>(() =>
    saved
      ? saved.notes
      : demo
        ? demoNotes(demo).map((n, i) => {
            const segments = n.segments.map((s) => ({
              ...s,
              startMs: null,
              endMs: null,
            }));
            return {
              ...n,
              name: "Message " + (i + 1),
              message: "",
              segments,
              original: { segments, language: "Hinglish", durationSeconds: 0 },
              status: "Completed",
            };
          })
        : [],
  );
  const live = useRef(notes),
    jobs = useRef<Job[]>([]),
    running = useRef(0),
    generation = useRef<AbortController | null>(null);
  const [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [confirmed, confirm] = useState(saved?.analysis.confirmed ?? !!demo),
    [analysis, show] = useState<Analysis | Brief | undefined>(saved?.analysis),
    [stale, expire] = useState(false);
  const [version, bump] = useState(0);
  useEffect(() => {
    if (!notes.length || demo) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [notes, demo]);
  function store(next: Recording[]) {
    const changed = live.current.filter(
      (n) =>
        !next.some(
          (m) =>
            m.id === n.id &&
            m.segments === n.segments &&
            m.speaker === n.speaker &&
            m.message === n.message,
        ),
    );
    if (changed.length) studio.invalidate(changed.map((n) => n.id));
    live.current = next;
    set(next);
  }
  function stop() {
    generation.current?.abort();
    wait(false);
  }
  function invalidate(order = false) {
    stop();
    expire(true);
    if (order) confirm(false);
  }
  function patch(id: string, fields: Partial<Recording>) {
    store(live.current.map((n) => (n.id === id ? { ...n, ...fields } : n)));
  }
  function change(id: string, fields: Partial<Recording>) {
    if (
      fields.speaker !== undefined ||
      fields.message !== undefined ||
      fields.segments
    )
      invalidate(fields.message !== undefined);
    patch(id, fields);
  }
  function cancel(id: string) {
    for (const j of jobs.current) if (j.id === id) j.controller.abort();
    jobs.current = jobs.current.filter((j) => j.id !== id);
    patch(id, { status: "Cancelled" });
  }
  useEffect(() => {
    const list = jobs;
    return () => {
      generation.current?.abort();
      list.current.forEach((j) => j.controller.abort());
      list.current = [];
    };
  }, []);
  async function pump() {
    if (running.current < limits.workers) {
      const j = jobs.current.find((x) => !x.started);
      if (!j) return;
      j.started = true;
      running.current++;
      void pump();
      const {
        id,
        type,
        controller: { signal },
      } = j;
      try {
        const n = live.current.find((x) => x.id === id)!;
        if (!n.file)
          throw Error("Original unavailable. Add the recording again.");
        patch(id, {
          status: type === "preview" ? "Validating" : "Transcribing",
          error: "",
        });
        const siblings = live.current
          .filter((t) => t.id !== id)
          .map(({ bytes, seconds, receipt }) => ({ bytes, seconds, receipt }));
        const options = {
          method: "POST",
          headers: {
            "x-voicebrief": "1",
            ...(await authorization()),
            "x-siblings": JSON.stringify(siblings),
            "x-language": language,
          },
          body: n.file,
          signal,
        };
        async function send() {
          const response = await fetch("/api/" + type, options);
          if (!response.ok) {
            const detail = await response.json().catch(() => null);
            throw Error(
              detail?.error ||
                "Audio request failed (" + response.status + ").",
            );
          }
          return response;
        }
        if (type === "preview") {
          async function preview() {
            const response = await send();
            return {
              wav: await response.arrayBuffer(),
              receipt: response.headers.get("x-receipt") || "",
            };
          }
          const { wav, receipt } = await preview().catch(async (error) => {
            if (signal.aborted || !(error instanceof TypeError)) throw error;
            await new Promise((resolve) => setTimeout(resolve, 800));
            signal.throwIfAborted();
            try {
              return await preview();
            } catch (retryError) {
              if (!(retryError instanceof TypeError)) throw retryError;
              throw Error(
                "Could not reach the audio server. Your recording is still in this tab. Check your connection and select Retry validation.",
              );
            }
          });
          if (signal.aborted) return;
          const seconds = (wav.byteLength - 44) / 32000;
          const err = checkTotals(
            live.current.map((x) => (x.id === id ? { ...x, seconds } : x)),
          );
          if (err) throw Error(err);
          patch(id, {
            wav,
            seconds,
            receipt,
            status: "Pending",
          });
        } else {
          const original: Transcript = await (await send()).json();
          if (signal.aborted) return;
          patch(id, {
            original,
            segments: original.segments,
            status: "Completed",
            revision: n.revision + 1,
          });
          invalidate();
        }
      } catch (e) {
        if (!signal.aborted)
          patch(id, {
            error: e instanceof Error ? e.message : "Request failed",
            status: "Failed",
          });
      } finally {
        running.current--;
        jobs.current = jobs.current.filter((x) => x !== j);
        void pump();
      }
    }
  }
  function enqueue(ids: string[]) {
    for (const id of ids) {
      const n = live.current.find((x) => x.id === id);
      if (!n || n.original || jobs.current.some((x) => x.id === id)) continue;
      jobs.current.push({
        id,
        controller: new AbortController(),
        type: n.wav ? "transcribe" : "preview",
      });
      patch(id, { status: "Queued", error: "" });
    }
    void pump();
  }
  function add(files: File[], replace?: string) {
    if (!files.length || demo) return;
    const fresh: Recording[] = files.map((file) => ({
      file,
      id: crypto.randomUUID(),
      revision: 0,
      segments: [],
      bytes: file.size,
      seconds: 0,
      receipt: "",
      name: file.name.slice(0, 100),
      speaker: "",
      message: "",
      status: "Queued",
    }));
    if (files.length > limits.notes)
      return fail("Maximum " + limits.notes + " recordings per brief.");
    const next = replace
      ? live.current.map((n) => (n.id === replace ? fresh[0] : n))
      : [...live.current, ...fresh];
    const err = checkTotals(next);
    if (err) return fail(err);
    if (files.some((f) => !f.size || f.size > limits.bytes))
      return fail(
        "Select nonempty files up to " + limits.bytes / 1e6 + " MB each.",
      );
    if (replace) {
      if (
        !window.confirm(
          "Replace this recording and discard its transcript and reviews?",
        )
      )
        return;
      cancel(replace);
    }
    fail("");
    invalidate(true);
    store(next);
    enqueue(fresh.map((n) => n.id));
  }
  function remove(id: string) {
    if (
      !window.confirm("Remove this note and invalidate its dependent reviews?")
    )
      return;
    cancel(id);
    invalidate(true);
    store(live.current.filter((x) => x.id !== id));
  }
  function paste(value: string) {
    if (demo || !value.trim() || notes.length >= limits.notes) return;
    const lines = value
      .trim()
      .split(/\r?\n/)
      .filter((s) => s.trim());
    if (
      lines.length > 160 ||
      lines.some((l) => l.length > 1200) ||
      value.length > limits.context
    )
      return fail("Use up to 160 lines of 1,200 characters each.");
    const segments = lines.map((text, i) => ({
      id: "seg_" + (i + 1),
      text,
      startMs: null,
      endMs: null,
    }));
    invalidate(true);
    store([
      ...live.current,
      {
        id: crypto.randomUUID(),
        revision: 1,
        name: "Pasted feedback",
        message: "",
        speaker: "",
        bytes: 0,
        seconds: 0,
        receipt: "",
        original: { segments, language: "Text", durationSeconds: 0 },
        segments,
        status: "Completed",
      },
    ]);
    fail("");
  }
  function move(from: number, to: number) {
    if (from === to || to < 0 || from < 0 || to >= notes.length) return;
    studio.invalidate(live.current.map((n) => n.id));
    const next = [...live.current];
    next.splice(to, 0, next.splice(from, 1)[0]);
    invalidate(true);
    store(next);
  }
  const partial = notes.some((n) => !n.original);
  const changed = notes.some((n) =>
    n.segments.some((s, i) => s.text !== n.original?.segments[i].text),
  );
  async function generate(selected?: string[]) {
    if (
      busy ||
      (generation.current && !generation.current.signal.aborted) ||
      !notes.length
    )
      return;
    if (
      partial &&
      !window.confirm(
        "Analyze only completed recordings? This incomplete brief cannot grant approval or publishing clearance.",
      )
    )
      return;
    if (
      analysis &&
      !window.confirm(
        "Regenerate from this snapshot? Previous task edits, reply and review history will be cleared.",
      )
    )
      return;
    const snapshot: Snapshot = {
      confirmed,
      partial,
      notes: notes.map(
        ({
          id,
          revision,
          bytes,
          seconds,
          receipt,
          speaker,
          segments,
          original,
        }) => ({
          id,
          revision,
          bytes,
          seconds,
          receipt,
          speaker,
          segments: segments.map(({ id, text }, i) => ({
            id,
            text,
            edited: text !== original?.segments[i].text,
          })),
        }),
      ),
    };
    const c = new AbortController();
    generation.current = c;
    wait(true);
    fail("");
    try {
      let result;
      const direct = !demo && !selected ? directEdits(snapshot) : undefined;
      if (demo) result = demoAnalysis(demo, snapshot);
      else if (selected) result = selectedEdits(snapshot, selected);
      else if (direct) result = direct;
      else {
        const res = await fetch(
          "/api/" + (notes.length === 1 ? "generate-brief" : "conversation"),
          {
            method: "POST",
            headers: {
              "x-voicebrief": "1",
              ...(await authorization()),
              "x-context": "2",
            },
            body: JSON.stringify(snapshot),
            signal: c.signal,
          },
        );
        if (res.status === 504 || res.status === 503 || res.status === 502)
          throw Error(
            "AI could not finish the brief. Your transcript is here. Retry or select the instructions below.",
          );
        result = await res.json().catch(() => {
          throw Error(
            "Brief service unavailable. Retry or build a checklist without AI.",
          );
        });
        if (!res.ok) throw Error(result.error);
      }
      if (!c.signal.aborted) {
        show(result);
        expire(false);
        bump((x) => x + 1);
      }
    } catch (e) {
      if (!c.signal.aborted)
        fail(e instanceof Error ? e.message : "Analysis failed. Try again.");
    } finally {
      if (generation.current === c) {
        wait(false);
        generation.current = null;
      }
    }
  }
  return {
    notes,
    error,
    busy,
    confirmed,
    analysis,
    stale: !!analysis && stale,
    version,
    partial,
    changed,
    paste,
    language,
    hint,
    add,
    remove,
    move,
    change,
    cancel,
    enqueue,
    generate: () => generate(),
    manual: (ids: string[]) => generate(ids),
    stop,
    order: (value: boolean) => {
      invalidate();
      confirm(value);
    },
  };
}
