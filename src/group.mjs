// Testers send the same bug more than once, and forty reports are often five
// problems. Two reports are treated as one problem only on hard evidence: they
// were read on the same screen file, they are the same kind, and they share
// most of the text the testers saw. Anything weaker stays a separate case.

const OVERLAP = 0.5;
const CLOSED = new Set(["duplicate", "quarantine", "no-action"]);

const norm = (s) => s.toLowerCase().replace(/\s+/g, " ").trim();

/** Share of on-screen strings two readings have in common (Jaccard). */
export function overlap(a = [], b = []) {
  const A = new Set(a.map(norm));
  const B = new Set(b.map(norm));
  if (!A.size || !B.size) return 0;
  let both = 0;
  for (const s of A) if (B.has(s)) both++;
  return both / (A.size + B.size - both);
}

export function sameProblem(a, b) {
  const fa = a.grounding?.screenFile;
  return Boolean(
    fa && fa === b.grounding?.screenFile && a.card && b.card && a.card.kind === b.card.kind &&
      overlap(a.card.visible_text, b.card.visible_text) >= OVERLAP,
  );
}

/** The earliest open report this one repeats, or null. A duplicate never points at a duplicate. */
export function findOriginal(c, cases) {
  const earlier = cases
    .filter((o) => o.id !== c.id && !CLOSED.has(o.status) && (o.createdDate ?? "") <= (c.createdDate ?? ""))
    .filter((o) => sameProblem(c, o))
    .sort((a, b) => (a.createdDate ?? "").localeCompare(b.createdDate ?? ""));
  return earlier[0] ?? null;
}
