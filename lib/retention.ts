import type { Book } from "./studio";
// An event can outlive its recording. Keep timing but remove copied evidence.
export function invalidateSources(book: Book, ids: string[]): Book {
  const affected = new Set(ids);
  const removed = new Set(
    book.briefs
      .filter((x) => x.sources.some((s) => affected.has(s)))
      .map((x) => x.id),
  );
  let changed = removed.size > 0;
  const items = book.items.map((t) => {
    if (!affected.has(t.origin) && !removed.has(t.origin.split(":")[0]))
      return t;
    changed = true;
    return {
      ...t,
      title:
        t.title === t.source.slice(0, 140).trim()
          ? "Commitment awaiting review"
          : t.title,
      state: "Needs review" as const,
      source: "",
      review: "",
      proof: "",
      marker: undefined,
      lead: -1,
      snooze: "",
      invalidated: true,
    };
  });
  return changed
    ? { ...book, items, briefs: book.briefs.filter((x) => !removed.has(x.id)) }
    : book;
}
