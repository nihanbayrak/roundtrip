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

export function composeWhatToTest(cases, { max = 4000 } = {}) {
  const lines = cases
    .filter((c) => c.status === "fixed")
    .map((c) => `• ${oneLine(c.one_line)} (reported ${day(c.createdDate)}, build ${c.build})`);
  if (!lines.length) return null;

  const build = (kept) => {
    const dropped = lines.length - kept.length;
    return [HEAD, ...kept, ...(dropped ? [`…and ${dropped} more.`] : []), "", FOOT].join("\n");
  };
  const kept = [...lines];
  while (kept.length > 1 && build(kept).length > max) kept.pop();
  return build(kept);
}
