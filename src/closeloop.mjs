// Closing the loop: the "What to Test" note on the next build names each report
// that build fixes, so the person who sent it sees their own report come back.

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const HEAD = "Fixed from your feedback:";
const FOOT = "Please check these again, and send a screenshot from TestFlight if one is still wrong.";

function day(iso) {
  const d = new Date(iso);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

// A summary began as a tester's words. One line, no control characters.
const oneLine = (s) => s.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").replace(/•/g, "").trim();

const and = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);

// One line per problem: a duplicate joins its original's line, so every tester
// who sent it is credited and nobody reads the same fix twice.
export function composeWhatToTest(cases, { max = 4000 } = {}) {
  const groups = new Map();
  for (const c of cases.filter((c) => c.status === "fixed")) {
    const root = c.duplicateOf ?? c.id ?? Symbol();
    groups.set(root, [...(groups.get(root) ?? []), c]);
  }
  const lines = [...groups.values()].map((group) => {
    const first = group.find((c) => !c.duplicateOf) ?? group[0];
    const days = [...new Set(group.map((c) => c.createdDate).sort().map(day))];
    const builds = [...new Set(group.map((c) => String(c.build)))];
    return `• ${oneLine(first.one_line)} (reported ${and(days)}, build${builds.length > 1 ? "s" : ""} ${and(builds)})`;
  });
  if (!lines.length) return null;

  const build = (kept) => {
    const dropped = lines.length - kept.length;
    return [HEAD, ...kept, ...(dropped ? [`…and ${dropped} more.`] : []), "", FOOT].join("\n");
  };
  const kept = [...lines];
  while (kept.length > 1 && build(kept).length > max) kept.pop();
  return build(kept);
}
